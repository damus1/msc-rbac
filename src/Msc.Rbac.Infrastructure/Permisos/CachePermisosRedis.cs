using Msc.Rbac.Infrastructure.Sesiones;
using StackExchange.Redis;

namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>
/// Caché de permisos en Redis (base no relacional, informe sección 8). Dos claves por usuario:
/// <list type="bullet">
///   <item><c>msc-rbac:permisos:{usuario}</c>: el documento JSON, con vida de 10 minutos.</item>
///   <item><c>msc-rbac:permisos-version:{usuario}</c>: número que sube con cada cambio confirmado en SQL Server.</item>
/// </list>
/// </summary>
public sealed class CachePermisosRedis(IConnectionMultiplexer redis) : ICachePermisos
{
    // Atómico dentro de Redis: guarda el documento solo si la versión sigue siendo la que se leyó antes de ir a
    // SQL Server. Si un administrador quitó un permiso mientras tanto, la versión subió y no se guarda (CP-36).
    private const string GuardarSiNoCambio = """
        local actual = tonumber(redis.call('GET', KEYS[2]) or '0')
        if actual == tonumber(ARGV[1]) then
            redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3]))
            return 1
        end
        return 0
        """;

    public async Task<(string? Documento, long Version)> LeerAsync(string usuario)
    {
        // Las dos claves en una sola ida y vuelta (MGET).
        var valores = await redis.GetDatabase().StringGetAsync(
            new RedisKey[] { ClavesRedis.Permisos(usuario), ClavesRedis.VersionPermisos(usuario) });
        var documento = valores[0].HasValue ? valores[0].ToString() : null;
        var version = valores[1].HasValue && long.TryParse(valores[1].ToString(), out var v) ? v : 0;
        return (documento, version);
    }

    public async Task<bool> GuardarSiVersionAsync(string usuario, string documento, long version, TimeSpan vida)
    {
        var resultado = await redis.GetDatabase().ScriptEvaluateAsync(
            GuardarSiNoCambio,
            new RedisKey[] { ClavesRedis.Permisos(usuario), ClavesRedis.VersionPermisos(usuario) },
            new RedisValue[] { version, documento, (long)vida.TotalSeconds });
        return (long)resultado == 1;
    }

    public async Task InvalidarAsync(IReadOnlyCollection<string> usuarios)
    {
        var db = redis.GetDatabase();
        var tareas = new List<Task>(usuarios.Count * 2);
        var lote = db.CreateBatch();
        foreach (var usuario in usuarios)
        {
            // Primero la versión (cierra la carrera con una consulta en curso), después el documento.
            tareas.Add(lote.StringIncrementAsync(ClavesRedis.VersionPermisos(usuario)));
            tareas.Add(lote.KeyDeleteAsync(ClavesRedis.Permisos(usuario)));
        }
        lote.Execute();
        await Task.WhenAll(tareas);
    }
}
