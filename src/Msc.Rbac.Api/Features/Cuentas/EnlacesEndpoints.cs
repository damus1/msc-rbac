using FastEndpoints;
using Msc.Rbac.Infrastructure.Enlaces;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Cuentas;

public sealed record EnlaceContrasenaRequest(string? Token, string? Contrasena);

public sealed record UsuarioRequest(string? Usuario);

/// <summary>Respuestas comunes de los enlaces (contrato H1).</summary>
internal static class RespuestasEnlace
{
    public static readonly ErrorResponse EnlaceInvalido = new("ERR-15", "El enlace ya fue usado o venció. Pida uno nuevo.");
    public static readonly ErrorResponse Debil = new("ERR-16", PoliticaContrasena.Mensaje);

    /// <summary>
    /// reenviar-activacion y recuperar responden siempre 202 y en un tiempo parecido, exista o no el usuario (SEC-05):
    /// el correo se envía aparte, sin que la respuesta espere a SQL Server ni a Mailpit.
    /// </summary>
    public static void EnviarAparte(string usuario, Func<string, CancellationToken, Task> envio, ILogger log, string que)
    {
        if (usuario.Length is 0 or > 50)
            return;

        _ = Task.Run(async () =>
        {
            try
            {
                await envio(usuario, CancellationToken.None);
            }
            catch (Exception ex)
            {
                log.LogError(ex, "No se pudo enviar el correo de {Que} (usuario informado: {Usuario}).", que, usuario);
            }
        });
    }

    public static string Normalizar(string? usuario) => (usuario ?? "").Trim().ToLowerInvariant();
}

/// <summary>POST /api/cuentas/activar — crea la contraseña con el enlace de activación (HU17). 204, ERR-15, ERR-16.</summary>
public sealed class ActivarCuentaEndpoint(ServicioEnlaces enlaces) : Endpoint<EnlaceContrasenaRequest>
{
    public override void Configure()
    {
        Post("/api/cuentas/activar");
        AllowAnonymous();
    }

    public override async Task HandleAsync(EnlaceContrasenaRequest req, CancellationToken ct)
    {
        var resultado = await enlaces.ActivarAsync(req.Token ?? "", req.Contrasena ?? "", ct);
        await Responder(resultado, ct);
    }

    private Task Responder(ResultadoEnlace r, CancellationToken ct) => r switch
    {
        ResultadoEnlace.Correcto => Send.NoContentAsync(ct),
        ResultadoEnlace.ContrasenaDebil => Send.ResultAsync(Results.Json(RespuestasEnlace.Debil, statusCode: 400)),
        _ => Send.ResultAsync(Results.Json(RespuestasEnlace.EnlaceInvalido, statusCode: 400)),
    };
}

/// <summary>
/// POST /api/cuentas/restablecer — crea una contraseña nueva con el enlace de recuperación (HU18): reinicia los intentos,
/// desbloquea la cuenta, registra CONTRASENA_RESTABLECIDA y cierra las sesiones abiertas. 204, ERR-15, ERR-16.
/// </summary>
public sealed class RestablecerContrasenaEndpoint(ServicioEnlaces enlaces) : Endpoint<EnlaceContrasenaRequest>
{
    public override void Configure()
    {
        Post("/api/cuentas/restablecer");
        AllowAnonymous();
    }

    public override async Task HandleAsync(EnlaceContrasenaRequest req, CancellationToken ct)
    {
        var resultado = await enlaces.RestablecerAsync(req.Token ?? "", req.Contrasena ?? "", ct);
        await (resultado switch
        {
            ResultadoEnlace.Correcto => Send.NoContentAsync(ct),
            ResultadoEnlace.ContrasenaDebil => Send.ResultAsync(Results.Json(RespuestasEnlace.Debil, statusCode: 400)),
            _ => Send.ResultAsync(Results.Json(RespuestasEnlace.EnlaceInvalido, statusCode: 400)),
        });
    }
}

/// <summary>POST /api/cuentas/reenviar-activacion — 202 siempre; si la cuenta está PENDIENTE_ACTIVACION, envía un enlace nuevo.</summary>
public sealed class ReenviarActivacionEndpoint(ServicioEnlaces enlaces, ILogger<ReenviarActivacionEndpoint> log)
    : Endpoint<UsuarioRequest>
{
    public override void Configure()
    {
        Post("/api/cuentas/reenviar-activacion");
        AllowAnonymous();
    }

    public override async Task HandleAsync(UsuarioRequest req, CancellationToken ct)
    {
        RespuestasEnlace.EnviarAparte(RespuestasEnlace.Normalizar(req.Usuario), enlaces.ReenviarActivacionAsync, log, "activación");
        await Send.ResultAsync(Results.StatusCode(StatusCodes.Status202Accepted));
    }
}

/// <summary>POST /api/cuentas/recuperar — 202 siempre; si la cuenta está ACTIVA o BLOQUEADA, envía el enlace de recuperación.</summary>
public sealed class RecuperarContrasenaEndpoint(ServicioEnlaces enlaces, ILogger<RecuperarContrasenaEndpoint> log)
    : Endpoint<UsuarioRequest>
{
    public override void Configure()
    {
        Post("/api/cuentas/recuperar");
        AllowAnonymous();
    }

    public override async Task HandleAsync(UsuarioRequest req, CancellationToken ct)
    {
        RespuestasEnlace.EnviarAparte(RespuestasEnlace.Normalizar(req.Usuario), enlaces.RecuperarAsync, log, "recuperación");
        await Send.ResultAsync(Results.StatusCode(StatusCodes.Status202Accepted));
    }
}
