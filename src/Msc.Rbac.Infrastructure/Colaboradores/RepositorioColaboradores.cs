using System.Security;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Colaboradores;

/// <summary>Un colaborador en la lista de búsqueda.</summary>
public sealed record ColaboradorResumen(
    string Usuario, string Nombre, string Departamento, string Estado, bool TieneCuenta, List<string> Perfiles
);

/// <summary>Un perfil asignado al colaborador, en su versión.</summary>
public sealed record PerfilDeColaborador(int IdPerfil, string Nombre, int Version);

/// <summary>Un permiso que el colaborador tiene hoy, y de dónde viene.</summary>
public sealed record PermisoEfectivo(string Sistema, string Perfil, string Origen, string Detalle, DateOnly? Vence);

/// <summary>El colaborador completo, con su marca para la concurrencia.</summary>
public sealed record ColaboradorDetalle(
    string Usuario, string Nombre, string Departamento, string Estado, bool TieneCuenta,
    List<PerfilDeColaborador> Perfiles, List<PermisoEfectivo> Permisos, List<object> Excepciones, string Marca);

/// <summary>Cómo terminó un intento de asignar o quitar un perfil.</summary>
public enum ResultadoCambio
{
    Correcto,
    NoExiste,       // ERR-01
    Desactivado,    // ERR-02
    Conflicto,      // ERR-05
    PerfilInvalido  // ERR-06 (inactivo, o ya lo tiene)
}

/// <summary>Busca colaboradores y les asigna o quita perfiles (HU07).</summary>
public sealed class RepositorioColaboradores(FabricaConexiones conexiones)
{
    //busca por usuario, nombre o departamento. Sin texto, devuelve los priomeros 100
    public async Task<List<ColaboradorResumen>> BuscarAsync(string texto, CancellationToken ct)
    {
        const string sql = """
            SELECT TOP 100 c.dc_usuario, c.nombre, ISNULL(c.departamento_ad, N''), c.estado,
                   CAST(IIF(EXISTS (SELECT 1 FROM rbac.cuenta cu
                                    WHERE cu.id_colaborador = c.id_colaborador AND cu.estado = 'ACTIVA'), 1, 0) AS bit),
                   (SELECT STRING_AGG(CONCAT(p.nombre, N' v', a.version), N'|')
                    FROM rbac.asignacion_perfil a
                    JOIN rbac.perfil p ON p.id_perfil = a.id_perfil
                    WHERE a.id_colaborador = c.id_colaborador AND a.fecha_fin IS NULL)
            FROM rbac.colaborador c
            WHERE @texto = N''
               OR c.dc_usuario LIKE @patron OR c.nombre LIKE @patron OR c.departamento_ad LIKE @patron
            ORDER BY c.nombre
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@texto", texto);
        cmd.Parameters.AddWithValue("@patron", $"%{texto}%");
        await using  var lector = await cmd.ExecuteReaderAsync(ct);

        var lista = new List<ColaboradorResumen>();
        while (await lector.ReadAsync(ct))
        {
            var perfiles = lector.IsDBNull(5) ? [] : lector.GetString(5).Split('|').ToList();
            lista.Add(new ColaboradorResumen(lector.GetString(0), lector.GetString(1), lector.GetString(2),
                lector.GetString(3), lector.GetBoolean(4), perfiles));
        }
        return lista;
    }

        // El colaborador con sus perfiles vigentes, sus permisos efectivos y su marca. null si no existe.
    public async Task<ColaboradorDetalle?> DetalleAsync(string usuario, CancellationToken ct)
    {
        const string sql = """
            SELECT c.id_colaborador, c.dc_usuario, c.nombre, ISNULL(c.departamento_ad, N''), c.estado,
                   CAST(IIF(EXISTS (SELECT 1 FROM rbac.cuenta cu
                                    WHERE cu.id_colaborador = c.id_colaborador AND cu.estado = 'ACTIVA'), 1, 0) AS bit),
                   c.fila_version
            FROM rbac.colaborador c
            WHERE c.dc_usuario = @usuario;

            SELECT p.id_perfil, p.nombre, a.version
            FROM rbac.asignacion_perfil a
            JOIN rbac.perfil p ON p.id_perfil = a.id_perfil
            JOIN rbac.colaborador c ON c.id_colaborador = a.id_colaborador
            WHERE c.dc_usuario = @usuario AND a.fecha_fin IS NULL
            ORDER BY p.nombre;

            SELECT s.dg_sistema, lp.dg_perfil, pe.origen,
                   CASE pe.origen
                       WHEN 'MIGRADO' THEN N'Migrado del sistema anterior'
                       WHEN 'PERFIL' THEN ISNULL((
                           SELECT TOP 1 CONCAT(p.nombre, N' v', a.version)
                           FROM rbac.asignacion_perfil a
                           JOIN rbac.colaborador c ON c.id_colaborador = a.id_colaborador
                           JOIN rbac.perfil_version_permiso pvp
                             ON pvp.id_perfil = a.id_perfil AND pvp.version = a.version
                            AND pvp.dc_sistema = pe.dc_sistema AND pvp.dc_perfil = pe.dc_perfil
                           JOIN rbac.perfil p ON p.id_perfil = a.id_perfil
                           WHERE c.dc_usuario = pe.dc_usuario AND a.fecha_fin IS NULL), N'Perfil')
                       ELSE ISNULL((
                           SELECT TOP 1 CONCAT(N'Concesión · ticket ', e.ticket)
                           FROM rbac.excepcion e
                           JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
                           WHERE c.dc_usuario = pe.dc_usuario AND e.dc_sistema = pe.dc_sistema
                             AND e.dc_perfil = pe.dc_perfil AND e.tipo = 'C' AND e.estado = 'APROBADA'
                           ORDER BY e.fecha_termino DESC), N'Excepción')
                   END,
                   CASE WHEN pe.origen = 'EXCEPCION' THEN (
                       SELECT MAX(e.fecha_termino)
                       FROM rbac.excepcion e
                       JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
                       WHERE c.dc_usuario = pe.dc_usuario AND e.dc_sistema = pe.dc_sistema
                         AND e.dc_perfil = pe.dc_perfil AND e.tipo = 'C' AND e.estado = 'APROBADA')
                   END
            FROM rbac.permiso_efectivo pe
            JOIN dbo.tb_sistema s ON s.dc_sistema = pe.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = pe.dc_perfil
            WHERE pe.dc_usuario = @usuario
            ORDER BY s.dg_sistema, lp.dg_perfil;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@usuario", usuario);
        await using var lector = await cmd.ExecuteReaderAsync(ct);

        // 1. El colaborador
        if (!await lector.ReadAsync(ct))
            return null;
        var dcUsuario = lector.GetString(1);
        var nombre = lector.GetString(2);
        var departamento = lector.GetString(3);
        var estado = lector.GetString(4);
        var tieneCuenta = lector.GetBoolean(5);
        var marca = Convert.ToBase64String((byte[])lector[6]);

        // 2. Sus perfiles vigentes
        await lector.NextResultAsync(ct);
        var perfiles = new List<PerfilDeColaborador>();
        while (await lector.ReadAsync(ct))
            perfiles.Add(new PerfilDeColaborador(lector.GetInt32(0), lector.GetString(1), lector.GetInt32(2)));

        // 3. Sus permisos efectivos
        await lector.NextResultAsync(ct);
        var permisos = new List<PermisoEfectivo>();
        while (await lector.ReadAsync(ct))
            permisos.Add(new PermisoEfectivo(
                lector.GetString(0),
                lector.GetString(1),
                lector.GetString(2),
                lector.GetString(3),
                lector.IsDBNull(4) ? null : DateOnly.FromDateTime(lector.GetDateTime(4))));
        return new ColaboradorDetalle(dcUsuario, nombre, departamento, estado, tieneCuenta,
            perfiles, permisos, [], marca); 
    }

        // Asigna un perfil (en su versión actual) y recalcula los permisos, todo o nada.
    public async Task<ResultadoCambio> AsignarPerfilAsync(
        string usuario, int idPerfil, byte[] marca, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            -- 1. El colaborador: existe (ERR-01), está activo (ERR-02) y la marca coincide (ERR-05)
            DECLARE @idColab int, @estado varchar(12);
            SELECT @idColab = id_colaborador, @estado = estado
            FROM rbac.colaborador WITH (UPDLOCK, HOLDLOCK) WHERE dc_usuario = @usuario;
            IF @idColab IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @estado <> 'ACTIVO' BEGIN ROLLBACK; SELECT 'DESACTIVADO'; RETURN; END

            UPDATE rbac.colaborador SET estado = estado
            WHERE id_colaborador = @idColab AND fila_version = @marca;
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'CONFLICTO'; RETURN; END

            -- 2. El perfil: activo y que no lo tenga ya (ERR-06)
            DECLARE @version int = (SELECT version_actual FROM rbac.perfil WHERE id_perfil = @perfil AND activo = 1);
            IF @version IS NULL OR EXISTS (SELECT 1 FROM rbac.asignacion_perfil
                                           WHERE id_colaborador = @idColab AND id_perfil = @perfil AND fecha_fin IS NULL)
                BEGIN ROLLBACK; SELECT 'PERFIL'; RETURN; END

            -- 3. El evento y la asignación
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'PERFIL_ASIGNADO', @operador, @idColab, NULL,
                    CONCAT(N'{"idPerfil":', @perfil, N',"version":', @version, N'}'));
            DECLARE @evento bigint = SCOPE_IDENTITY();

            INSERT rbac.asignacion_perfil (id_colaborador, id_perfil, version, id_evento_origen)
            VALUES (@idColab, @perfil, @version, @evento);

            -- 4. Los permisos nuevos que da el perfil
            INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
            SELECT @usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
            FROM rbac.perfil_version_permiso pvp
            WHERE pvp.id_perfil = @perfil AND pvp.version = @version
              AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                              WHERE pe.dc_usuario = @usuario AND pe.dc_sistema = pvp.dc_sistema
                                AND pe.dc_perfil = pvp.dc_perfil);

            -- 5. Aviso para el legado
            INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@usuario);

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@usuario", usuario);
        cmd.Parameters.AddWithValue("@perfil", idPerfil);
        cmd.Parameters.AddWithValue("@marca", marca);
        cmd.Parameters.AddWithValue("@operador", operador);

        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "NOEXISTE" => ResultadoCambio.NoExiste,
            "DESACTIVADO" => ResultadoCambio.Desactivado,
            "CONFLICTO" => ResultadoCambio.Conflicto,
            "PERFIL" => ResultadoCambio.PerfilInvalido,
            _ => ResultadoCambio.Correcto
        };
    }

        // Quita un perfil (cierra la asignación) y recalcula los permisos, todo o nada.
    public async Task<ResultadoCambio> QuitarPerfilAsync(
        string usuario, int idPerfil, byte[] marca, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            -- 1. El colaborador: existe (ERR-01), está activo (ERR-02) y la marca coincide (ERR-05)
            DECLARE @idColab int, @estado varchar(12);
            SELECT @idColab = id_colaborador, @estado = estado
            FROM rbac.colaborador WITH (UPDLOCK, HOLDLOCK) WHERE dc_usuario = @usuario;
            IF @idColab IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @estado <> 'ACTIVO' BEGIN ROLLBACK; SELECT 'DESACTIVADO'; RETURN; END

            UPDATE rbac.colaborador SET estado = estado
            WHERE id_colaborador = @idColab AND fila_version = @marca;
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'CONFLICTO'; RETURN; END

            -- 2. Cerrar la asignación (nunca se borra). Si no lo tenía, no hay nada que hacer.
            UPDATE rbac.asignacion_perfil SET fecha_fin = SYSUTCDATETIME()
            WHERE id_colaborador = @idColab AND id_perfil = @perfil AND fecha_fin IS NULL;
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'OK'; RETURN; END

            -- 3. El evento
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'PERFIL_QUITADO', @operador, @idColab, NULL, CONCAT(N'{"idPerfil":', @perfil, N'}'));

            -- 4. Recalcular sus permisos con los perfiles que le quedan (MIGRADO y EXCEPCION no se tocan)
            DELETE rbac.permiso_efectivo WHERE dc_usuario = @usuario AND origen = 'PERFIL';

            INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
            SELECT DISTINCT @usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
            FROM rbac.asignacion_perfil a
            JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = a.id_perfil AND pvp.version = a.version
            WHERE a.id_colaborador = @idColab AND a.fecha_fin IS NULL
              AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                              WHERE pe.dc_usuario = @usuario AND pe.dc_sistema = pvp.dc_sistema
                                AND pe.dc_perfil = pvp.dc_perfil);

            -- 5. Aviso para el legado
            INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@usuario);

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@usuario", usuario);
        cmd.Parameters.AddWithValue("@perfil", idPerfil);
        cmd.Parameters.AddWithValue("@marca", marca);
        cmd.Parameters.AddWithValue("@operador", operador);

        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "NOEXISTE" => ResultadoCambio.NoExiste,
            "DESACTIVADO" => ResultadoCambio.Desactivado,
            "CONFLICTO" => ResultadoCambio.Conflicto,
            _ => ResultadoCambio.Correcto
        };
    }
    // Copia al destino los perfiles vigentes del origen que no tenga (en la versión del origen). Nunca las excepciones.
    // perfiles: los que eligió el operador (HU08, informe EVA 2 sección 7.4); null = todos los del origen.
    public async Task<ResultadoCambio> ClonarPerfilesAsync(
        string origen, string destino, IReadOnlyCollection<int>? perfiles, string motivo, string ticket, string operador,
        CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            -- 1. Los dos tienen que existir (ERR-01) y estar activos (ERR-02)
            DECLARE @idOrigen int, @estadoOrigen varchar(12), @idDestino int, @estadoDestino varchar(12);
            SELECT @idOrigen = id_colaborador, @estadoOrigen = estado FROM rbac.colaborador WHERE dc_usuario = @origen;
            SELECT @idDestino = id_colaborador, @estadoDestino = estado
            FROM rbac.colaborador WITH (UPDLOCK, HOLDLOCK) WHERE dc_usuario = @destino;
            IF @idOrigen IS NULL OR @idDestino IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @estadoOrigen <> 'ACTIVO' OR @estadoDestino <> 'ACTIVO' BEGIN ROLLBACK; SELECT 'DESACTIVADO'; RETURN; END

            -- 2. El evento, con el motivo y el ticket
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, ticket, justificacion, detalle)
            VALUES (NEWID(), 'PERFILES_CLONADOS', @operador, @idDestino, @ticket, @motivo,
                    CONCAT(N'{"origen":"', STRING_ESCAPE(@origen, 'json'), N'","perfiles":', ISNULL(@perfiles, N'"TODOS"'), N'}'));
            DECLARE @evento bigint = SCOPE_IDENTITY();

            -- 3. Los perfiles del origen que el destino no tiene, en la misma versión que el origen
            INSERT rbac.asignacion_perfil (id_colaborador, id_perfil, version, id_evento_origen)
            SELECT @idDestino, a.id_perfil, a.version, @evento
            FROM rbac.asignacion_perfil a
            WHERE a.id_colaborador = @idOrigen AND a.fecha_fin IS NULL
              AND (@perfiles IS NULL OR a.id_perfil IN (SELECT CAST(value AS int) FROM OPENJSON(@perfiles)))
              AND NOT EXISTS (SELECT 1 FROM rbac.asignacion_perfil d
                              WHERE d.id_colaborador = @idDestino AND d.id_perfil = a.id_perfil AND d.fecha_fin IS NULL);

            -- 4. Cambia la marca del destino (por si otro admin lo tenía abierto)
            UPDATE rbac.colaborador SET estado = estado WHERE id_colaborador = @idDestino;

            -- 5. Recalcular los permisos del destino
            DELETE rbac.permiso_efectivo WHERE dc_usuario = @destino AND origen = 'PERFIL';

            INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
            SELECT DISTINCT @destino, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
            FROM rbac.asignacion_perfil a
            JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = a.id_perfil AND pvp.version = a.version
            WHERE a.id_colaborador = @idDestino AND a.fecha_fin IS NULL
              AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                              WHERE pe.dc_usuario = @destino AND pe.dc_sistema = pvp.dc_sistema
                                AND pe.dc_perfil = pvp.dc_perfil);

            -- 6. Aviso para el legado
            INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@destino);

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@perfiles", perfiles is null ? (object)DBNull.Value : System.Text.Json.JsonSerializer.Serialize(perfiles));
        cmd.Parameters.AddWithValue("@origen", origen);
        cmd.Parameters.AddWithValue("@destino", destino);
        cmd.Parameters.AddWithValue("@motivo", motivo);
        cmd.Parameters.AddWithValue("@ticket", ticket);
        cmd.Parameters.AddWithValue("@operador", operador);

        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "NOEXISTE" => ResultadoCambio.NoExiste,
            "DESACTIVADO" => ResultadoCambio.Desactivado,
            _ => ResultadoCambio.Correcto
        };
    }
}
