using FastEndpoints;
using Msc.Rbac.Infrastructure.Excepciones;

namespace Msc.Rbac.Api.Features.Excepciones;

/// <summary>GET /api/excepciones?estado=PENDIENTE|APROBADA|TODAS (T-19).</summary>
public sealed class ListarExcepcionesEndpoint(RepositorioExcepciones repositorio)
    : EndpointWithoutRequest<List<ExcepcionVista>>
{
    public override void Configure()
    {
        Get("/api/excepciones");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var estado = (Query<string>("estado", isRequired: false) ?? "TODAS").ToUpperInvariant();
        if (estado is not ("PENDIENTE" or "APROBADA" or "TODAS"))
            estado = "TODAS";
        await Send.OkAsync(await repositorio.ListarAsync(estado, null, ct), ct);
    }
}