using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Colaboradores;

public sealed record Comparacion(ColaboradorDetalle A, ColaboradorDetalle B);

/// <summary>GET /api/colaboradores/comparar?a=...&b=...: los dos colaboradores lado a lado (HU08).</summary>
public sealed class CompararColaboradoresEndpoint(RepositorioColaboradores repositorio)
    : EndpointWithoutRequest<Comparacion>
{
    public override void Configure()
    {
        Get("/api/colaboradores/comparar");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var a = (Query<string>("a", isRequired: false) ?? "").Trim().ToLowerInvariant();
        var b = (Query<string>("b", isRequired: false) ?? "").Trim().ToLowerInvariant();

        if (a == b)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-07", "Seleccione dos colaboradores distintos."), statusCode: 400));
            return;
        }

        var ca = await repositorio.DetalleAsync(a, ct);
        var cb = await repositorio.DetalleAsync(b, ct);
        if (ca is null || cb is null)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-01", "No encontramos uno de los colaboradores."), statusCode: 404));
            return;
        }

        await Send.OkAsync(new Comparacion(ca, cb), ct);
    }
}