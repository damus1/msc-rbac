using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Recertificacion;

/// <summary>Una campaña de recertificación, con su avance.</summary>
public sealed record CampanaResumen(
    int Id, int IdDepartamento, string Departamento, string Estado,
    DateTime AbiertaEn, string? AbiertaPor, DateTime? CerradaEn, string? CerradaPor,
    int Total, int Confirmados, int Revocados);

/// <summary>Un acceso que se revisa en la campaña, con su decisión si ya la tiene.</summary>
public sealed record ItemRecertificacion(
    int Id, string Usuario, string Nombre, string Origen, string Descripcion,
    string? Decision, string? Motivo, string? DecididaPor, DateTime? DecididaEn);

public sealed record CampanaDetalle(CampanaResumen Campana, List<ItemRecertificacion> Items);

/// <summary>Cómo terminó una operación de recertificación.</summary>
public enum ResultadoRecertificacion
{
    Correcto,
    NoExiste,              // ERR-06 (404)
    DepartamentoNoVigente, // ERR-06
    YaHayAbierta,          // ERR-06
    SinAccesos,            // ERR-06
    Cerrada,               // ERR-05: la campaña ya se cerró
    YaDecidido,            // ERR-05: otro administrador ya revisó ese acceso
    QuedanPendientes,      // ERR-03: no se cierra con accesos sin revisar
}

/// <summary>
/// Recertificación periódica de accesos (HU11, RF-10). Al abrir una campaña se fotografían los accesos vigentes
/// de las personas activas del departamento: perfiles asignados, concesiones aprobadas y permisos migrados del
/// legado. Cada uno se confirma o se revoca (la revocación rige al instante); la campaña se cierra solo cuando
/// todo está revisado y queda como evidencia de solo lectura. Cada paso deja su evento en la bitácora.
/// </summary>
public sealed class RepositorioRecertificacion(FabricaConexiones conexiones)
{
    private const string SelectCampana = """
        SELECT c.id_campana, c.id_departamento, d.nombre, c.estado, c.abierta_en, c.abierta_por, c.cerrada_en, c.cerrada_por,
               (SELECT COUNT(*) FROM rbac.item_recertificacion i WHERE i.id_campana = c.id_campana),
               (SELECT COUNT(*) FROM rbac.item_recertificacion i WHERE i.id_campana = c.id_campana AND i.decision = 'CONFIRMA'),
               (SELECT COUNT(*) FROM rbac.item_recertificacion i WHERE i.id_campana = c.id_campana AND i.decision = 'REVOCA')
        FROM rbac.campana_recertificacion c
        JOIN rbac.departamento d ON d.id_departamento = c.id_departamento
        """;

    public async Task<List<CampanaResumen>> ListarAsync(CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(SelectCampana + " ORDER BY c.estado, c.id_campana DESC", cn);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        var lista = new List<CampanaResumen>();
        while (await lector.ReadAsync(ct))
            lista.Add(LeerCampana(lector));
        return lista;
    }

    public async Task<CampanaDetalle?> DetalleAsync(int idCampana, CancellationToken ct)
    {
        var sql = SelectCampana + """
             WHERE c.id_campana = @id;

            SELECT i.id_item, co.dc_usuario, co.nombre, i.origen, i.descripcion,
                   i.decision, i.motivo, i.decidida_por, i.decidida_en
            FROM rbac.item_recertificacion i
            JOIN rbac.colaborador co ON co.id_colaborador = i.id_colaborador
            WHERE i.id_campana = @id
            ORDER BY co.nombre, i.origen, i.descripcion;
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idCampana);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct))
            return null;
        var campana = LeerCampana(lector);

        await lector.NextResultAsync(ct);
        var items = new List<ItemRecertificacion>();
        while (await lector.ReadAsync(ct))
        {
            items.Add(new ItemRecertificacion(
                lector.GetInt32(0), lector.GetString(1), lector.GetString(2), lector.GetString(3), lector.GetString(4),
                lector.IsDBNull(5) ? null : lector.GetString(5),
                lector.IsDBNull(6) ? null : lector.GetString(6),
                lector.IsDBNull(7) ? null : lector.GetString(7),
                lector.IsDBNull(8) ? null : DateTime.SpecifyKind(lector.GetDateTime(8), DateTimeKind.Utc)));
        }
        return new CampanaDetalle(campana, items);
    }

    /// <summary>Abre una campaña para un departamento y fotografía sus accesos vigentes.</summary>
    public async Task<(ResultadoRecertificacion Resultado, int Id)> AbrirAsync(
        int idDepartamento, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            DECLARE @departamento nvarchar(100) =
                (SELECT nombre FROM rbac.departamento WHERE id_departamento = @dep AND activo = 1);
            IF @departamento IS NULL BEGIN ROLLBACK; SELECT 'DEPARTAMENTO', 0; RETURN; END
            IF EXISTS (SELECT 1 FROM rbac.campana_recertificacion WITH (UPDLOCK, HOLDLOCK)
                       WHERE id_departamento = @dep AND estado = 'ABIERTA')
            BEGIN ROLLBACK; SELECT 'ABIERTA', 0; RETURN; END

            INSERT rbac.campana_recertificacion (id_departamento, abierta_por) VALUES (@dep, @operador);
            DECLARE @id int = SCOPE_IDENTITY();
            DECLARE @hoy date = CAST(SYSUTCDATETIME() AS date);

            -- Las personas activas del departamento (según el directorio)
            DECLARE @personas TABLE (id_colaborador int PRIMARY KEY, dc_usuario varchar(50));
            INSERT @personas
            SELECT id_colaborador, dc_usuario FROM rbac.colaborador
            WHERE estado = 'ACTIVO' AND departamento_ad = @departamento;

            -- 1. Perfiles asignados
            INSERT rbac.item_recertificacion (id_campana, id_colaborador, origen, id_perfil, version, descripcion)
            SELECT @id, a.id_colaborador, 'PERFIL', a.id_perfil, a.version, CONCAT(N'Perfil ', p.nombre, N' v', a.version)
            FROM rbac.asignacion_perfil a
            JOIN @personas x ON x.id_colaborador = a.id_colaborador
            JOIN rbac.perfil p ON p.id_perfil = a.id_perfil
            WHERE a.fecha_fin IS NULL;

            -- 2. Concesiones aprobadas y vigentes
            INSERT rbac.item_recertificacion (id_campana, id_colaborador, origen, id_excepcion, dc_sistema, dc_perfil, descripcion)
            SELECT @id, e.id_colaborador, 'EXCEPCION', e.id_excepcion, e.dc_sistema, e.dc_perfil,
                   CONCAT(N'Excepción ', s.dg_sistema, N' / ', lp.dg_perfil, N' hasta ', CONVERT(char(10), e.fecha_termino, 105))
            FROM rbac.excepcion e
            JOIN @personas x ON x.id_colaborador = e.id_colaborador
            JOIN dbo.tb_sistema s ON s.dc_sistema = e.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = e.dc_perfil
            WHERE e.tipo = 'C' AND e.estado = 'APROBADA' AND @hoy BETWEEN e.fecha_inicio AND e.fecha_termino;

            -- 3. Permisos migrados del sistema anterior (el informe los revisa en la primera campaña)
            INSERT rbac.item_recertificacion (id_campana, id_colaborador, origen, dc_sistema, dc_perfil, descripcion)
            SELECT @id, x.id_colaborador, 'MIGRADO', pe.dc_sistema, pe.dc_perfil,
                   CONCAT(N'Migrado ', s.dg_sistema, N' / ', lp.dg_perfil)
            FROM rbac.permiso_efectivo pe
            JOIN @personas x ON x.dc_usuario = pe.dc_usuario
            JOIN dbo.tb_sistema s ON s.dc_sistema = pe.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = pe.dc_perfil
            WHERE pe.origen = 'MIGRADO';

            DECLARE @items int = (SELECT COUNT(*) FROM rbac.item_recertificacion WHERE id_campana = @id);
            IF @items = 0 BEGIN ROLLBACK; SELECT 'SINACCESOS', 0; RETURN; END

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'RECERTIFICACION_ABIERTA', @operador, NULL, NULL,
                    CONCAT(N'{"idCampana":', @id, N',"idDepartamento":', @dep, N',"accesos":', @items, N'}'));
            COMMIT;
            SELECT 'OK', @id;
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@dep", idDepartamento);
        cmd.Parameters.AddWithValue("@operador", operador);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        await lector.ReadAsync(ct);
        return lector.GetString(0) switch
        {
            "DEPARTAMENTO" => (ResultadoRecertificacion.DepartamentoNoVigente, 0),
            "ABIERTA" => (ResultadoRecertificacion.YaHayAbierta, 0),
            "SINACCESOS" => (ResultadoRecertificacion.SinAccesos, 0),
            _ => (ResultadoRecertificacion.Correcto, lector.GetInt32(1)),
        };
    }

    /// <summary>
    /// Confirma o revoca un acceso. Revocar rige al instante: cierra la asignación del perfil, revoca la concesión
    /// o quita el permiso migrado, recalcula los permisos efectivos y avisa al legado y a Redis (cambio pendiente).
    /// </summary>
    public async Task<ResultadoRecertificacion> DecidirAsync(
        int idCampana, int idItem, bool revoca, string? motivo, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            DECLARE @estado varchar(8) =
                (SELECT estado FROM rbac.campana_recertificacion WITH (UPDLOCK, HOLDLOCK) WHERE id_campana = @campana);
            IF @estado IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @estado <> 'ABIERTA' BEGIN ROLLBACK; SELECT 'CERRADA'; RETURN; END

            DECLARE @colaborador int, @origen varchar(10), @perfil int, @excepcion int, @sistema int, @perfilLegado int,
                    @descripcion nvarchar(300), @decision varchar(10), @usuario varchar(50);
            SELECT @colaborador = i.id_colaborador, @origen = i.origen, @perfil = i.id_perfil, @excepcion = i.id_excepcion,
                   @sistema = i.dc_sistema, @perfilLegado = i.dc_perfil, @descripcion = i.descripcion,
                   @decision = i.decision, @usuario = c.dc_usuario
            FROM rbac.item_recertificacion i WITH (UPDLOCK, HOLDLOCK)
            JOIN rbac.colaborador c ON c.id_colaborador = i.id_colaborador
            WHERE i.id_item = @item AND i.id_campana = @campana;
            IF @colaborador IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @decision IS NOT NULL BEGIN ROLLBACK; SELECT 'DECIDIDO'; RETURN; END

            UPDATE rbac.item_recertificacion
            SET decision = IIF(@revoca = 1, 'REVOCA', 'CONFIRMA'), motivo = @motivo,
                decidida_por = @operador, decidida_en = SYSUTCDATETIME()
            WHERE id_item = @item;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), IIF(@revoca = 1, 'ACCESO_REVOCADO', 'ACCESO_CONFIRMADO'), @operador, @colaborador, @motivo,
                    CONCAT(N'{"idCampana":', @campana, N',"idItem":', @item, N',"origen":"', @origen,
                           N'","acceso":"', STRING_ESCAPE(@descripcion, 'json'), N'"}'));

            IF @revoca = 1
            BEGIN
                IF @origen = 'PERFIL'
                    UPDATE rbac.asignacion_perfil SET fecha_fin = SYSUTCDATETIME()
                    WHERE id_colaborador = @colaborador AND id_perfil = @perfil AND fecha_fin IS NULL;
                IF @origen = 'EXCEPCION'
                    UPDATE rbac.excepcion SET estado = 'REVOCADA' WHERE id_excepcion = @excepcion AND estado = 'APROBADA';
                IF @origen = 'MIGRADO'
                    DELETE rbac.permiso_efectivo
                    WHERE dc_usuario = @usuario AND dc_sistema = @sistema AND dc_perfil = @perfilLegado AND origen = 'MIGRADO';

                EXEC rbac.recalcular_permisos @usuario;
                UPDATE rbac.colaborador SET estado = estado WHERE id_colaborador = @colaborador; -- cambia su marca (T-17)
                INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@usuario);                     -- legado y Redis
            END

            COMMIT;
            SELECT 'OK';
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@campana", idCampana);
        cmd.Parameters.AddWithValue("@item", idItem);
        cmd.Parameters.AddWithValue("@revoca", revoca);
        cmd.Parameters.AddWithValue("@motivo", (object?)motivo ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@operador", operador);
        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "NOEXISTE" => ResultadoRecertificacion.NoExiste,
            "CERRADA" => ResultadoRecertificacion.Cerrada,
            "DECIDIDO" => ResultadoRecertificacion.YaDecidido,
            _ => ResultadoRecertificacion.Correcto,
        };
    }

    /// <summary>Cierra la campaña cuando todos sus accesos están revisados. Cerrada, es de solo lectura.</summary>
    public async Task<ResultadoRecertificacion> CerrarAsync(int idCampana, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            DECLARE @estado varchar(8) =
                (SELECT estado FROM rbac.campana_recertificacion WITH (UPDLOCK, HOLDLOCK) WHERE id_campana = @campana);
            IF @estado IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @estado <> 'ABIERTA' BEGIN ROLLBACK; SELECT 'CERRADA'; RETURN; END
            IF EXISTS (SELECT 1 FROM rbac.item_recertificacion WHERE id_campana = @campana AND decision IS NULL)
            BEGIN ROLLBACK; SELECT 'PENDIENTES'; RETURN; END

            UPDATE rbac.campana_recertificacion
            SET estado = 'CERRADA', cerrada_en = SYSUTCDATETIME(), cerrada_por = @operador
            WHERE id_campana = @campana;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            SELECT NEWID(), 'RECERTIFICACION_CERRADA', @operador, NULL, NULL,
                   CONCAT(N'{"idCampana":', @campana,
                          N',"confirmados":', SUM(IIF(decision = 'CONFIRMA', 1, 0)),
                          N',"revocados":', SUM(IIF(decision = 'REVOCA', 1, 0)), N'}')
            FROM rbac.item_recertificacion WHERE id_campana = @campana;
            COMMIT;
            SELECT 'OK';
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@campana", idCampana);
        cmd.Parameters.AddWithValue("@operador", operador);
        return (string?)await cmd.ExecuteScalarAsync(ct) switch
        {
            "NOEXISTE" => ResultadoRecertificacion.NoExiste,
            "CERRADA" => ResultadoRecertificacion.Cerrada,
            "PENDIENTES" => ResultadoRecertificacion.QuedanPendientes,
            _ => ResultadoRecertificacion.Correcto,
        };
    }

    private static CampanaResumen LeerCampana(SqlDataReader l) => new(
        l.GetInt32(0), l.GetInt32(1), l.GetString(2), l.GetString(3),
        DateTime.SpecifyKind(l.GetDateTime(4), DateTimeKind.Utc),
        l.IsDBNull(5) ? null : l.GetString(5),
        l.IsDBNull(6) ? null : DateTime.SpecifyKind(l.GetDateTime(6), DateTimeKind.Utc),
        l.IsDBNull(7) ? null : l.GetString(7),
        l.GetInt32(8), l.GetInt32(9), l.GetInt32(10));
}
