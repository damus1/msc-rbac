using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Bajas;

namespace Msc.Rbac.Api.Features.Bajas;

public sealed class BajaManualRequest
{
    public string? Motivo { get; set; }

    /// <summary>Marca (rowversion en Base64) que leyó el portal con GET /api/colaboradores/{usuario} (T-17).</summary>
    public string? Marca { get; set; }
}

/// <summary>
/// POST /api/colaboradores/{usuario}/baja — segunda vía de baja: TI la hace desde el portal cuando el aviso
/// de RR. HH. no llegó a tiempo. Quita todos los accesos al instante. 204 si resultó.
/// </summary>
public sealed class BajaManualEndpoint(ServicioBaja servicio) : Endpoint<BajaManualRequest>
{
    public override void Configure()
    {
        Post("/api/colaboradores/{usuario}/baja");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(BajaManualRequest req, CancellationToken ct)
    {
        byte[]? marca = null;
        if (!string.IsNullOrWhiteSpace(req.Marca))
        {
            try { marca = Convert.FromBase64String(req.Marca); }
            catch (FormatException) { marca = null; }
        }

        var resultado = await servicio.DarDeBajaAsync(new SolicitudBaja(
            Route<string>("usuario") ?? "",
            OrigenBaja.Manual,
            User.FindFirstValue(ClaimTypes.Name) ?? "",
            req.Motivo,
            marca), ct);

        if (!resultado.Correcta)
        {
            await Send.ResultAsync(RespuestasBaja.Error(resultado));
            return;
        }

        await Send.NoContentAsync(ct);
    }
}
