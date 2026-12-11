using Microsoft.Extensions.Logging;
using Msc.Rbac.Infrastructure.Bajas;

namespace Msc.Rbac.Infrastructure.Directorio;

/// <summary>Quién inicia la sincronización con el directorio. Son los valores de rbac.ejecucion_sincronizacion.origen.</summary>
public enum OrigenSincronizacion
{
    /// <summary>Revisión periódica (cada 10 minutos, solo en la Windows 1): respaldo por si se perdió un aviso del directorio.</summary>
    Sondeo,

    /// <summary>El directorio (AD) avisa de un ingreso nuevo (D-12). Aquí se simula con una API.</summary>
    Evento,

    /// <summary>Un Administrador TI la pide desde la API (pruebas y demostración).</summary>
    Manual,
}

/// <summary>
/// Límites del freno de seguridad (CP-31, informe T-13): si en una revisión faltaría más del 5 % de los activos,
/// no se da de baja a nadie por ausencia. Ejemplo del informe: AD devuelve 40 de 100 activos → se frena.
/// BajasSinFreno: cuántas bajas pasan siempre, aunque superen el porcentaje. Con pocos colaboradores (los datos de
/// prueba tienen 7) una sola baja ya es más del 5 %, y sin esto la baja por ausencia (CP-06) nunca ocurriría.
/// </summary>
public sealed record ReglasSincronizacion(int PorcentajeMaximoBajas = 5, int MaximoBajasPorEjecucion = 10, int BajasSinFreno = 1);

/// <summary>Lo que encontró el repositorio al aplicar las altas, dentro de su transacción.</summary>
public sealed record AltasAplicadas(
    int IdEjecucion,
    int ActivosEnDirectorio,
    int ActivosEnSistema,
    IReadOnlyList<string> Nuevos,
    int Actualizados,
    int SinCorreo,
    IReadOnlyList<string> Ausentes);

/// <summary>Resultado de una sincronización (va en la respuesta de la API y en el registro de la API).</summary>
public sealed record ResultadoSincronizacion(
    bool Ejecutada,
    int ActivosEnDirectorio,
    int Altas,
    int Actualizados,
    int SinCorreo,
    int Bajas,
    bool Frenada,
    string Motivo,
    IReadOnlyList<string> Nuevos)
{
    public static ResultadoSincronizacion Ocupada() =>
        new(false, 0, 0, 0, 0, 0, false, "Hay una sincronización en curso en el otro servidor.", []);
}

/// <summary>Datos de una persona que el directorio informa como ingreso nuevo (simulación de AD).</summary>
public sealed record IngresoDirectorio(string Usuario, string Nombre, string Correo, string? Departamento, string? Agencia);

/// <summary>Lee el directorio simulado (dbo.tb_usuario_ad_staging) y aplica las altas en SQL Server.</summary>
public interface IRepositorioDirectorio
{
    /// <summary>
    /// En una transacción: altas, datos actualizados y la lista de ausentes. Devuelve null si la otra instancia
    /// de la API está sincronizando en este momento (sp_getapplock), para no hacer el trabajo dos veces.
    /// </summary>
    Task<AltasAplicadas?> AplicarAltasAsync(OrigenSincronizacion origen, CancellationToken ct);

    /// <summary>Completa la fila de rbac.ejecucion_sincronizacion con las bajas y el freno.</summary>
    Task CerrarEjecucionAsync(int idEjecucion, int altas, int bajas, bool frenada, string motivo, CancellationToken ct);

    /// <summary>Agrega una persona al directorio simulado. false si ya estaba.</summary>
    Task<bool> AgregarAlDirectorioAsync(IngresoDirectorio ingreso, CancellationToken ct);
}

/// <summary>
/// Sincronización con el directorio (T-13, HU12):
/// quien está en AD y no en el sistema queda como colaborador sin cuenta ni permisos (CP-05) y ya puede pedir acceso;
/// si AD cambió su nombre, correo o departamento, se actualiza; y quien ya no está en AD se da de baja aunque
/// el aviso de desvinculación se haya perdido (CP-06), salvo que salten el freno de seguridad (CP-31).
/// </summary>
public sealed class ServicioSincronizacion(
    IRepositorioDirectorio repositorio,
    ServicioBaja bajas,
    ReglasSincronizacion reglas,
    ILogger<ServicioSincronizacion> log)
{
    public const string MotivoBajaPorAusencia = "Ya no está en el directorio (AD)";

    public async Task<ResultadoSincronizacion> SincronizarAsync(OrigenSincronizacion origen, CancellationToken ct)
    {
        var aplicadas = await repositorio.AplicarAltasAsync(origen, ct);
        if (aplicadas is null)
        {
            log.LogInformation("Sincronización con el directorio omitida: la otra instancia ya la está haciendo.");
            return ResultadoSincronizacion.Ocupada();
        }

        var frenada = DebeFrenar(aplicadas.Ausentes.Count, aplicadas.ActivosEnSistema, aplicadas.ActivosEnDirectorio, reglas,
            out var motivoFreno);

        var dadosDeBaja = 0;
        if (frenada)
        {
            log.LogWarning("Sincronización frenada (CP-31): {Motivo}. Revise el directorio antes de dar de baja a alguien.",
                motivoFreno);
        }
        else
        {
            foreach (var usuario in aplicadas.Ausentes)
            {
                var r = await bajas.DarDeBajaAsync(new SolicitudBaja(
                    usuario, OrigenBaja.Sondeo, RepositorioBajas.OperadorDirectorio, MotivoBajaPorAusencia, Marca: null), ct);
                if (r.Correcta)
                    dadosDeBaja++;
                else
                    log.LogWarning("No se pudo dar de baja a {Usuario}: {Codigo} {Mensaje}", usuario, r.Codigo, r.Mensaje);
            }
        }

        var motivo = Resumen(aplicadas, dadosDeBaja, frenada ? motivoFreno : null);
        await repositorio.CerrarEjecucionAsync(aplicadas.IdEjecucion, aplicadas.Nuevos.Count, dadosDeBaja, frenada, motivo, ct);

        if (aplicadas.Nuevos.Count > 0 || dadosDeBaja > 0 || frenada)
            log.LogInformation("Sincronización con el directorio ({Origen}): {Motivo}", origen, motivo);

        return new ResultadoSincronizacion(true, aplicadas.ActivosEnDirectorio, aplicadas.Nuevos.Count, aplicadas.Actualizados,
            aplicadas.SinCorreo, dadosDeBaja, frenada, motivo, aplicadas.Nuevos);
    }

    /// <summary>
    /// Freno de seguridad (CP-31): no da de baja por ausencia si el directorio llegó vacío, si faltarían más personas
    /// que el máximo por ejecución, o si faltaría más del porcentaje permitido de los activos (salvo las primeras
    /// BajasSinFreno, que pasan siempre).
    /// </summary>
    public static bool DebeFrenar(int ausentes, int activosEnSistema, int activosEnDirectorio, ReglasSincronizacion reglas,
        out string motivo)
    {
        motivo = "";
        if (ausentes == 0)
            return false;

        if (activosEnDirectorio == 0)
        {
            motivo = "el directorio no devolvió a nadie";
            return true;
        }

        if (ausentes > reglas.MaximoBajasPorEjecucion)
        {
            motivo = $"faltan {ausentes} personas en el directorio y el máximo por ejecución es {reglas.MaximoBajasPorEjecucion}";
            return true;
        }

        if (ausentes <= reglas.BajasSinFreno)
            return false;

        if (activosEnSistema > 0 && ausentes * 100 > activosEnSistema * reglas.PorcentajeMaximoBajas)
        {
            motivo = $"faltan {ausentes} de {activosEnSistema} activos en el directorio " +
                     $"(más del {reglas.PorcentajeMaximoBajas} %)";
            return true;
        }

        return false;
    }

    private static string Resumen(AltasAplicadas a, int bajas, string? freno)
    {
        var partes = new List<string>
        {
            $"{a.ActivosEnDirectorio} activos en el directorio",
            $"{a.Nuevos.Count} altas",
            $"{a.Actualizados} con datos actualizados",
            $"{bajas} bajas por ausencia",
        };
        if (a.SinCorreo > 0)
            partes.Add($"{a.SinCorreo} sin correo en el directorio (no se dan de alta)");
        if (freno is not null)
            partes.Add($"FRENADA: {freno}");
        var texto = string.Join("; ", partes);
        return texto.Length <= 300 ? texto : texto[..300];
    }
}
