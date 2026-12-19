using FastEndpoints;
using Msc.Rbac.Infrastructure.Directorio;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Directorio;

/// <summary>
/// POST /api/directorio-simulado/sincronizar — revisa el directorio ahora, sin esperar la revisión de cada 10 minutos (T-13).
/// Para pruebas y demostración: solo Administrador TI y solo con DirectorioSimulado:Habilitado = true.
/// </summary>
public sealed class SincronizarDirectorioEndpoint(ServicioSincronizacion servicio, IConfiguration configuracion)
    : EndpointWithoutRequest
{
    public override void Configure()
    {
        Post("/api/directorio-simulado/sincronizar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        if (!configuracion.GetValue("DirectorioSimulado:Habilitado", false))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var resultado = await servicio.SincronizarAsync(OrigenSincronizacion.Manual, ct);
        if (!resultado.Ejecutada)
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-05",
                "Hay una sincronización en curso en el otro servidor. Intente en unos segundos."), statusCode: 409));
            return;
        }

        await Send.ResultAsync(Results.Json(resultado));
    }
}
