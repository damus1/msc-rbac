using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Enlaces;

/// <summary>A quién se le envía el enlace.</summary>
public sealed record Destinatario(int IdCuenta, string Usuario, string Nombre, string Correo, string Estado);

/// <summary>Un enlace sin usar, sin invalidar y sin vencer, con la cuenta a la que pertenece.</summary>
public sealed record EnlaceVigente(int IdEnlace, int IdCuenta, int IdColaborador, string Usuario, string EstadoCuenta);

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

    /// <summary>
    /// Busca el enlace por el hash del token (RI-09). Devuelve null si no existe, ya se usó, fue reemplazado
    /// por uno más nuevo o venció a los 15 minutos (ERR-15). Un token de activación no sirve para restablecer.
    /// </summary>
    public async Task<EnlaceVigente?> BuscarVigenteAsync(string token, string tipo, CancellationToken ct)
    {
        const string sql = """
            SELECT e.id_enlace, e.id_cuenta, c.id_colaborador, c.nombre_usuario, c.estado
            FROM rbac.enlace_un_uso e
            JOIN rbac.cuenta c ON c.id_cuenta = e.id_cuenta
            WHERE e.hash_token = @hash AND e.tipo = @tipo
              AND e.usado_en IS NULL AND e.invalidado = 0 AND e.expira_en > SYSUTCDATETIME()
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@hash", Hash(token));
        cmd.Parameters.AddWithValue("@tipo", tipo);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct))
            return null;

        return new EnlaceVigente(lector.GetInt32(0), lector.GetInt32(1), lector.GetInt32(2), lector.GetString(3),
            lector.GetString(4));
    }

    /// <summary>
    /// Usa el enlace y deja la contraseña nueva, todo o nada en una transacción:
    /// marca el enlace como usado (si otro lo usó un instante antes, no hace nada y devuelve false),
    /// guarda solo el hash de la contraseña, deja la cuenta ACTIVA con los intentos en cero y sin bloqueo,
    /// cambia el sello de seguridad, invalida los demás enlaces del mismo tipo y registra el evento.
    /// </summary>
    public async Task<bool> UsarAsync(EnlaceVigente enlace, string tipo, string hashContrasena, CancellationToken ct)
    {
        var (estadosPermitidos, evento, justificacion) = tipo == Activacion
            ? ("'PENDIENTE_ACTIVACION'", "CUENTA_ACTIVADA", "Cuenta activada con el enlace del correo")
            : ("'ACTIVA','BLOQUEADA'", "CONTRASENA_RESTABLECIDA", "Contraseña restablecida con el enlace del correo");

        var sql = $$"""
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            UPDATE rbac.enlace_un_uso SET usado_en = SYSUTCDATETIME()
            WHERE id_enlace = @enlace AND usado_en IS NULL AND invalidado = 0 AND expira_en > SYSUTCDATETIME();
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT CAST(0 AS bit); RETURN; END

            UPDATE rbac.cuenta
            SET hash_contrasena = @hashContrasena,
                estado = 'ACTIVA',
                intentos_fallidos = 0,
                bloqueada_hasta = NULL,
                sello_seguridad = CONVERT(varchar(100), NEWID())
            WHERE id_cuenta = @cuenta AND estado IN ({{estadosPermitidos}});
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT CAST(0 AS bit); RETURN; END

            UPDATE rbac.enlace_un_uso SET invalidado = 1
            WHERE id_cuenta = @cuenta AND tipo = @tipo AND usado_en IS NULL AND invalidado = 0;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), @evento, @usuario, @colaborador, @justificacion,
                    CONCAT(N'{"usuario":"', STRING_ESCAPE(@usuario, 'json'), N'","idCuenta":', @cuenta, N'}'));

            COMMIT;
            SELECT CAST(1 AS bit);
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@enlace", enlace.IdEnlace);
        cmd.Parameters.AddWithValue("@cuenta", enlace.IdCuenta);
        cmd.Parameters.AddWithValue("@colaborador", enlace.IdColaborador);
        cmd.Parameters.AddWithValue("@usuario", enlace.Usuario);
        cmd.Parameters.AddWithValue("@tipo", tipo);
        cmd.Parameters.AddWithValue("@hashContrasena", hashContrasena);
        cmd.Parameters.AddWithValue("@evento", evento);
        cmd.Parameters.AddWithValue("@justificacion", justificacion);
        return (bool)(await cmd.ExecuteScalarAsync(ct))!;
    }
}
