namespace Msc.Rbac.Domain.Permisos;

/// <summary>Un permiso es un perfil legado de un sistema (dbo.tb_perfil), que es lo que consultan los satélites.</summary>
public readonly record struct PermisoLegado(int DcSistema, int DcPerfil);

public enum OrigenPermiso { Perfil, Excepcion }

public enum TipoExcepcion { Concesion, Retiro }

/// <summary>Permisos de una versión de perfil asignada a un colaborador.</summary>
public sealed record AsignacionVigente(int IdPerfil, int Version, IReadOnlyCollection<PermisoLegado> Permisos);

/// <summary>Excepción aprobada y vigente de un colaborador.</summary>
public sealed record ExcepcionVigente(PermisoLegado Permiso, TipoExcepcion Tipo, DateOnly FechaTermino);

public sealed record PermisoEfectivo(PermisoLegado Permiso, OrigenPermiso Origen);

/// <summary>
/// Regla central del informe (sección 7.4):
/// permisos = permisos de sus perfiles + concesiones − retiros; si está desactivado, ninguno.
/// Es código puro: no conoce la base de datos, así que se prueba con pruebas unitarias.
/// </summary>
public static class MotorPermisos
{
    public static IReadOnlyList<PermisoEfectivo> Calcular(
        bool colaboradorActivo,
        IEnumerable<AsignacionVigente> asignaciones,
        IEnumerable<ExcepcionVigente> excepciones,
        DateOnly hoy)
    {
        if (!colaboradorActivo)
            return [];

        var resultado = new Dictionary<PermisoLegado, OrigenPermiso>();

        foreach (var permiso in asignaciones.SelectMany(a => a.Permisos))
            resultado[permiso] = OrigenPermiso.Perfil;

        var vigentes = excepciones.Where(e => e.FechaTermino >= hoy).ToList();

        foreach (var concesion in vigentes.Where(e => e.Tipo == TipoExcepcion.Concesion))
            resultado.TryAdd(concesion.Permiso, OrigenPermiso.Excepcion);

        foreach (var retiro in vigentes.Where(e => e.Tipo == TipoExcepcion.Retiro))
            resultado.Remove(retiro.Permiso);

        return resultado
            .Select(par => new PermisoEfectivo(par.Key, par.Value))
            .OrderBy(p => p.Permiso.DcSistema).ThenBy(p => p.Permiso.DcPerfil)
            .ToList();
    }
}
