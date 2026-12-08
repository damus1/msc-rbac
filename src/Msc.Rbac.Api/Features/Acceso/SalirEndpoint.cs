using FastEndpoints;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace Msc.Rbac.Api.Features.Acceso;

/// <summary>POST /api/auth/salir: cierra la sesión borrando la cookie.</summary>
public sealed class SalirEndpoint : EndpointWithoutRequest // Endpoint sin request, porque no se necesita enviar datos en el body
{
    public override void Configure()
    {
        Post("/api/auth/salir");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme); // Cierra la sesión borrando la cookie de autenticación
        await Send.NoContentAsync(ct); // Devuelve un 204 No Content para indicar que la operación fue exitosa sin contenido adicional
    }
}
