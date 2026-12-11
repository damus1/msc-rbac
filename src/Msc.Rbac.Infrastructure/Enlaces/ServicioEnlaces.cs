using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using Msc.Rbac.Infrastructure.Correo;
using Msc.Rbac.Infrastructure.Datos;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Infrastructure.Enlaces;

/// <summary>Dirección pública del portal (Portal:Url): con ella se arman los enlaces de los correos.</summary>
public sealed record OpcionesPortal(string Url);

/// <summary>Cómo terminó el uso de un enlace (activar o restablecer).</summary>
public enum ResultadoEnlace
{
    Correcto,
    EnlaceInvalido,   // ERR-15: usado, reemplazado por uno más nuevo, vencido o de otro tipo
    ContrasenaDebil,  // ERR-16
}

/// <summary>
/// Enlaces de un solo uso por correo (T-12): activar la cuenta (HU17) y crear una contraseña nueva (HU18).
/// </summary>
public sealed class ServicioEnlaces(
    RepositorioEnlaces repositorio,
    IServicioCorreo correo,
    IRevocacionSesiones sesiones,
    OpcionesPortal portal,
    ILogger<ServicioEnlaces> log)
{
    /// <summary>Tiempo máximo para entregar un correo: si Mailpit no responde, no se deja esperando al administrador.</summary>
    private static readonly TimeSpan EsperaCorreo = TimeSpan.FromSeconds(10);

    private readonly PasswordHasher<CuentaAcceso> hasher = new();

    /// <summary>Al aprobar una solicitud (HU16): envía el enlace de activación a la cuenta recién creada.</summary>
    public async Task EnviarActivacionPorSolicitudAsync(int idSolicitud, CancellationToken ct)
    {
        var destinatario = await repositorio.BuscarDestinatarioPorSolicitudAsync(idSolicitud, ct)
            ?? throw new InvalidOperationException($"La solicitud {idSolicitud} no tiene una cuenta creada.");
        await EnviarAsync(destinatario, RepositorioEnlaces.Activacion, ct);
    }

    /// <summary>Reenviar la activación: solo si la cuenta sigue PENDIENTE_ACTIVACION. Invalida el enlace anterior.</summary>
    public async Task ReenviarActivacionAsync(string usuario, CancellationToken ct)
    {
        var destinatario = await repositorio.BuscarDestinatarioAsync(usuario, ct);
        if (destinatario is { Estado: "PENDIENTE_ACTIVACION" })
            await EnviarAsync(destinatario, RepositorioEnlaces.Activacion, ct);
    }

    /// <summary>Recuperar la contraseña (HU18): solo si la cuenta está ACTIVA o BLOQUEADA.</summary>
    public async Task RecuperarAsync(string usuario, CancellationToken ct)
    {
        var destinatario = await repositorio.BuscarDestinatarioAsync(usuario, ct);
        if (destinatario is { Estado: "ACTIVA" or "BLOQUEADA" })
            await EnviarAsync(destinatario, RepositorioEnlaces.Restablecimiento, ct);
    }

    /// <summary>Crear la contraseña con el enlace de activación: la cuenta queda ACTIVA.</summary>
    public Task<ResultadoEnlace> ActivarAsync(string token, string contrasena, CancellationToken ct) =>
        UsarAsync(token, RepositorioEnlaces.Activacion, contrasena, ct);

    /// <summary>
    /// Crear una contraseña nueva con el enlace de recuperación: reinicia los intentos, desbloquea la cuenta,
    /// registra CONTRASENA_RESTABLECIDA y cierra las sesiones abiertas en los dos servidores.
    /// </summary>
    public Task<ResultadoEnlace> RestablecerAsync(string token, string contrasena, CancellationToken ct) =>
        UsarAsync(token, RepositorioEnlaces.Restablecimiento, contrasena, ct);

    private async Task<ResultadoEnlace> UsarAsync(string token, string tipo, string contrasena, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 100)
            return ResultadoEnlace.EnlaceInvalido;

        var enlace = await repositorio.BuscarVigenteAsync(token.Trim(), tipo, ct);
        if (enlace is null)
            return ResultadoEnlace.EnlaceInvalido;

        // La contraseña débil no gasta el enlace: la persona puede corregirla y volver a intentar.
        if (!PoliticaContrasena.EsValida(contrasena, enlace.Usuario))
            return ResultadoEnlace.ContrasenaDebil;

        var hash = hasher.HashPassword(null!, contrasena);
        if (!await repositorio.UsarAsync(enlace, tipo, hash, ct))
            return ResultadoEnlace.EnlaceInvalido;

        if (tipo == RepositorioEnlaces.Restablecimiento)
        {
            try
            {
                await sesiones.CerrarSesionesAsync(enlace.Usuario, ct);
            }
            catch (Exception ex)
            {
                // La contraseña ya cambió. Si Redis no responde, las sesiones se validan contra SQL Server.
                log.LogWarning(ex, "No se pudieron cerrar en Redis las sesiones de {Usuario} tras restablecer.", enlace.Usuario);
            }
        }

        return ResultadoEnlace.Correcto;
    }

    private async Task EnviarAsync(Destinatario d, string tipo, CancellationToken ct)
    {
        var token = await repositorio.CrearAsync(d.IdCuenta, tipo, ct);
        var activacion = tipo == RepositorioEnlaces.Activacion;
        var enlace = $"{portal.Url.TrimEnd('/')}/#{(activacion ? "activar" : "restablecer")}={token}";

        var asunto = activacion
            ? "Active su cuenta del portal de accesos"
            : "Cree una nueva contraseña del portal de accesos";
        var cuerpo = activacion
            ? $"""
              Hola {d.Nombre}:

              Su solicitud de acceso al Portal de Accesos de MSC Chile fue aprobada.
              Para activar su cuenta ({d.Usuario}), abra este enlace y cree su contraseña:

              {enlace}

              El enlace sirve una sola vez y vence en 15 minutos. Si venció, pida uno nuevo en el portal
              con "Mi enlace venció: pedir otro".

              Si usted no pidió acceso, ignore este correo.
              """
            : $"""
              Hola {d.Nombre}:

              Recibimos una solicitud para crear una nueva contraseña de su cuenta ({d.Usuario}).
              Abra este enlace y cree la contraseña nueva:

              {enlace}

              El enlace sirve una sola vez y vence en 15 minutos. Al crear la contraseña nueva se cierran
              las sesiones abiertas y, si su cuenta estaba bloqueada, se desbloquea.

              Si usted no lo pidió, ignore este correo: su contraseña actual sigue igual.
              """;

        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(EsperaCorreo);
        await correo.EnviarAsync(d.Correo, asunto, cuerpo, limite.Token);
        log.LogInformation("Enlace de {Tipo} enviado a la cuenta {Usuario}.", activacion ? "activación" : "recuperación", d.Usuario);
    }
}
