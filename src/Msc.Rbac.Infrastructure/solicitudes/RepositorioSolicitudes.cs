using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Solicitudes;

/// <summary>Cómo terminó un intento de pedir acceso.</summary>
public enum ResultadoSolicitud
{
    Creada,
    NoEstaEnDirectorio,   // ERR-01
    YaTieneCuenta,        // ERR-02
    YaTienePendiente      // ERR-02
}

/// <summary>Una solicitud tal como la ve el Admin TI en la lista.</summary>
public sealed record SolicitudPendiente(
    int Id,
    string Usuario,
    string Nombre,
    string? Departamento,
    DateTime CreadaEn,
    string Estado);

/// <summary>Cómo terminó un intento de aprobar o rechazar.</summary>
public enum ResultadoResolucion
{
    Correcta,
    YaNoEstaPendiente,   // ERR-05
    MismaPersona,        // ERR-04
    PerfilInactivo       // ERR-06
}

/// <summary>Crea, lista y resuelve solicitudes de acceso en rbac.solicitud_acceso.</summary>
public sealed class RepositorioSolicitudes(FabricaConexiones conexiones)
{
    // Crea una solicitud de acceso para el usuario dado.
    public async Task<ResultadoSolicitud> CrearAsync(string usuario, CancellationToken ct)
    {
        const string sqlBuscar = """
            SELECT c.id_colaborador,
                   CASE WHEN EXISTS (SELECT 1 FROM rbac.cuenta cu WHERE cu.id_colaborador = c.id_colaborador)
                        THEN 1 ELSE 0 END
            FROM rbac.colaborador c
            JOIN dbo.tb_usuario_ad_staging ad ON ad.dc_usuario = c.dc_usuario
            WHERE c.dc_usuario = @usuario AND c.estado = 'ACTIVO'
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);

        int idColaborador;
        await using (var buscar = new SqlCommand(sqlBuscar, cn))
        {
            buscar.Parameters.AddWithValue("@usuario", usuario);
            await using var lector = await buscar.ExecuteReaderAsync(ct);
            if (!await lector.ReadAsync(ct))
                return ResultadoSolicitud.NoEstaEnDirectorio;
            if (lector.GetInt32(1) == 1)
                return ResultadoSolicitud.YaTieneCuenta;
            idColaborador = lector.GetInt32(0);
        }

        try
        {
            await using var insertar = new SqlCommand(
                "INSERT rbac.solicitud_acceso (id_colaborador) VALUES (@id)", cn);
            insertar.Parameters.AddWithValue("@id", idColaborador);
            await insertar.ExecuteNonQueryAsync(ct);
            return ResultadoSolicitud.Creada;
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627) // duplicado: ya hay una pendiente
        {
            return ResultadoSolicitud.YaTienePendiente;
        }
    }

    // Devuelve todas las solicitudes pendientes, las más antiguas primero.
    public async Task<List<SolicitudPendiente>> ListarPendientesAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT s.id_solicitud, c.dc_usuario, c.nombre, c.departamento_ad, s.creada_en, s.estado
            FROM rbac.solicitud_acceso s
            JOIN rbac.colaborador c ON c.id_colaborador = s.id_colaborador
            WHERE s.estado = 'PENDIENTE'
            ORDER BY s.creada_en
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        await using var lector = await cmd.ExecuteReaderAsync(ct);

        var lista = new List<SolicitudPendiente>();
        while (await lector.ReadAsync(ct))
        {
            lista.Add(new SolicitudPendiente(
                lector.GetInt32(0),
                lector.GetString(1),
                lector.GetString(2),
                lector.IsDBNull(3) ? null : lector.GetString(3),
                DateTime.SpecifyKind(lector.GetDateTime(4), DateTimeKind.Utc),
                lector.GetString(5)));
        }
        return lista;
    }

    // Rechaza una solicitud si todavía está pendiente.
    public async Task<ResultadoResolucion> RechazarAsync(int idSolicitud, int idAdmin, CancellationToken ct)
    {
        const string sql = """
            UPDATE rbac.solicitud_acceso
            SET estado = 'RECHAZADA', resuelta_en = SYSUTCDATETIME(), resuelta_por = @admin
            WHERE id_solicitud = @id AND estado = 'PENDIENTE'
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idSolicitud);
        cmd.Parameters.AddWithValue("@admin", idAdmin);

        try
        {
            var filas = await cmd.ExecuteNonQueryAsync(ct);
            return filas == 0 ? ResultadoResolucion.YaNoEstaPendiente : ResultadoResolucion.Correcta;
        }
        catch (SqlException ex) when (ex.Number == 547) // viola ck_solicitud_separacion (RI-03)
        {
            return ResultadoResolucion.MismaPersona;
        }
    }

    // Aprueba la solicitud: crea la cuenta, asigna el perfil y registra el evento, todo o nada.
    public async Task<ResultadoResolucion> AprobarAsync(
        int idSolicitud, int idPerfil, int idAdmin, string usuarioAdmin, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            -- 1. El perfil tiene que existir y estar activo (ERR-06)
            DECLARE @version int = (SELECT version_actual FROM rbac.perfil WHERE id_perfil = @perfil AND activo = 1);
            IF @version IS NULL BEGIN ROLLBACK; SELECT 'PERFIL'; RETURN; END

            -- 2. La solicitud tiene que seguir pendiente (ERR-05)
            DECLARE @colab TABLE (id int);
            UPDATE rbac.solicitud_acceso
            SET estado = 'APROBADA', resuelta_en = SYSUTCDATETIME(), resuelta_por = @admin, id_perfil_inicial = @perfil
            OUTPUT inserted.id_colaborador INTO @colab
            WHERE id_solicitud = @id AND estado = 'PENDIENTE';
            DECLARE @idColab int = (SELECT id FROM @colab);
            IF @idColab IS NULL BEGIN ROLLBACK; SELECT 'CAMBIO'; RETURN; END

            -- 3. La cuenta, sin contraseña hasta que la active (T-12)
            INSERT rbac.cuenta (id_colaborador, nombre_usuario, rol, estado)
            SELECT id_colaborador, dc_usuario, 'COLABORADOR', 'PENDIENTE_ACTIVACION'
            FROM rbac.colaborador WHERE id_colaborador = @idColab;

            -- 4. El evento en la bitácora (RI-07)
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'ACCESO_APROBADO', @operador, @idColab, N'Solicitud de acceso aprobada',
                    CONCAT(N'{"idSolicitud":', @id, N',"idPerfil":', @perfil, N',"version":', @version, N'}'));
            DECLARE @idEvento bigint = SCOPE_IDENTITY();

            -- 5. La asignación del perfil, ligada al evento (si ya lo tiene vigente, se mantiene)
            IF NOT EXISTS (SELECT 1 FROM rbac.asignacion_perfil
                           WHERE id_colaborador = @idColab AND id_perfil = @perfil AND fecha_fin IS NULL)
                INSERT rbac.asignacion_perfil (id_colaborador, id_perfil, version, id_evento_origen)
                VALUES (@idColab, @perfil, @version, @idEvento);

            -- 6. Los permisos efectivos que da ese perfil
            INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
            SELECT c.dc_usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
            FROM rbac.colaborador c
            JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = @perfil AND pvp.version = @version
            WHERE c.id_colaborador = @idColab
              AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                              WHERE pe.dc_usuario = c.dc_usuario AND pe.dc_sistema = pvp.dc_sistema
                                AND pe.dc_perfil = pvp.dc_perfil);

            -- 7. Aviso para replicar el cambio al sistema legado
            INSERT rbac.cambio_pendiente (dc_usuario)
            SELECT dc_usuario FROM rbac.colaborador WHERE id_colaborador = @idColab;

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idSolicitud);
        cmd.Parameters.AddWithValue("@perfil", idPerfil);
        cmd.Parameters.AddWithValue("@admin", idAdmin);
        cmd.Parameters.AddWithValue("@operador", usuarioAdmin);

        try
        {
            var resultado = (string?)await cmd.ExecuteScalarAsync(ct);
            return resultado switch
            {
                "PERFIL" => ResultadoResolucion.PerfilInactivo,
                "CAMBIO" => ResultadoResolucion.YaNoEstaPendiente,
                _ => ResultadoResolucion.Correcta
            };
        }
        catch (SqlException ex) when (ex.Number == 547) // viola ck_solicitud_separacion (RI-03)
        {
            return ResultadoResolucion.MismaPersona;
        }
    }
}