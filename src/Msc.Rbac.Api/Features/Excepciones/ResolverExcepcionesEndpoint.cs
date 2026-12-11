using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Excepciones;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Excepciones;

public sealed record RechazarExcepcionRequest(string? Motivo);

/// <summary>Respuestas comunes de aprobar y rechazar.</summary>
internal static class RespuestasExcepcion
{
    public static IResult? Error(ResultadoExcepcion r) => r switch
    {
        ResultadoExcepcion.YaNoPendiente => Json("ERR-05", "La solicitud cambió. Recargue la lista.", 409),
        ResultadoExcepcion.MismaPersona => Json("ERR-04", "No puede aprobar una solicitud creada por usted.", 403),
        _ => null
    };

    public static IResult Json(string codigo, string mensaje, int estado) =>
        Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado);
}

/// <summary>POST /api/excepciones/{id}/aprobar: la aprueba otro admin y rige desde ya (T-19).</summary>
public sealed class AprobarExcepcionEndpoint(RepositorioExcepciones repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Post("/api/excepciones/{id}/aprobar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var resultado = await repositorio.ResolverAsync(Route<int>("id"), true, null,
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), User.FindFirstValue(ClaimTypes.Name)!, ct);

        var error = RespuestasExcepcion.Error(resultado);
        if (error is not null) { await Send.ResultAsync(error); return; }
        await Send.NoContentAsync(ct);
    }
}

/// <summary>POST /api/excepciones/{id}/rechazar: la rechaza otro admin, con motivo (T-19).</summary>
public sealed class RechazarExcepcionEndpoint(RepositorioExcepciones repositorio) : Endpoint<RechazarExcepcionRequest>
{
    public override void Configure()
    {
        Post("/api/excepciones/{id}/rechazar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(RechazarExcepcionRequest req, CancellationToken ct)
    {
        var motivo = (req.Motivo ?? "").Trim();
        if (motivo == "" || motivo.Length > 500)
        {
            await Send.ResultAsync(RespuestasExcepcion.Json("ERR-03", "Complete los campos obligatorios marcados.", 400));
            return;
        }

        var resultado = await repositorio.ResolverAsync(Route<int>("id"), false, motivo,
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), User.FindFirstValue(ClaimTypes.Name)!, ct);

        var error = RespuestasExcepcion.Error(resultado);
        if (error is not null) { await Send.ResultAsync(error); return; }
        await Send.NoContentAsync(ct);
    }
}