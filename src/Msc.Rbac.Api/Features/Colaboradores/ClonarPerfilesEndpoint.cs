using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Colaboradores;

/// <summary>Perfiles: los que el operador eligió copiar (HU08). Si no viene, se copian todos los del origen.</summary>
public sealed record ClonarRequest(string? Origen, string? Motivo, string? Ticket, List<int>? Perfiles);

/// <summary>POST /api/colaboradores/{destino}/clonar: copia los perfiles del origen, nunca las excepciones (HU08).</summary>
public sealed class ClonarPerfilesEndpoint(RepositorioColaboradores repositorio) : Endpoint<ClonarRequest>
{
    public override void Configure()
    {
        Post("/api/colaboradores/{destino}/clonar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(ClonarRequest req, CancellationToken ct)
    {
        var destino = (Route<string>("destino") ?? "").Trim().ToLowerInvariant();
        var origen = (req.Origen ?? "").Trim().ToLowerInvariant();
        var motivo = (req.Motivo ?? "").Trim();
        var ticket = (req.Ticket ?? "").Trim();

        if (origen == destino)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-07", "Seleccione dos colaboradores distintos."), statusCode: 400));
            return;
        }
        if (motivo == "" || ticket == "" || ticket.Length > 30 || motivo.Length > 500)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-03", "Complete los campos obligatorios marcados."), statusCode: 400));
            return;
        }

        if (req.Perfiles is { Count: 0 })
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-03", "Elija al menos un perfil para copiar."), statusCode: 400));
            return;
        }

        var resultado = await repositorio.ClonarPerfilesAsync(
            origen, destino, req.Perfiles?.Distinct().ToList(), motivo, ticket, User.FindFirstValue(ClaimTypes.Name)!, ct);

        var error = RespuestasColaborador.Error(resultado);
        if (error is not null)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}