using System.Security.Claims;
using FastEndpoints;

namespace Msc.Rbac.Api.Features.Acceso;

/// <summary>GET /api/auth/sesion: devuelve quién está conectado (lo usa el portal al recargar la página).</summary>
public sealed class SesionEndpoint : EndpointWithoutRequest<SesionResponse> // Endpoint sin request, porque no se necesita enviar datos en el body
{
    public override void Configure()
    {
        Get("/api/auth/sesion");
    }

    public override async Task HandleAsync(CancellationToken ct) // Maneja la solicitud GET /api/auth/sesion
    {
        await Send.OkAsync(new SesionResponse(
            User.FindFirstValue(ClaimTypes.Name) ?? "",
            User.FindFirstValue(ClaimTypes.GivenName) ?? "",
            User.FindFirstValue(ClaimTypes.Role) ?? ""), ct);
    }
}