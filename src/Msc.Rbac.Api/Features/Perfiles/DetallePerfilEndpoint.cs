using FastEndpoints;

using Msc.Rbac.Infrastructure.Perfiles;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Perfiles;

/// <summary>GET /api/perfiles/{id}: el perfil con sus permisos, asignados y marca (HU03).</summary>
public sealed class DetallePerfilEndpoint(RepositorioPerfiles repositorio) : EndpointWithoutRequest<PerfilDetalle>
{
    public override void Configure()
    {
        Get("/api/perfiles/{id}");;
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var perfil = await repositorio.DetalleAsync(Route<int>("id"), ct);
        if (perfil is null)
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-06", "El elemento no está vigente."), statusCode: 404));
            return;
        }
        await Send.OkAsync(perfil, ct);
    }
}