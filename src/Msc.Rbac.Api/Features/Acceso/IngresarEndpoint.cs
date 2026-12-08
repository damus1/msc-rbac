using System.Net;
using System.Security.Claims;
using FastEndpoints;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Msc.Rbac.Infrastructure.Acceso;

namespace Msc.Rbac.Api.Features.Acceso;  

public sealed record IngresarRequest(string Usuario, string Contrasena);
public sealed record SesionResponse(string Usuario, string Nombre, string Rol);
public sealed record ErrorResponse(string Codigo, string Mensaje);

/// <summary>POST /api/auth/ingresar: revisa usuario y contraseña y crea la sesión.</summary>
public sealed class IngresarEndpoint(ServicioIngreso servicio) : Endpoint<IngresarRequest, SesionResponse>
{
    public override void Configure() // Configura la ruta y el método HTTP del endpoint
    {
        Post("/api/auth/ingresar");
        AllowAnonymous(); // permite que cualquiera pueda llamar a este endpoint sin autenticación previa
    }

    public override async Task HandleAsync(IngresarRequest req, CancellationToken ct)
    {
        var (resultado, cuenta) = await servicio.IngresarAsync(req.Usuario ?? "", req.Contrasena ?? "", ct); //

        if (resultado == ResultadoIngreso.Bloqueada) 
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-14", "La cuenta está bloqueada por 15 minutos por intentos fallidos."), statusCode: 423)); 
            return;
        }

        if (resultado == ResultadoIngreso.CredencialesInvalidas || cuenta is null)
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-13", "Usuario o contraseña incorrectos."), statusCode: 401)); 
            return;
        }

        var datos = new ClaimsIdentity(
            [
                new Claim(ClaimTypes.NameIdentifier, cuenta.IdCuenta.ToString()),
                new Claim(ClaimTypes.Name, cuenta.Usuario),
                new Claim(ClaimTypes.GivenName, cuenta.Nombre),
                new Claim(ClaimTypes.Role, cuenta.Rol),
            ], CookieAuthenticationDefaults.AuthenticationScheme);

            await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(datos));
            await Send.OkAsync(new SesionResponse(cuenta.Usuario, cuenta.Nombre, cuenta.Rol), ct
        );
    }
}