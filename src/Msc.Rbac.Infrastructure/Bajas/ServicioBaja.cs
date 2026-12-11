using Microsoft.Extensions.Logging;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Infrastructure.Bajas;

/// <summary>Quién inicia la baja. Son las dos vías que pidió el profesor (entrevista EVA 3, preguntas 4 y 5).</summary>
public enum OrigenBaja
{
    /// <summary>El directorio (AD) avisa que la persona salió de la empresa (D-12, T-13). Aquí se simula con una API.</summary>
    Directorio,

    /// <summary>TI la da de baja desde el portal porque el aviso de RR. HH. no llegó a tiempo.</summary>
    Manual,

    /// <summary>
    /// La revisión periódica del directorio ya no la encuentra en AD (respaldo si el aviso se perdió, CP-06).
    /// La sincronización registra su propia fila en rbac.ejecucion_sincronizacion.
    /// </summary>
    Sondeo,
}

/// <summary>Datos de una baja. <paramref name="Marca"/> es el rowversion que leyó el portal (T-17, solo baja manual).</summary>
public sealed record SolicitudBaja(
    string Usuario,
    OrigenBaja Origen,
    string Operador,
    string? Motivo,
    byte[]? Marca,
    DateOnly? FechaDirectorio = null);

/// <summary>Resultado de una baja: correcta, o el código de error del catálogo del informe.</summary>
public sealed record ResultadoBaja(string? Codigo, string? Mensaje, ResumenBaja? Resumen)
{
    public bool Correcta => Codigo is null;

    public static ResultadoBaja Ok(ResumenBaja resumen) => new(null, null, resumen);

    public static ResultadoBaja Error(string codigo, string mensaje) => new(codigo, mensaje, null);
}

/// <summary>Lo que quitó la baja (va en la respuesta y en el detalle del evento de la bitácora).</summary>
public sealed record ResumenBaja(int PerfilesCerrados, int ExcepcionesRevocadas, int PermisosQuitados);

/// <summary>Códigos de error que usa la baja (catálogo del informe, sección 6).</summary>
public static class ErroresBaja
{
    public const string NoExiste = "ERR-01";
    public const string YaDesactivado = "ERR-02";
    public const string FaltanDatos = "ERR-03";
    public const string Conflicto = "ERR-05";
    public const string NoPermitido = "ERR-09";
}

/// <summary>Hace la baja en SQL Server en una sola transacción.</summary>
public interface IRepositorioBajas
{
    Task<ResultadoBaja> DarDeBajaAsync(SolicitudBaja solicitud, CancellationToken ct);
}

/// <summary>
/// Baja de un colaborador por cualquiera de las dos vías. Reglas:
/// la baja manual exige motivo y la marca leída (T-17), y nadie se da de baja a sí mismo (ERR-09).
/// Después de guardar en SQL Server, cierra las sesiones abiertas de la persona y borra su copia en Redis
/// al instante, sin esperar los 10 minutos de la caché (RNF-13).
/// </summary>
public sealed class ServicioBaja(IRepositorioBajas repositorio, IRevocacionSesiones sesiones, ILogger<ServicioBaja> log)
{
    public const int LargoMaximoMotivo = 500;

    public async Task<ResultadoBaja> DarDeBajaAsync(SolicitudBaja solicitud, CancellationToken ct)
    {
        var usuario = solicitud.Usuario?.Trim() ?? "";
        var motivo = solicitud.Motivo?.Trim();

        if (usuario.Length == 0)
            return ResultadoBaja.Error(ErroresBaja.FaltanDatos, "Falta el usuario.");

        if (motivo is { Length: > LargoMaximoMotivo })
            return ResultadoBaja.Error(ErroresBaja.FaltanDatos, $"El motivo no puede superar {LargoMaximoMotivo} caracteres.");

        if (solicitud.Origen == OrigenBaja.Manual)
        {
            if (string.IsNullOrEmpty(motivo))
                return ResultadoBaja.Error(ErroresBaja.FaltanDatos, "Escriba el motivo de la baja.");

            if (solicitud.Marca is not { Length: > 0 })
                return ResultadoBaja.Error(ErroresBaja.FaltanDatos, "Falta la marca del registro. Recargue antes de continuar.");

            if (string.Equals(usuario, solicitud.Operador, StringComparison.OrdinalIgnoreCase))
                return ResultadoBaja.Error(ErroresBaja.NoPermitido, "No puede darse de baja a sí mismo.");
        }

        var resultado = await repositorio.DarDeBajaAsync(solicitud with { Usuario = usuario, Motivo = motivo }, ct);
        if (!resultado.Correcta)
            return resultado;

        try
        {
            await sesiones.RevocarAsync(usuario, ct);
        }
        catch (Exception ex)
        {
            // La baja ya quedó en SQL Server (fuente de verdad) y en rbac.cambio_pendiente.
            // Si Redis no responde, el validador de sesión revisa la cuenta en SQL Server (modo degradado).
            log.LogWarning(ex, "Baja de {Usuario} guardada, pero Redis no respondió al cerrar sus sesiones.", usuario);
        }

        log.LogInformation("Baja de {Usuario} por {Origen} ({Operador}).", usuario, solicitud.Origen, solicitud.Operador);
        return resultado;
    }
}
