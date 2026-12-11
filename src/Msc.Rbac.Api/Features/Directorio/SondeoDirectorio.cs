using Msc.Rbac.Infrastructure.Directorio;

namespace Msc.Rbac.Api.Features.Directorio;

/// <summary>
/// Revisión periódica del directorio (T-13, HU12): cada 10 minutos, lo que pide el informe (RNF-13).
/// Está apagada por defecto y el despliegue la enciende solo en la Windows 1 (api1), igual que la inicialización
/// de la base. Si igual se encendiera en las dos, un candado en SQL Server hace que sincronice una sola a la vez.
/// Configuración: Directorio:Sondeo:Habilitado (false), Directorio:Sondeo:IntervaloMinutos (10),
/// Directorio:Sondeo:EsperaInicialSegundos (30, para que la base termine de inicializarse al arrancar).
/// </summary>
public sealed class SondeoDirectorio(ServicioSincronizacion servicio, IConfiguration configuracion, ILogger<SondeoDirectorio> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (!configuracion.GetValue("Directorio:Sondeo:Habilitado", false))
        {
            log.LogInformation("Revisión periódica del directorio apagada en esta instancia (Directorio:Sondeo:Habilitado = false).");
            return;
        }

        var intervalo = TimeSpan.FromMinutes(Math.Max(1, configuracion.GetValue("Directorio:Sondeo:IntervaloMinutos", 10)));
        var esperaInicial = TimeSpan.FromSeconds(Math.Max(0, configuracion.GetValue("Directorio:Sondeo:EsperaInicialSegundos", 30)));

        try
        {
            await Task.Delay(esperaInicial, ct);
            using var reloj = new PeriodicTimer(intervalo);
            do
            {
                try
                {
                    await servicio.SincronizarAsync(OrigenSincronizacion.Sondeo, ct);
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    // SQL Server caído u otra falla: se reintenta en la próxima vuelta, sin botar la API.
                    log.LogWarning(ex, "No se pudo revisar el directorio; se reintenta en {Intervalo}.", intervalo);
                }
            } while (await reloj.WaitForNextTickAsync(ct));
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // La API se está deteniendo.
        }
    }
}
