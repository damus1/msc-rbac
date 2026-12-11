using FastEndpoints;
using Msc.Rbac.Infrastructure.Permisos;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Aplicaciones;

/// <summary>
/// GET /api/aplicaciones/permisos/{usuario}?sistema=10 — la consulta que hacen las 37 aplicaciones satélite
/// (T-22, HU05, RF-05). No usa la sesión del portal: la aplicación se identifica con X-Aplicacion y
/// X-Clave-Aplicacion (CP-42). Responde primero desde Redis y, si no está o Redis no responde, desde SQL Server.
/// El encabezado X-Cache dice de dónde salió: HIT, MISS, SIN-CACHE (RD-02) o DEGRADADO (RD-03).
/// </summary>
public sealed class PermisosAplicacionEndpoint(AutenticadorAplicaciones autenticador, ServicioConsultaPermisos servicio)
    : EndpointWithoutRequest<DocumentoPermisos>
{
    public const int LargoMaximoUsuario = 50; // igual que dbo.tb_usuario.dc_usuario

    public override void Configure()
    {
        Get("/api/aplicaciones/permisos/{usuario}");
        AllowAnonymous(); // no hay sesión de persona: la autorización es la clave de la aplicación (abajo)
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var aplicacion = HttpContext.Request.Headers["X-Aplicacion"].ToString();
        var clave = HttpContext.Request.Headers["X-Clave-Aplicacion"].ToString();
        if (!await autenticador.EsValidaAsync(aplicacion, clave, ct))
        {
            // Mismo mensaje para aplicación inexistente, inactiva o clave incorrecta (no da pistas).
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-09", "La aplicación o su clave no son válidas."), statusCode: 401));
            return;
        }

        var usuario = (Route<string>("usuario") ?? "").Trim().ToLowerInvariant();
        int? sistema = null;
        var textoSistema = Query<string>("sistema", isRequired: false);
        if (!string.IsNullOrEmpty(textoSistema))
        {
            if (!int.TryParse(textoSistema, out var numero))
            {
                await Send.ResultAsync(Results.Json(
                    new ErrorResponse("ERR-03", "El parámetro sistema debe ser un número."), statusCode: 400));
                return;
            }
            sistema = numero;
        }

        // Un usuario imposible responde igual que uno desactivado: lista vacía (CP-06), sin ir a la base.
        if (usuario.Length is 0 or > LargoMaximoUsuario)
        {
            HttpContext.Response.Headers["X-Cache"] = "MISS";
            await Send.OkAsync(new DocumentoPermisos(usuario, 0, []), ct);
            return;
        }

        var (documento, estado) = await servicio.ConsultarAsync(usuario, ct);
        HttpContext.Response.Headers["X-Cache"] = estado switch
        {
            EstadoCache.Hit => "HIT",
            EstadoCache.Miss => "MISS",
            EstadoCache.SinCache => "SIN-CACHE",
            _ => "DEGRADADO",
        };
        await Send.OkAsync(documento.FiltrarSistema(sistema), ct);
    }
}
