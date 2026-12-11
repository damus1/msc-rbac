using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;

namespace Msc.Rbac.Api.Features.Colaboradores;

/// <summary>GET /api/colaboradores?buscar=texto: lista de colaboradores para el Admin TI (HU07).</summary>
public sealed class BuscarColaboradoresEndpoint(RepositorioColaboradores repositorio)
    : EndpointWithoutRequest<List<ColaboradorResumen>>
{
    public override void Configure()
    {
        Get("/api/colaboradores");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var texto = (Query<string>("buscar", isRequired: false) ?? "").Trim();
        await Send.OkAsync(await repositorio.BuscarAsync(texto, ct), ct);
    }
}