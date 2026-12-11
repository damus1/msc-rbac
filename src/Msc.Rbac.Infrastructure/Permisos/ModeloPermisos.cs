namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>Un permiso efectivo tal como lo reciben las aplicaciones satélite (T-22).</summary>
public sealed record PermisoAplicacion(int DcSistema, string Sistema, int DcPerfil, string Perfil, string Origen);

/// <summary>
/// Documento que se guarda en Redis y que responde la consulta de las aplicaciones (informe, sección 8.2).
/// La versión es la de <c>msc-rbac:permisos-version:{usuario}</c> al momento de leer SQL Server (CP-36, CP-41).
/// </summary>
public sealed record DocumentoPermisos(string Usuario, long Version, IReadOnlyList<PermisoAplicacion> Permisos)
{
    /// <summary>Filtra el documento a una sola aplicación (<c>?sistema=10</c>, informe sección 8.4).</summary>
    public DocumentoPermisos FiltrarSistema(int? sistema) =>
        sistema is null ? this : this with { Permisos = Permisos.Where(p => p.DcSistema == sistema).ToList() };
}

/// <summary>De dónde salió la respuesta. Viaja en el encabezado X-Cache.</summary>
public enum EstadoCache
{
    /// <summary>Estaba en Redis.</summary>
    Hit,
    /// <summary>No estaba en Redis: se leyó SQL Server y se guardó en Redis.</summary>
    Miss,
    /// <summary>La caché está apagada con Permisos:UsarCache = false (escenario RD-02).</summary>
    SinCache,
    /// <summary>Redis no respondió a tiempo: se respondió desde SQL Server (modo degradado, RD-03).</summary>
    Degradado,
}

/// <summary>
/// Configuración de la consulta de permisos (sección Permisos de appsettings o variables Permisos__*).
/// </summary>
/// <param name="UsarCache">false = toda consulta lee SQL Server (RD-02).</param>
/// <param name="EsperaMaximaRedisMs">Lo máximo que se espera a Redis antes de ir a SQL Server (informe, sección 4.3).</param>
/// <param name="TtlMinutos">Vida de cada documento en Redis; es un respaldo, la actualización real es la invalidación.</param>
/// <param name="SegundosSinRedisTrasFalla">Tras una falla, cuánto tiempo se deja de intentar Redis (no se espera 50 ms en cada consulta).</param>
public sealed record OpcionesPermisos(
    bool UsarCache = true,
    int EsperaMaximaRedisMs = 50,
    int TtlMinutos = 10,
    int SegundosSinRedisTrasFalla = 5);

/// <summary>Una fila de rbac.cambio_pendiente: el usuario cuyos permisos cambiaron en SQL Server.</summary>
public sealed record CambioPendiente(long Id, string Usuario);

/// <summary>Lo que la consulta de permisos necesita de SQL Server.</summary>
public interface IRepositorioPermisos
{
    /// <summary>Permisos efectivos de un colaborador ACTIVO (vacío si no existe o está desactivado, CP-06).</summary>
    Task<IReadOnlyList<PermisoAplicacion>> LeerAsync(string usuario, CancellationToken ct);

    /// <summary>Hash SHA-256 de la clave de una aplicación activa, o null si no existe, está inactiva o no tiene clave.</summary>
    Task<byte[]?> HashClaveAplicacionAsync(int dcSistema, CancellationToken ct);

    /// <summary>Los cambios que todavía no se aplican en Redis, del más antiguo al más nuevo.</summary>
    Task<IReadOnlyList<CambioPendiente>> PendientesAsync(int maximo, CancellationToken ct);

    /// <summary>Marca los cambios como aplicados en Redis.</summary>
    Task MarcarProcesadosAsync(IReadOnlyCollection<long> ids, CancellationToken ct);

    /// <summary>Suma un intento fallido (Redis no respondió); se reintentan en la próxima vuelta.</summary>
    Task SumarIntentoAsync(IReadOnlyCollection<long> ids, CancellationToken ct);
}

/// <summary>La copia de los permisos en Redis.</summary>
public interface ICachePermisos
{
    /// <summary>El documento guardado (o null) y la versión actual de los permisos del usuario (0 si no tiene).</summary>
    Task<(string? Documento, long Version)> LeerAsync(string usuario);

    /// <summary>
    /// Guarda el documento solo si la versión no cambió desde que se leyó (operación atómica en Redis).
    /// Evita que una consulta lenta vuelva a guardar permisos que se acaban de quitar (CP-36).
    /// </summary>
    Task<bool> GuardarSiVersionAsync(string usuario, string documento, long version, TimeSpan vida);

    /// <summary>Sube la versión y borra el documento de cada usuario: la próxima consulta lee SQL Server.</summary>
    Task InvalidarAsync(IReadOnlyCollection<string> usuarios);
}
