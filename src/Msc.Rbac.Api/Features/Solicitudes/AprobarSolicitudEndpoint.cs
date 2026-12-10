using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Solicitudes;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Solicitudes;

public sealed record AprobarSolicitudRequest(int IdPerfil);

/// <summary>POST /api/solicitudes-acceso/{id}/aprobar: el Admin TI aprueba y elige el perfil inicial (HU16).</summary>
public sealed class AprobarSolicitudEndpoint(RepositorioSolicitudes repositorio) : Endpoint<AprobarSolicitudRequest>
{
    public override void Configure()
    {
        Post("/api/solicitudes-acceso/{id}/aprobar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(AprobarSolicitudRequest req, CancellationToken ct)
    {
        var idSolicitud = Route<int>("id");
        var idAdmin = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var usuarioAdmin = User.FindFirstValue(ClaimTypes.Name)!;

        var resultado = await repositorio.AprobarAsync(idSolicitud, req.IdPerfil, idAdmin, usuarioAdmin, ct);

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

            case ResultadoResolucion.PerfilInactivo:
                await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-06",
                    "El perfil elegido está desactivado."), statusCode: 400));
                return;
        }

        await Send.NoContentAsync(ct);
    }
}