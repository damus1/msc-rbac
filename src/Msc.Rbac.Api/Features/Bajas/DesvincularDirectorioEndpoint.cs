using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Bajas;

namespace Msc.Rbac.Api.Features.Bajas;

public sealed class DesvincularRequest
{
    public string? Usuario { get; set; }

    /// <summary>Fecha de salida que informa el directorio (opcional, queda en la bitácora). La baja rige de inmediato.</summary>
    public DateOnly? Fecha { get; set; }
}

/// <summary>
/// POST /api/directorio-simulado/desvinculaciones — primera vía de baja (T-13, D-12).
/// Simula el aviso del directorio (AD) cuando una persona deja la empresa: la saca de dbo.tb_usuario_ad_staging
/// y le quita todos los accesos al instante. Apagada por defecto (producción): se enciende con
/// DirectorioSimulado:Habilitado = true en Development y, en el servidor de evaluación, por variable de entorno.
/// </summary>
public sealed class DesvincularDirectorioEndpoint(ServicioBaja servicio, IConfiguration configuracion)
    : Endpoint<DesvincularRequest, BajaResponse>
{
    public override void Configure()
    {
        Post("/api/directorio-simulado/desvinculaciones");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(DesvincularRequest req, CancellationToken ct)
    {
        if (!configuracion.GetValue("DirectorioSimulado:Habilitado", false))
        {
            await Send.NotFoundAsync(ct);
            return;
        }

        var resultado = await servicio.DarDeBajaAsync(new SolicitudBaja(
            req.Usuario ?? "",
            OrigenBaja.Directorio,
            User.FindFirstValue(ClaimTypes.Name) ?? "",
            "Desvinculación informada por el directorio (AD)",
            Marca: null,
            req.Fecha), ct);

        if (!resultado.Correcta)
        {
            await Send.ResultAsync(RespuestasBaja.Error(resultado));
            return;
        }

        await Send.ResultAsync(Results.Json(
            RespuestasBaja.Ok(req.Usuario!.Trim(), resultado.Resumen!), statusCode: StatusCodes.Status202Accepted));
    }
}
