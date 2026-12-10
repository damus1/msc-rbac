using System.Net.Mail;
namespace Msc.Rbac.Infrastructure.Correo;

/// <summary>Dónde está el servidor de correo y quién envía.</summary>
public sealed record OpcionesCorreo(string Servidor, int Puerto, string Remitente);

/// <summary>Envía un correo. Es una interfaz para poder usar uno falso en las pruebas.</summary>
public interface IServicioCorreo
{
    Task EnviarAsync(string para, string asunto, string cuerpo, CancellationToken ct);
}

/// <summary>Envía por SMTP (Mailpit en desarrollo y en el servidor de evaluación).</summary>
public sealed class ServicioCorreoSmtp(OpcionesCorreo opciones) : IServicioCorreo
{
    public async Task EnviarAsync(string para, string asunto, string cuerpo, CancellationToken ct)
    {
        using var cliente = new SmtpClient(opciones.Servidor, opciones.Puerto);
        using var mensaje = new MailMessage(opciones.Remitente, para, asunto, cuerpo);
        await cliente.SendMailAsync(mensaje, ct);
    }
}