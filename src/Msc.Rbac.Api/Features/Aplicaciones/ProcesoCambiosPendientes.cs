using Msc.Rbac.Infrastructure.Permisos;

namespace Msc.Rbac.Api.Features.Aplicaciones;

/// <summary>
/// Proceso de fondo de la outbox SQL → Redis (T-22, D-12): cada pocos segundos aplica en Redis los cambios de
/// permisos que quedaron pendientes, por ejemplo porque Redis estaba caído cuando se hizo el cambio.
/// Corre en las dos instancias; procesar dos veces la misma fila es inofensivo.
/// Configuración: Permisos:SegundosEntreRevisiones (2).
/// </summary>
public sealed class ProcesoCambiosPendientes(
    ServicioCambiosPendientes servicio,
    IConfiguration configuracion,
    ILogger<ProcesoCambiosPendientes> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var intervalo = TimeSpan.FromSeconds(Math.Max(1, configuracion.GetValue("Permisos:SegundosEntreRevisiones", 2)));
        try
        {
            // Deja que la base termine de inicializarse al arrancar (api1 aplica los scripts).
            await Task.Delay(TimeSpan.FromSeconds(15), ct);
            using var reloj = new PeriodicTimer(intervalo);
            do
            {
                try
                {
                    var aplicados = await servicio.AplicarAsync(ct);
                    if (aplicados > 0)
                        log.LogInformation("Aplicados en Redis {Cantidad} cambios de permisos pendientes.", aplicados);
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    // SQL Server caído u otra falla: se reintenta en la próxima vuelta, sin botar la API.
                    log.LogWarning(ex, "No se pudieron revisar los cambios de permisos pendientes.");
                }
            } while (await reloj.WaitForNextTickAsync(ct));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // La API se está deteniendo.
        }
    }
}
