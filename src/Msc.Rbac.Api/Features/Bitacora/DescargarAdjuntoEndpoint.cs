using FastEndpoints;
using Msc.Rbac.Infrastructure.Bitacora;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Bitacora;

/// <summary>GET /api/bitacora/adjuntos/{id}: descarga un archivo de respaldo de la bitácora (T-24).</summary>
public sealed class DescargarAdjuntoEndpoint(RepositorioBitacora repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Get("/api/bitacora/adjuntos/{id:int}");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var archivo = await repositorio.AdjuntoAsync(Route<int>("id"), ct);
        if (archivo is null)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-01", "El adjunto no existe."), statusCode: 404));
            return;
        }

        // Siempre como descarga (Content-Disposition: attachment) y sin que el navegador adivine el tipo:
        // así un archivo subido nunca se ejecuta dentro del portal.
        HttpContext.Response.Headers["X-Content-Type-Options"] = "nosniff";
        await Send.ResultAsync(Results.File(archivo.Contenido, archivo.Tipo, archivo.Nombre));
    }
}
