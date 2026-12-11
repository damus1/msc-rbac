using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>
/// Identifica a la aplicación satélite que consulta permisos (CP-42). No usa la sesión del portal:
/// la aplicación envía su código (<c>X-Aplicacion</c>) y su clave (<c>X-Clave-Aplicacion</c>), y se compara el
/// SHA-256 de la clave con <c>rbac.aplicacion.clave_hash</c>. La clave nunca se guarda en texto.
/// El hash de cada aplicación se recuerda 1 minuto en memoria para no consultar SQL Server en cada solicitud
/// (meta de 20 ms, RNF-01); desactivar una aplicación o cambiar su clave tarda a lo más ese minuto.
/// </summary>
public sealed class AutenticadorAplicaciones(IRepositorioPermisos repositorio, TimeProvider reloj)
{
    public const int LargoMaximoClave = 200;
    private const int MaximoEnMemoria = 1000;
    private static readonly TimeSpan Vigencia = TimeSpan.FromMinutes(1);

    private readonly ConcurrentDictionary<int, (byte[]? Hash, DateTimeOffset LeidoEn)> memoria = new();

    public async Task<bool> EsValidaAsync(string? aplicacion, string? clave, CancellationToken ct)
    {
        if (!int.TryParse(aplicacion, NumberStyles.None, CultureInfo.InvariantCulture, out var dcSistema)
            || string.IsNullOrEmpty(clave) || clave.Length > LargoMaximoClave)
            return false;

        var ahora = reloj.GetUtcNow();
        if (!memoria.TryGetValue(dcSistema, out var guardado) || ahora - guardado.LeidoEn > Vigencia)
        {
            if (memoria.Count >= MaximoEnMemoria)
                memoria.Clear(); // evita que códigos inventados llenen la memoria
            guardado = (await repositorio.HashClaveAplicacionAsync(dcSistema, ct), ahora);
            memoria[dcSistema] = guardado;
        }

        if (guardado.Hash is not { Length: 32 })
            return false;

        // Comparación en tiempo constante: no revela cuántos bytes coinciden.
        var calculado = SHA256.HashData(Encoding.UTF8.GetBytes(clave));
        return CryptographicOperations.FixedTimeEquals(calculado, guardado.Hash);
    }
}
