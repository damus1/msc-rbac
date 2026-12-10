using Microsoft.Extensions.Logging;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Sesiones;

/// <summary>
/// Decide en cada solicitud si una sesión (cookie) sigue valiendo.
/// Normal: pregunta a Redis si la sesión fue revocada después de iniciarse.
/// Si Redis no responde (modo degradado), revisa la cuenta en SQL Server, que es la fuente de verdad.
/// </summary>
public sealed class ValidadorSesion(IRevocacionSesiones revocaciones, IRepositorioCuentas cuentas, ILogger<ValidadorSesion> log)
{
    public async Task<bool> SigueValidaAsync(string usuario, DateTimeOffset? iniciadaEn, CancellationToken ct)
    {
        try
        {
            var revocadaDesde = await revocaciones.RevocadaDesdeAsync(usuario, ct);
            return revocadaDesde is null || (iniciadaEn is not null && iniciadaEn > revocadaDesde);
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Redis no respondió al validar la sesión de {Usuario}; se revisa en SQL Server.", usuario);
            var cuenta = await cuentas.BuscarPorUsuarioAsync(usuario, ct);
            return cuenta is { Estado: "ACTIVA" };
        }
    }
}
