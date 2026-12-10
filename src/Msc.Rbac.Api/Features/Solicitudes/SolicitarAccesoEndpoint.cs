using FastEndpoints;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;
using Msc.Rbac.Infrastructure.Solicitudes;

namespace Msc.Rbac.Api.Features.Solicitudes;

public sealed record SolicitarAccesoRequest(string Usuario);

/// <summary>POST /api/solicitudes-acceso: un colaborador pide acceso al portal (HU15)</summary>
public sealed class SolicitarAccesoEndpoint(RepositorioSolicitudes repositorio) : Endpoint<SolicitarAccesoRequest>
{
    public override void Configure() // Configura la ruta y los permisos de este endpoint
    {
        Post("/api/solicitudes-acceso");
        AllowAnonymous();
    }

    public override async Task HandleAsync(SolicitarAccesoRequest req, CancellationToken ct)
    {
        var usuario = (req.Usuario ?? "").Trim().ToLowerInvariant();    // Normaliza el nombre de usuario: sin espacios y en minúsculas
        var resultado = await repositorio.CrearAsync(usuario, ct);

        ErrorResponse? error = resultado switch // Devuelve un error si la solicitud no se pudo crear, o null si se creó correctamente
        {
            ResultadoSolicitud.NoEstaEnDirectorio => new("ERR-01", "No encontramos ese usuario en el directorio de la empresa."),
            ResultadoSolicitud.YaTieneCuenta => new("ERR-02", "Ese usuario ya tiene una cuenta en el portal."),
            ResultadoSolicitud.YaTienePendiente => new ("ERR-02", "Ya existe una solicitud pendiente para este usuario."),
            _ => null
        };

        if (error is not null)
        {
            await Send.ResultAsync(Results.Json(error, statusCode: 400)); // Devuelve un 400 con el error en formato JSON
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
