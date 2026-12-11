using System.Security.Claims;
using FastEndpoints;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Msc.Rbac.Infrastructure.Datos;
using Msc.Rbac.Infrastructure.Enlaces;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Api.Features.Acceso;

public sealed record CambiarContrasenaRequest(string? Actual, string? Nueva);

/// <summary>POST /api/cuentas/cambiar-contrasena: cambia la contraseña y cierra las demás sesiones (T-21, CP-45).</summary>
public sealed class CambiarContrasenaEndpoint(IRepositorioCuentas cuentas, IRevocacionSesiones sesiones)
    : Endpoint<CambiarContrasenaRequest>
{
    private static readonly PasswordHasher<CuentaAcceso> Hasher = new();

    public override void Configure()
    {
        Post("/api/cuentas/cambiar-contrasena");
    }

    public override async Task HandleAsync(CambiarContrasenaRequest req, CancellationToken ct)
    {
        var usuario = User.FindFirstValue(ClaimTypes.Name)!;
        var actual = req.Actual ?? "";
        var nueva = req.Nueva ?? "";

        if (actual == "" || nueva == "")
        {
            await Error("ERR-03", "Complete los campos obligatorios marcados.");
            return;
        }

        // 1. La contraseña actual tiene que ser la correcta (ERR-13)
        var cuenta = await cuentas.BuscarPorUsuarioAsync(usuario, ct);
        if (cuenta?.HashContrasena is null
            || Hasher.VerifyHashedPassword(cuenta, cuenta.HashContrasena, actual) == PasswordVerificationResult.Failed)
        {
            await Error("ERR-13", "La contraseña actual no es correcta.");
            return;
        }

        // 2. La nueva tiene que cumplir la política y ser distinta (ERR-16)
        if (!PoliticaContrasena.EsValida(nueva, usuario) || nueva == actual)
        {
            await Error("ERR-16", PoliticaContrasena.Mensaje);
            return;
        }

        // 3. Guardar solo el hash, cerrar las demás sesiones y renovar la de este navegador
        await cuentas.CambiarContrasenaAsync(cuenta.IdCuenta, Hasher.HashPassword(cuenta, nueva), usuario, ct);
                try
        {
            await sesiones.CerrarSesionesAsync(usuario, ct);
        }
        catch (Exception ex)
        {
            // La contraseña ya quedó cambiada. Si Redis no responde, las sesiones se validan contra SQL Server.
            Logger.LogWarning(ex, "No se pudieron cerrar las demás sesiones de {Usuario} en Redis.", usuario);
        }
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, User,
            new AuthenticationProperties { IssuedUtc = DateTimeOffset.UtcNow.AddSeconds(1) });           

        await Send.NoContentAsync(ct);
    }

    private Task Error(string codigo, string mensaje) =>
        Send.ResultAsync(Results.Json(new ErrorResponse(codigo, mensaje), statusCode: 400));
}