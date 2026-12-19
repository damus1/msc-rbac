using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Recertificacion;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Recertificacion;

public sealed record AbrirCampanaRequest(int? IdDepartamento);

public sealed record DecisionRequest(string? Decision, string? Motivo);

/// <summary>Respuestas comunes de la recertificación (HU11).</summary>
internal static class RespuestasRecertificacion
{
    public static IResult Error(string codigo, string mensaje, int estado) =>
        Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado);

    public static IResult? DeResultado(ResultadoRecertificacion r) => r switch
    {
        ResultadoRecertificacion.NoExiste => Error("ERR-06", "La campaña o el acceso no existen.", 404),
        ResultadoRecertificacion.DepartamentoNoVigente => Error("ERR-06", "El departamento no existe o está desactivado.", 400),
        ResultadoRecertificacion.YaHayAbierta => Error("ERR-06",
            "Ese departamento ya tiene una campaña abierta. Ciérrela antes de abrir otra.", 409),
        ResultadoRecertificacion.SinAccesos => Error("ERR-06",
            "Las personas activas de ese departamento no tienen accesos vigentes que revisar.", 400),
        ResultadoRecertificacion.Cerrada => Error("ERR-05",
            "La campaña ya está cerrada: es de solo lectura. Recargue para ver su estado.", 409),
        ResultadoRecertificacion.YaDecidido => Error("ERR-05",
            "Otro administrador ya revisó ese acceso. Recargue para ver su decisión.", 409),
        ResultadoRecertificacion.QuedanPendientes => Error("ERR-03",
            "Quedan accesos sin revisar. Confirme o revoque cada uno antes de cerrar la campaña.", 400),
        _ => null,
    };
}

/// <summary>GET /api/recertificaciones: las campañas, abiertas primero, con su avance (HU11).</summary>
public sealed class ListarCampanasEndpoint(RepositorioRecertificacion repositorio)
    : EndpointWithoutRequest<List<CampanaResumen>>
{
    public override void Configure()
    {
        Get("/api/recertificaciones");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct) =>
        await Send.OkAsync(await repositorio.ListarAsync(ct), ct);
}

/// <summary>GET /api/recertificaciones/{id}: la campaña y cada acceso con su decisión (HU11).</summary>
public sealed class DetalleCampanaEndpoint(RepositorioRecertificacion repositorio) : EndpointWithoutRequest<CampanaDetalle>
{
    public override void Configure()
    {
        Get("/api/recertificaciones/{id}");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var detalle = await repositorio.DetalleAsync(Route<int>("id"), ct);
        if (detalle is null)
        {
            await Send.ResultAsync(RespuestasRecertificacion.Error("ERR-06", "La campaña no existe.", 404));
            return;
        }
        await Send.OkAsync(detalle, ct);
    }
}

/// <summary>
/// POST /api/recertificaciones: abre una campaña para un departamento (HU11). Fotografía los accesos vigentes de sus
/// personas activas. Una sola campaña abierta por departamento.
/// </summary>
public sealed class AbrirCampanaEndpoint(RepositorioRecertificacion repositorio) : Endpoint<AbrirCampanaRequest, CampanaDetalle>
{
    public override void Configure()
    {
        Post("/api/recertificaciones");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(AbrirCampanaRequest req, CancellationToken ct)
    {
        if (req.IdDepartamento is null)
        {
            await Send.ResultAsync(RespuestasRecertificacion.Error("ERR-03", "Elija el departamento.", 400));
            return;
        }

        var (resultado, id) = await repositorio.AbrirAsync(req.IdDepartamento.Value, User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasRecertificacion.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.ResultAsync(Results.Json((await repositorio.DetalleAsync(id, ct))!,
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web), statusCode: 201));
    }
}

/// <summary>
/// POST /api/recertificaciones/{id}/accesos/{idItem}: confirma o revoca un acceso (HU11). Revocar exige motivo y
/// rige al instante. La decisión es definitiva y queda en la bitácora.
/// </summary>
public sealed class DecidirAccesoEndpoint(RepositorioRecertificacion repositorio) : Endpoint<DecisionRequest>
{
    public override void Configure()
    {
        Post("/api/recertificaciones/{id}/accesos/{idItem}");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(DecisionRequest req, CancellationToken ct)
    {
        var motivo = req.Motivo?.Trim();
        var revoca = req.Decision == "REVOCA";
        if (req.Decision is not ("CONFIRMA" or "REVOCA") || (revoca && string.IsNullOrEmpty(motivo))
            || motivo is { Length: > 500 })
        {
            await Send.ResultAsync(RespuestasRecertificacion.Error("ERR-03",
                "Elija confirmar o revocar. Para revocar, escriba el motivo.", 400));
            return;
        }

        var resultado = await repositorio.DecidirAsync(
            Route<int>("id"), Route<int>("idItem"), revoca, string.IsNullOrEmpty(motivo) ? null : motivo,
            User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasRecertificacion.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}

/// <summary>POST /api/recertificaciones/{id}/cerrar: cierra la campaña si todo está revisado (HU11).</summary>
public sealed class CerrarCampanaEndpoint(RepositorioRecertificacion repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Post("/api/recertificaciones/{id}/cerrar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var resultado = await repositorio.CerrarAsync(Route<int>("id"), User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasRecertificacion.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}
