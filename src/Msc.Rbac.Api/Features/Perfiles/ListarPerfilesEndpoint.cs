using FastEndpoints;
using Msc.Rbac.Infrastructure.Perfiles;

namespace Msc.Rbac.Api.Features.Perfiles;

/// <summary>GET /api/perfiles: lista de perfiles para elegir al aprobar una solicitud.</summary>
public sealed class ListarPerfilesEndpoint(RepositorioPerfiles repositorio)
    : EndpointWithoutRequest<List<PerfilResumen>>
{
    public override void Configure()
    {
        Get("/api/perfiles");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        await Send.OkAsync(await repositorio.ListarAsync(ct), ct);
    }
}