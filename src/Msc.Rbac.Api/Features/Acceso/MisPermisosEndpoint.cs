using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;

namespace Msc.Rbac.Api.Features.Acceso;

/// <summary>GET /api/mis-permisos: los permisos de quien tiene la sesión, con su origen (T-21).</summary>
public sealed class MisPermisosEndpoint(RepositorioColaboradores repositorio)
    : EndpointWithoutRequest<List<PermisoEfectivo>>
{
    public override void Configure()
    {
        Get("/api/mis-permisos");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var usuario = User.FindFirstValue(ClaimTypes.Name)!;
        var colaborador = await repositorio.DetalleAsync(usuario, ct);
        await Send.OkAsync(colaborador?.Permisos ?? [], ct);
    }
}