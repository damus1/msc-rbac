using System.Text.Json;
using Microsoft.Extensions.Logging;

namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>
/// Consulta de permisos de las aplicaciones satélite (T-22, HU05, RNF-01). El camino es el de la figura 3 del informe:
/// <list type="number">
///   <item>Busca el documento en Redis, esperando como máximo 50 ms → <see cref="EstadoCache.Hit"/>.</item>
///   <item>Si no está, lee <c>rbac.permiso_efectivo</c> en SQL Server y lo guarda en Redis por 10 minutos,
///         solo si nadie cambió los permisos mientras tanto → <see cref="EstadoCache.Miss"/>.</item>
///   <item>Si Redis no responde, responde igual desde SQL Server y deja una alerta en el registro
///         → <see cref="EstadoCache.Degradado"/> (RD-03). Durante unos segundos no vuelve a intentar Redis.</item>
/// </list>
/// SQL Server es siempre la fuente de verdad: Redis se puede vaciar sin perder nada.
/// </summary>
public sealed class ServicioConsultaPermisos(
    IRepositorioPermisos repositorio,
    ICachePermisos cache,
    OpcionesPermisos opciones,
    TimeProvider reloj,
    ILogger<ServicioConsultaPermisos> log)
{
    /// <summary>Formato del documento en Redis: el mismo JSON que responde la API (camelCase).</summary>
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static readonly TimeSpan EntreAlertas = TimeSpan.FromSeconds(30);

    // Compartidos por todas las consultas de esta instancia (se usan con Interlocked).
    private long redisEnPausaHasta;
    private long ultimaAlerta;

    public async Task<(DocumentoPermisos Documento, EstadoCache Estado)> ConsultarAsync(string usuario, CancellationToken ct)
    {
        usuario = usuario.Trim().ToLowerInvariant();

        if (!opciones.UsarCache)
            return (await DesdeSqlAsync(usuario, 0, ct), EstadoCache.SinCache);

        if (RedisEnPausa())
            return (await DesdeSqlAsync(usuario, 0, ct), EstadoCache.Degradado);

        // 1. Redis. La versión se lee ANTES que SQL Server: si alguien cambia los permisos después,
        //    la versión sube y el guardado del paso 3 se descarta.
        long version;
        try
        {
            var (texto, versionActual) = await ConLimite(cache.LeerAsync(usuario), ct);
            if (texto is not null && JsonSerializer.Deserialize<DocumentoPermisos>(texto, Json) is { } guardado)
                return (guardado, EstadoCache.Hit);
            version = versionActual;
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            RegistrarFalla(ex);
            return (await DesdeSqlAsync(usuario, 0, ct), EstadoCache.Degradado);
        }

        // 2. SQL Server (fuente de verdad).
        var documento = await DesdeSqlAsync(usuario, version, ct);

        // 3. Guardar en Redis para las próximas consultas. Si falla, la respuesta igual es correcta.
        try
        {
            await ConLimite(cache.GuardarSiVersionAsync(
                usuario, JsonSerializer.Serialize(documento, Json), version, TimeSpan.FromMinutes(opciones.TtlMinutos)), ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            RegistrarFalla(ex);
        }

        return (documento, EstadoCache.Miss);
    }

    private async Task<DocumentoPermisos> DesdeSqlAsync(string usuario, long version, CancellationToken ct) =>
        new(usuario, version, await repositorio.LeerAsync(usuario, ct));

    private Task<T> ConLimite<T>(Task<T> tarea, CancellationToken ct) =>
        tarea.WaitAsync(TimeSpan.FromMilliseconds(opciones.EsperaMaximaRedisMs), reloj, ct);

    private bool RedisEnPausa() => reloj.GetUtcNow().UtcTicks < Interlocked.Read(ref redisEnPausaHasta);

    private void RegistrarFalla(Exception ex)
    {
        var ahora = reloj.GetUtcNow();
        Interlocked.Exchange(ref redisEnPausaHasta, ahora.AddSeconds(opciones.SegundosSinRedisTrasFalla).UtcTicks);

        // Una alerta cada 30 segundos como máximo, aunque fallen cientos de consultas.
        var anterior = Interlocked.Read(ref ultimaAlerta);
        if (ahora.UtcTicks - anterior >= EntreAlertas.Ticks
            && Interlocked.CompareExchange(ref ultimaAlerta, ahora.UtcTicks, anterior) == anterior)
        {
            log.LogWarning(ex,
                "ALERTA (RD-03): Redis no respondió en {Ms} ms. La consulta de permisos responde desde SQL Server " +
                "(modo degradado) y vuelve a intentar Redis en {Segundos} s.",
                opciones.EsperaMaximaRedisMs, opciones.SegundosSinRedisTrasFalla);
        }
    }
}
