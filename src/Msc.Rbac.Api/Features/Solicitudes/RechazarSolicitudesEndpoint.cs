using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Solicitudes;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Solicitudes;

/// <summary>POST /api/solicitudes-acceso/{id}/rechazar: el Admin TI rechaza una solicitud (HU16).</summary>
public sealed class RechazarSolicitudEndpoint(RepositorioSolicitudes repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Post("/api/solicitudes-acceso/{id}/rechazar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var idSolicitud = Route<int>("id");
        var idAdmin = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        var resultado = await repositorio.RechazarAsync(idSolicitud, idAdmin, ct);

        switch (resultado)
        {
            case ResultadoResolucion.YaNoEstaPendiente:
                await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-05",
                    "La solicitud cambió. Recargue la lista."), statusCode: 409));
                return;

            case ResultadoResolucion.MismaPersona:
                await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-04",
                    "No puede resolver una solicitud que usted mismo creó."), statusCode: 403));
                return;
        }

        await Send.NoContentAsync(ct);
    }
}