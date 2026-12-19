using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;

namespace Msc.Rbac.Infrastructure.Datos;

/// <summary>
/// Crea y actualiza la base de datos al arrancar, aplicando en orden los scripts de
/// database/legado (base demo del taller) y database/rbac (sistema nuevo).
/// Cada script se aplica una sola vez: queda registrado en dbo.script_aplicado.
/// Así el profesor puede levantar todo desde cero sin ejecutar SQL a mano (criterio A4).
/// </summary>
public sealed partial class InicializadorBaseDatos(string cadenaConexion, string carpetaScripts, ILogger<InicializadorBaseDatos> log)
{
    private const string BaseDatos = "SecurityNetDemo";

    private static readonly string[] Orden =
    [
        "legado/00_crear_bases.sql",
        "legado/01_esquema.sql",
        "legado/02_procedimientos.sql",
        "legado/03_datos_semilla.sql",
        "rbac/001_esquema.sql",
        "rbac/002_bitacora.sql",
        "rbac/003_datos_semilla.sql",
        "rbac/004_cuentas_prueba.sql",
        "rbac/005_adjuntos_entrevista.sql",
        "rbac/006_recalcular_permisos.sql",
        "rbac/007_procedimientos_fachada.sql",
        "rbac/008_recertificacion.sql",
    ];

    [GeneratedRegex(@"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase)]
    private static partial Regex SeparadorGo();

    public async Task EjecutarAsync(CancellationToken ct = default)
    {
        var maestro = new SqlConnectionStringBuilder(cadenaConexion) { InitialCatalog = "master" }.ConnectionString;
        await EsperarServidorAsync(maestro, ct);

        // 00 crea la base: es idempotente y se ejecuta contra master.
        await EjecutarScriptAsync(maestro, Orden[0], ct);

        var cadenaBase = new SqlConnectionStringBuilder(cadenaConexion) { InitialCatalog = BaseDatos }.ConnectionString;
        await using (var cn = new SqlConnection(cadenaBase))
        {
            await cn.OpenAsync(ct);
            await using var cmd = new SqlCommand(
                """
                IF OBJECT_ID(N'dbo.script_aplicado') IS NULL
                    CREATE TABLE dbo.script_aplicado (
                        nombre      varchar(200) NOT NULL PRIMARY KEY,
                        aplicado_en datetime2 NOT NULL DEFAULT SYSUTCDATETIME());
                """, cn);
            await cmd.ExecuteNonQueryAsync(ct);
        }

        foreach (var script in Orden.Skip(1))
        {
            if (await YaAplicadoAsync(cadenaBase, script, ct))
                continue;

            log.LogInformation("Aplicando script {Script}", script);
            await EjecutarScriptAsync(cadenaBase, script, ct);

            await using var cn = new SqlConnection(cadenaBase);
            await cn.OpenAsync(ct);
            await using var registro = new SqlCommand("INSERT dbo.script_aplicado (nombre) VALUES (@nombre)", cn);
            registro.Parameters.AddWithValue("@nombre", script);
            await registro.ExecuteNonQueryAsync(ct);
        }

        log.LogInformation("Base de datos {Base} al día", BaseDatos);
    }

    private static async Task<bool> YaAplicadoAsync(string cadena, string script, CancellationToken ct)
    {
        await using var cn = new SqlConnection(cadena);
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand("SELECT COUNT(*) FROM dbo.script_aplicado WHERE nombre = @nombre", cn);
        cmd.Parameters.AddWithValue("@nombre", script);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    private async Task EjecutarScriptAsync(string cadena, string script, CancellationToken ct)
    {
        var ruta = Path.Combine(carpetaScripts, script);
        var texto = await File.ReadAllTextAsync(ruta, ct);

        await using var cn = new SqlConnection(cadena);
        await cn.OpenAsync(ct);

        foreach (var lote in SeparadorGo().Split(texto).Where(l => !string.IsNullOrWhiteSpace(l)))
        {
            await using var cmd = new SqlCommand(lote, cn) { CommandTimeout = 120 };
            try
            {
                await cmd.ExecuteNonQueryAsync(ct);
            }
            catch (SqlException ex)
            {
                throw new InvalidOperationException($"Falló el script {script}: {ex.Message}", ex);
            }
        }
    }

    /// <summary>SQL Server en Docker tarda unos segundos en aceptar conexiones.</summary>
    private async Task EsperarServidorAsync(string cadena, CancellationToken ct)
    {
        for (var intento = 1; ; intento++)
        {
            try
            {
                await using var cn = new SqlConnection(cadena);
                await cn.OpenAsync(ct);
                return;
            }
            catch (SqlException) when (intento < 30)
            {
                log.LogInformation("Esperando a SQL Server (intento {Intento})…", intento);
                await Task.Delay(TimeSpan.FromSeconds(2), ct);
            }
        }
    }
}
