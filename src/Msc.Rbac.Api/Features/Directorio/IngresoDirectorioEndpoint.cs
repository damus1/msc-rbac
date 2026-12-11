using System.Net.Mail;
using System.Text.RegularExpressions;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Directorio;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Directorio;

public sealed class IngresoRequest
{
    public string? Usuario { get; set; }
    public string? Nombre { get; set; }
    public string? Correo { get; set; }
    public string? Departamento { get; set; }
    public string? Agencia { get; set; }
}

/// <summary>
/// POST /api/directorio-simulado/ingresos — simula el aviso del directorio (AD) cuando entra una persona nueva (D-12, T-13).
/// La agrega a dbo.tb_usuario_ad_staging y sincroniza al instante: queda como colaborador sin cuenta y ya puede pedir acceso.
/// Es la contraparte de /desvinculaciones. Solo Administrador TI y solo con DirectorioSimulado:Habilitado = true.
/// </summary>
public sealed partial class IngresoDirectorioEndpoint(
    IRepositorioDirectorio repositorio, ServicioSincronizacion servicio, IConfiguration configuracion)
    : Endpoint<IngresoRequest>
{
    [GeneratedRegex("^[a-z0-9._-]{3,50}$")]
    private static partial Regex FormatoUsuario();

    public override void Configure()
    {
        Post("/api/directorio-simulado/ingresos");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(IngresoRequest req, CancellationToken ct)
    {
        if (!configuracion.GetValue("DirectorioSimulado:Habilitado", false))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var usuario = (req.Usuario ?? "").Trim().ToLowerInvariant();
        var nombre = (req.Nombre ?? "").Trim();
        var correo = (req.Correo ?? "").Trim();

        string? error = null;
        if (!FormatoUsuario().IsMatch(usuario))
            error = "El usuario debe tener de 3 a 50 caracteres: letras minúsculas, números, punto, guion o guion bajo.";
        else if (nombre.Length is 0 or > 150)
            error = "Escriba el nombre (hasta 150 caracteres).";
        else if (correo.Length > 150 || !MailAddress.TryCreate(correo, out _))
            error = "Escriba un correo válido: ahí llegará el enlace para crear la contraseña.";

        if (error is not null)
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-03", error), statusCode: 400));
            return;
        }

        var agregado = await repositorio.AgregarAlDirectorioAsync(new IngresoDirectorio(
            usuario, nombre, correo, Recortar(req.Departamento), Recortar(req.Agencia)), ct);
        if (!agregado)
        {
            await Send.ResultAsync(Results.Json(new ErrorResponse("ERR-02",
                $"{usuario} ya está en el directorio."), statusCode: 409));
            return;
        }

        // Si la otra instancia está sincronizando, la persona igual queda en el directorio y entra en esa vuelta o en la siguiente.
        var resultado = await servicio.SincronizarAsync(OrigenSincronizacion.Evento, ct);
        await Send.ResultAsync(Results.Json(resultado, statusCode: StatusCodes.Status202Accepted));
    }

    private static string? Recortar(string? texto)
    {
        var t = texto?.Trim();
        return string.IsNullOrEmpty(t) ? null : t.Length <= 100 ? t : t[..100];
    }
}
