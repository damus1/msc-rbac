using Microsoft.Extensions.Logging;

namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>
/// Aplica en Redis los cambios de permisos que quedaron en <c>rbac.cambio_pendiente</c> (outbox SQL → Redis, D-12).
/// Cada operación que cambia permisos (asignar, quitar, clonar, versionar un perfil, excepciones, bajas) escribe esa
/// fila en la MISMA transacción que el cambio, así que un cambio nunca se pierde aunque Redis esté caído.
/// Este servicio sube la versión y borra el documento de cada usuario; la próxima consulta lee SQL Server.
/// Lo llaman: la API justo antes de responder un cambio (para que las aplicaciones lo vean al instante, CP-41)
/// y un proceso de fondo cada pocos segundos (reintentos si Redis estuvo caído).
/// Si las dos instancias procesan la misma fila, no pasa nada: invalidar dos veces es inofensivo.
/// </summary>
public sealed class ServicioCambiosPendientes(
    IRepositorioPermisos repositorio,
    ICachePermisos cache,
    ILogger<ServicioCambiosPendientes> log)
{
    public const int TamanoLote = 200;

    /// <summary>Aplica todo lo pendiente. Devuelve cuántas filas quedaron procesadas.</summary>
    public async Task<int> AplicarAsync(CancellationToken ct)
    {
        var total = 0;
        while (true)
        {
            var pendientes = await repositorio.PendientesAsync(TamanoLote, ct);
            if (pendientes.Count == 0)
                return total;

            var ids = pendientes.Select(p => p.Id).ToList();
            var usuarios = pendientes.Select(p => p.Usuario).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            try
            {
                await cache.InvalidarAsync(usuarios);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                // Las filas quedan pendientes y se reintentan; mientras Redis no esté, la consulta lee SQL Server.
                await repositorio.SumarIntentoAsync(ids, ct);
                log.LogWarning(ex, "Redis no respondió al aplicar {Cantidad} cambios de permisos; se reintenta.", ids.Count);
                return total;
            }

            await repositorio.MarcarProcesadosAsync(ids, ct);
            total += ids.Count;

            if (pendientes.Count < TamanoLote)
                return total;
        }
    }
}
