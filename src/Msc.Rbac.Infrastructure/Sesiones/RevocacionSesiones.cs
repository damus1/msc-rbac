using StackExchange.Redis;

namespace Msc.Rbac.Infrastructure.Sesiones;

/// <summary>Claves de Redis que comparten las dos instancias de la API.</summary>
public static class ClavesRedis
{
    /// <summary>Copia de los permisos efectivos de un usuario (caché de 10 minutos, T-22).</summary>
    public static string Permisos(string usuario) => $"msc-rbac:permisos:{usuario.ToLowerInvariant()}";

    /// <summary>Versión de los permisos de un usuario: sube con cada cambio confirmado en SQL Server (T-22, CP-36).</summary>
    public static string VersionPermisos(string usuario) => $"msc-rbac:permisos-version:{usuario.ToLowerInvariant()}";

    /// <summary>Desde cuándo las sesiones de un usuario dejan de valer (baja, cambio de contraseña).</summary>
    public static string SesionRevocada(string usuario) => $"msc-rbac:sesion-revocada:{usuario.ToLowerInvariant()}";
}

/// <summary>Cierra las sesiones abiertas de un usuario en las dos instancias de la API.</summary>
public interface IRevocacionSesiones
{
    /// <summary>Invalida desde ahora las sesiones del usuario y borra su copia de permisos en Redis.</summary>
    Task RevocarAsync(string usuario, CancellationToken ct);

    /// <summary>Desde cuándo están revocadas sus sesiones, o null si no lo están.</summary>
    Task<DateTimeOffset?> RevocadaDesdeAsync(string usuario, CancellationToken ct);

    /// <summary>
    /// Cierra sus sesiones sin tocar sus permisos (por ejemplo, al restablecer la contraseña: la persona sigue
    /// trabajando y los sistemas satélite siguen leyendo su copia en Redis). Por defecto hace la revocación completa.
    /// </summary>
    Task CerrarSesionesAsync(string usuario, CancellationToken ct) => RevocarAsync(usuario, ct);
}

/// <summary>
/// Guarda la revocación en Redis, que comparten las dos Windows: una sesión cerrada en un servidor
/// queda cerrada también en el otro (CP-50). Dura más que la sesión más larga posible.
/// </summary>
public sealed class RevocacionSesionesRedis(IConnectionMultiplexer redis) : IRevocacionSesiones
{
    private static readonly TimeSpan Duracion = TimeSpan.FromHours(12);

    public async Task RevocarAsync(string usuario, CancellationToken ct)
    {
        await CerrarSesionesAsync(usuario, ct);
        await redis.GetDatabase().KeyDeleteAsync(ClavesRedis.Permisos(usuario));
    }

    public async Task CerrarSesionesAsync(string usuario, CancellationToken ct)
    {
        var ahora = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        await redis.GetDatabase().StringSetAsync(ClavesRedis.SesionRevocada(usuario), ahora, Duracion);
    }

    public async Task<DateTimeOffset?> RevocadaDesdeAsync(string usuario, CancellationToken ct)
    {
        var valor = await redis.GetDatabase().StringGetAsync(ClavesRedis.SesionRevocada(usuario));
        return valor.HasValue && long.TryParse(valor.ToString(), out var segundos)
            ? DateTimeOffset.FromUnixTimeSeconds(segundos)
            : null;
    }
}
