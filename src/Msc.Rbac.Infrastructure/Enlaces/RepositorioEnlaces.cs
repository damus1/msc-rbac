using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Enlaces;

/// <summary>A quién se le envía el enlace.</summary>
public sealed record Destinatario(int IdCuenta, string Usuario, string Nombre, string Correo, string Estado);

/// <summary>Crea, valida y usa los enlaces de un solo uso de rbac.enlace_un_uso.</summary>
public sealed class RepositorioEnlaces(FabricaConexiones conexiones)
{
    public const string Activacion = "A";
    public const string Restablecimiento = "R";

    /// <summary>Hash SHA-256 del token: es lo único que se guarda en la base (RI-09).</summary>
    public static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));

    // Busca la cuenta de un usuario y el correo de su colaborador.
    public Task<Destinatario?> BuscarDestinatarioAsync(string usuario, CancellationToken ct) =>
        BuscarAsync("c.nombre_usuario = @valor", usuario, ct);

    // Busca la cuenta creada al aprobar una solicitud.
    public Task<Destinatario?> BuscarDestinatarioPorSolicitudAsync(int idSolicitud, CancellationToken ct) =>
        BuscarAsync("c.id_colaborador = (SELECT id_colaborador FROM rbac.solicitud_acceso WHERE id_solicitud = @valor)",
            idSolicitud, ct);

    private async Task<Destinatario?> BuscarAsync(string condicion, object valor, CancellationToken ct)
    {
        var sql = $"""
            SELECT c.id_cuenta, c.nombre_usuario, co.nombre, co.correo, c.estado
            FROM rbac.cuenta c
            JOIN rbac.colaborador co ON co.id_colaborador = c.id_colaborador
            WHERE {condicion}
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@valor", valor);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct))
            return null;

        return new Destinatario(lector.GetInt32(0), lector.GetString(1), lector.GetString(2),
            lector.GetString(3), lector.GetString(4));
    }

    // Crea un enlace nuevo, invalida los anteriores del mismo tipo y devuelve el token (solo va en el correo).
    public async Task<string> CrearAsync(int idCuenta, string tipo, CancellationToken ct)
    {
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .Replace('+', '-').Replace('/', '_').TrimEnd('=');

        const string sql = """
            SET XACT_ABORT ON;
            BEGIN TRAN;
            UPDATE rbac.enlace_un_uso SET invalidado = 1
            WHERE id_cuenta = @cuenta AND tipo = @tipo AND usado_en IS NULL AND invalidado = 0;

            INSERT rbac.enlace_un_uso (id_cuenta, tipo, hash_token, expira_en)
            VALUES (@cuenta, @tipo, @hash, DATEADD(MINUTE, 15, SYSUTCDATETIME()));
            COMMIT;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@cuenta", idCuenta);
        cmd.Parameters.AddWithValue("@tipo", tipo);
        cmd.Parameters.AddWithValue("@hash", Hash(token));
        await cmd.ExecuteNonQueryAsync(ct);
        return token;
    }
}