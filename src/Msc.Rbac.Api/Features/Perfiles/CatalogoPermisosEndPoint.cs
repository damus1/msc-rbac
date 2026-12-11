using FastEndpoints;
using Msc.Rbac.Infrastructure.Perfiles;

namespace Msc.Rbac.Api.Features.Perfiles;

/// <summary>GET /api/catalogo-permisos: todos los permisos que se pueden poner en un perfil (HU03).</summary>
public sealed class CatalogoPermisosEndpoint(RepositorioPerfiles repositorio)
    : EndpointWithoutRequest<List<PermisoCatalogo>>
{
    public override void Configure()
    {
        Get("/api/catalogo-permisos");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct) =>
        await Send.OkAsync(await repositorio.CatalogoAsync(ct), ct);
}