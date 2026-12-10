using Msc.Rbac.Api.Features.Acceso;
using Msc.Rbac.Infrastructure.Bajas;

namespace Msc.Rbac.Api.Features.Bajas;

/// <summary>Lo que devuelve una baja correcta.</summary>
public sealed record BajaResponse(string Usuario, string Estado, int PerfilesCerrados, int ExcepcionesRevocadas, int PermisosQuitados);

/// <summary>Traduce los errores de la baja al estado HTTP del contrato (docs/CONTRATO-API-H2.md).</summary>
public static class RespuestasBaja
{
    public static IResult Error(ResultadoBaja r) => Results.Json(
        new ErrorResponse(r.Codigo!, r.Mensaje!),
        statusCode: r.Codigo switch
        {
            ErroresBaja.NoExiste => StatusCodes.Status404NotFound,
            ErroresBaja.YaDesactivado => StatusCodes.Status409Conflict,
            ErroresBaja.Conflicto => StatusCodes.Status409Conflict,
            ErroresBaja.NoPermitido => StatusCodes.Status403Forbidden,
            _ => StatusCodes.Status400BadRequest,
        });

    public static BajaResponse Ok(string usuario, ResumenBaja resumen) =>
        new(usuario, "DESACTIVADO", resumen.PerfilesCerrados, resumen.ExcepcionesRevocadas, resumen.PermisosQuitados);
}
