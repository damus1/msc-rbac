using System.Security.Cryptography;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Excepciones;

/// <summary>Lo que se necesita para pedir una excepción.</summary>
public sealed record NuevaExcepcion(
    string Usuario, string Tipo, int IdSistema, int IdPerfilLegado, DateOnly Termina,
    string Motivo, string Ticket, int IdAdmin, string Operador, List<Adjunto> Adjuntos);

/// <summary>Cómo terminó una operación sobre excepciones.</summary>
public enum ResultadoExcepcion
{
    Correcta,
    NoExiste,          // ERR-01
    Desactivado,       // ERR-02
    PermisoInvalido,   // ERR-06
    FechaInvalida,     // ERR-11
    YaNoPendiente,     // ERR-05
    MismaPersona       // ERR-04
}

/// <summary>Un archivo de respaldo, tal como se muestra en la lista (sin su contenido).</summary>
public sealed record AdjuntoResumen(string Nombre, string Tipo, long Bytes);

/// <summary>Una excepción tal como la ve el Admin TI.</summary>
public sealed record ExcepcionVista(
    int Id, string Usuario, string NombreColaborador, string Tipo, string Sistema, string PerfilLegado,
    DateOnly Termina, string Motivo, string Ticket, string SolicitadaPor, string Estado, List<AdjuntoResumen> Adjuntos);

/// <summary>Excepciones temporales (concesión o retiro) y sus adjuntos de respaldo (T-19).</summary>
public sealed class RepositorioExcepciones(FabricaConexiones conexiones)
{
    // Guarda la excepción PENDIENTE, su evento y sus adjuntos, todo o nada.
    public async Task<ResultadoExcepcion> SolicitarAsync(NuevaExcepcion n, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            DECLARE @id int, @estado varchar(12);
            SELECT @id = id_colaborador, @estado = estado FROM rbac.colaborador WHERE dc_usuario = @usuario;
            IF @id IS NULL BEGIN SELECT 'NOEXISTE'; RETURN; END
            IF @estado <> 'ACTIVO' BEGIN SELECT 'DESACTIVADO'; RETURN; END
            IF NOT EXISTS (SELECT 1 FROM dbo.tb_perfil
                           WHERE dc_perfil = @perfil AND dc_sistema = @sistema AND dm_vigente = 'S')
                BEGIN SELECT 'PERFIL'; RETURN; END

            INSERT rbac.excepcion (id_colaborador, dc_sistema, dc_perfil, tipo, justificacion, ticket,
                                   fecha_inicio, fecha_termino, solicitada_por)
            VALUES (@id, @sistema, @perfil, @tipo, @motivo, @ticket, CAST(SYSUTCDATETIME() AS date), @termina, @admin);
            DECLARE @excepcion int = SCOPE_IDENTITY();

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, ticket, justificacion, detalle)
            VALUES (NEWID(), 'EXCEPCION_SOLICITADA', @operador, @id, @ticket, @motivo,
                    CONCAT(N'{"idExcepcion":', @excepcion, N',"tipo":"', @tipo, N'"}'));
            SELECT CAST(SCOPE_IDENTITY() AS varchar(20));
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var tx = (SqlTransaction)await cn.BeginTransactionAsync(ct);

        try
        {
            // 1. La excepción y su evento
            await using var cmd = new SqlCommand(sql, cn, tx);
            cmd.Parameters.AddWithValue("@usuario", n.Usuario);
            cmd.Parameters.AddWithValue("@sistema", n.IdSistema);
            cmd.Parameters.AddWithValue("@perfil", n.IdPerfilLegado);
            cmd.Parameters.AddWithValue("@tipo", n.Tipo);
            cmd.Parameters.AddWithValue("@motivo", n.Motivo);
            cmd.Parameters.AddWithValue("@ticket", n.Ticket);
            cmd.Parameters.AddWithValue("@termina", n.Termina);
            cmd.Parameters.AddWithValue("@admin", n.IdAdmin);
            cmd.Parameters.AddWithValue("@operador", n.Operador);
            var respuesta = (string?)await cmd.ExecuteScalarAsync(ct);

            if (!long.TryParse(respuesta, out var idEvento))
            {
                await tx.RollbackAsync(ct);
                return respuesta switch
                {
                    "NOEXISTE" => ResultadoExcepcion.NoExiste,
                    "DESACTIVADO" => ResultadoExcepcion.Desactivado,
                    _ => ResultadoExcepcion.PermisoInvalido
                };
            }

            // 2. Los adjuntos, colgados del evento (la bitácora no deja borrarlos ni cambiarlos)
            foreach (var a in n.Adjuntos)
            {
                await using var adj = new SqlCommand("""
                    INSERT rbac.adjunto_auditoria (id_evento, nombre_archivo, tipo_contenido, contenido, sha256)
                    VALUES (@evento, @nombre, @tipo, @contenido, @sha)
                    """, cn, tx);
                adj.Parameters.AddWithValue("@evento", idEvento);
                adj.Parameters.AddWithValue("@nombre", a.Nombre);
                adj.Parameters.AddWithValue("@tipo", a.TipoContenido);
                adj.Parameters.AddWithValue("@contenido", a.Contenido);
                adj.Parameters.AddWithValue("@sha", SHA256.HashData(a.Contenido));
                await adj.ExecuteNonQueryAsync(ct);
            }

            await tx.CommitAsync(ct);
            return ResultadoExcepcion.Correcta;
        }
        catch (SqlException ex) when (ex.Number == 547) // ck_exc_fechas: más de 180 días (RI-04)
        {
            await tx.RollbackAsync(ct);
            return ResultadoExcepcion.FechaInvalida;
        }
    }

        // Lista las excepciones por estado (PENDIENTE, APROBADA o TODAS). Las aprobadas ya vencidas salen como VENCIDA.
    public async Task<List<ExcepcionVista>> ListarAsync(string estado, string? usuario, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            DECLARE @hoy date = CAST(SYSUTCDATETIME() AS date);

            SELECT e.id_excepcion AS id, c.dc_usuario AS usuario, c.nombre AS nombre,
                   IIF(e.tipo = 'C', 'CONCESION', 'RETIRO') AS tipo, s.dg_sistema AS sistema, lp.dg_perfil AS perfil,
                   e.fecha_termino AS termina, e.justificacion AS motivo, e.ticket AS ticket,
                   cu.nombre_usuario AS solicitada_por,
                   IIF(e.estado = 'APROBADA' AND e.fecha_termino < @hoy, 'VENCIDA', e.estado) AS estado_visible
            INTO #lista
            FROM rbac.excepcion e
            JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
            JOIN dbo.tb_sistema s ON s.dc_sistema = e.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = e.dc_perfil
            JOIN rbac.cuenta cu ON cu.id_cuenta = e.solicitada_por
            WHERE (@usuario IS NULL OR c.dc_usuario = @usuario);

            SELECT * FROM #lista
            WHERE @estado = 'TODAS' OR estado_visible = @estado
            ORDER BY id DESC;   

            -- Los adjuntos cuelgan del evento EXCEPCION_SOLICITADA de cada excepción
            SELECT CAST(JSON_VALUE(ev.detalle, '$.idExcepcion') AS int), a.nombre_archivo, DATALENGTH(a.contenido)
            FROM rbac.evento_auditoria ev
            JOIN rbac.adjunto_auditoria a ON a.id_evento = ev.id_evento
            WHERE ev.tipo_evento = 'EXCEPCION_SOLICITADA'
              AND CAST(JSON_VALUE(ev.detalle, '$.idExcepcion') AS int) IN (SELECT id FROM #lista);
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@estado", estado);
        cmd.Parameters.AddWithValue("@usuario", (object?)usuario ?? DBNull.Value);
        await using var lector = await cmd.ExecuteReaderAsync(ct);

        // 1. Las excepciones
        var lista = new List<ExcepcionVista>();
        while (await lector.ReadAsync(ct))
        {
            lista.Add(new ExcepcionVista(
                lector.GetInt32(0), lector.GetString(1), lector.GetString(2), lector.GetString(3),
                lector.GetString(4), lector.GetString(5), DateOnly.FromDateTime(lector.GetDateTime(6)),
                lector.GetString(7), lector.GetString(8), lector.GetString(9), lector.GetString(10), []));
        }

        // 2. Sus adjuntos (nombre, extensión y tamaño, nunca el contenido)
        await lector.NextResultAsync(ct);
        var porId = lista.ToDictionary(x => x.Id);
        while (await lector.ReadAsync(ct))
        {
            if (porId.TryGetValue(lector.GetInt32(0), out var excepcion))
            {
                var nombre = lector.GetString(1);
                excepcion.Adjuntos.Add(new AdjuntoResumen(
                    nombre, Path.GetExtension(nombre).TrimStart('.').ToLowerInvariant(), lector.GetInt64(2)));
            }
        }
        return lista;
    }

        // Aprueba o rechaza una excepción PENDIENTE. Nunca la resuelve quien la pidió (RI-03): ese intento queda en la bitácora.
    public async Task<ResultadoExcepcion> ResolverAsync(
        int idExcepcion, bool aprobar, string? motivo, int idAdmin, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            DECLARE @estado varchar(12), @solicitadaPor int, @idColab int, @usuario varchar(50);
            SELECT @estado = e.estado, @solicitadaPor = e.solicitada_por, @idColab = e.id_colaborador, @usuario = c.dc_usuario
            FROM rbac.excepcion e WITH (UPDLOCK, HOLDLOCK)
            JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
            WHERE e.id_excepcion = @id;

            -- 1. Tiene que seguir pendiente (ERR-05)
            IF @estado IS NULL OR @estado <> 'PENDIENTE' BEGIN ROLLBACK; SELECT 'CAMBIO'; RETURN; END

            -- 2. Separación de funciones (ERR-04): el intento se registra y no se cambia nada más
            IF @solicitadaPor = @admin
            BEGIN
                INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
                VALUES (NEWID(), 'INTENTO_AUTOAPROBACION', @operador, @idColab,
                        N'Intentó resolver una excepción que él mismo pidió', CONCAT(N'{"idExcepcion":', @id, N'}'));
                COMMIT;
                SELECT 'MISMA';
                RETURN;
            END

            -- 3. Resolver y registrar
            UPDATE rbac.excepcion
            SET estado = IIF(@aprobar = 1, 'APROBADA', 'RECHAZADA'), resuelta_por = @admin, resuelta_en = SYSUTCDATETIME()
            WHERE id_excepcion = @id;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), IIF(@aprobar = 1, 'EXCEPCION_APROBADA', 'EXCEPCION_RECHAZADA'), @operador, @idColab,
                    @motivo, CONCAT(N'{"idExcepcion":', @id, N'}'));

            -- 4. Si se aprobó: recalcular sus permisos y avisar al legado
            IF @aprobar = 1
            BEGIN
                EXEC rbac.recalcular_permisos @usuario = @usuario;
                INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@usuario);
            END

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idExcepcion);
        cmd.Parameters.AddWithValue("@aprobar", aprobar);
        cmd.Parameters.AddWithValue("@motivo", (object?)motivo ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@admin", idAdmin);
        cmd.Parameters.AddWithValue("@operador", operador);

        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "CAMBIO" => ResultadoExcepcion.YaNoPendiente,
            "MISMA" => ResultadoExcepcion.MismaPersona,
            _ => ResultadoExcepcion.Correcta
        };
    }

    
}