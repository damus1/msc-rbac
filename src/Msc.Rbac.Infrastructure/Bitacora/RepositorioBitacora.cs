using System.Text.Json;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Bitacora;

/// <summary>Filtros de la consulta. Todos opcionales; las fechas son días completos en UTC.</summary>
public sealed record FiltroBitacora(
    string? Usuario, string? Tipo, DateOnly? Desde, DateOnly? Hasta, string? Ticket, int Pagina, int Tamano);

/// <summary>Un archivo de respaldo colgado de un evento (sin su contenido).</summary>
public sealed record AdjuntoEvento(int Id, string Nombre, string Tipo, long Bytes);

/// <summary>Un evento de la bitácora tal como lo ve el Admin TI.</summary>
public sealed record EventoBitacora(
    long Id, Guid IdOperacion, DateTime FechaUtc, string Tipo, string? Operador,
    string? Usuario, string? NombreColaborador, string? Ticket, string? Justificacion,
    JsonElement Detalle, long? AnulaA, List<AdjuntoEvento> Adjuntos);

/// <summary>Una página de resultados, con el total para paginar.</summary>
public sealed record PaginaBitacora(int Total, int Pagina, int Tamano, List<EventoBitacora> Eventos);

/// <summary>El contenido de un adjunto, para descargarlo.</summary>
public sealed record ArchivoAdjunto(string Nombre, string Tipo, byte[] Contenido);

/// <summary>Consulta de la bitácora inmutable rbac.evento_auditoria (T-24). Solo lee: la tabla es ledger.</summary>
public sealed class RepositorioBitacora(FabricaConexiones conexiones)
{
    public async Task<PaginaBitacora> ConsultarAsync(FiltroBitacora f, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;

            -- 1. Los eventos que cumplen los filtros (solo los id)
            SELECT e.id_evento
            INTO #ids
            FROM rbac.evento_auditoria e
            LEFT JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
            WHERE (@usuario IS NULL OR c.dc_usuario = @usuario)
              AND (@tipo    IS NULL OR e.tipo_evento = @tipo)
              AND (@ticket  IS NULL OR e.ticket = @ticket)
              AND (@desde   IS NULL OR e.fecha_utc >= @desde)
              AND (@hasta   IS NULL OR e.fecha_utc < DATEADD(DAY, 1, CAST(@hasta AS datetime2)))
            OPTION (RECOMPILE);

            SELECT COUNT(*) FROM #ids;

            -- 2. La página pedida, del más nuevo al más antiguo
            SELECT id_evento INTO #pagina
            FROM #ids
            ORDER BY id_evento DESC
            OFFSET (@pagina - 1) * @tamano ROWS FETCH NEXT @tamano ROWS ONLY;

            SELECT e.id_evento, e.id_operacion, e.fecha_utc, e.tipo_evento, e.id_operador,
                   c.dc_usuario, c.nombre, e.ticket, e.justificacion, e.detalle, e.id_evento_anulado
            FROM rbac.evento_auditoria e
            JOIN #pagina p ON p.id_evento = e.id_evento
            LEFT JOIN rbac.colaborador c ON c.id_colaborador = e.id_colaborador
            ORDER BY e.id_evento DESC;

            -- 3. Los adjuntos de esos eventos (nunca el contenido)
            SELECT a.id_evento, a.id_adjunto, a.nombre_archivo, a.tipo_contenido, DATALENGTH(a.contenido)
            FROM rbac.adjunto_auditoria a
            JOIN #pagina p ON p.id_evento = a.id_evento
            ORDER BY a.id_adjunto;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@usuario", (object?)f.Usuario ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@tipo", (object?)f.Tipo ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@ticket", (object?)f.Ticket ?? DBNull.Value);
        cmd.Parameters.Add("@desde", System.Data.SqlDbType.Date).Value =
            f.Desde is { } d ? d.ToDateTime(TimeOnly.MinValue) : DBNull.Value;
        cmd.Parameters.Add("@hasta", System.Data.SqlDbType.Date).Value =
            f.Hasta is { } h ? h.ToDateTime(TimeOnly.MinValue) : DBNull.Value;
        cmd.Parameters.AddWithValue("@pagina", f.Pagina);
        cmd.Parameters.AddWithValue("@tamano", f.Tamano);
        await using var lector = await cmd.ExecuteReaderAsync(ct);

        // 1. Total
        await lector.ReadAsync(ct);
        var total = lector.GetInt32(0);

        // 2. Eventos de la página
        await lector.NextResultAsync(ct);
        var eventos = new List<EventoBitacora>();
        while (await lector.ReadAsync(ct))
        {
            using var detalle = JsonDocument.Parse(lector.GetString(9));
            eventos.Add(new EventoBitacora(
                lector.GetInt64(0),
                lector.GetGuid(1),
                DateTime.SpecifyKind(lector.GetDateTime(2), DateTimeKind.Utc),
                lector.GetString(3),
                lector.IsDBNull(4) ? null : lector.GetString(4),
                lector.IsDBNull(5) ? null : lector.GetString(5),
                lector.IsDBNull(6) ? null : lector.GetString(6),
                lector.IsDBNull(7) ? null : lector.GetString(7),
                lector.IsDBNull(8) ? null : lector.GetString(8),
                detalle.RootElement.Clone(),
                lector.IsDBNull(10) ? null : lector.GetInt64(10),
                []));
        }

        // 3. Adjuntos
        await lector.NextResultAsync(ct);
        var porId = eventos.ToDictionary(e => e.Id);
        while (await lector.ReadAsync(ct))
        {
            if (porId.TryGetValue(lector.GetInt64(0), out var evento))
                evento.Adjuntos.Add(new AdjuntoEvento(
                    lector.GetInt32(1), lector.GetString(2), lector.GetString(3), lector.GetInt64(4)));
        }

        return new PaginaBitacora(total, f.Pagina, f.Tamano, eventos);
    }

    public async Task<ArchivoAdjunto?> AdjuntoAsync(int id, CancellationToken ct)
    {
        const string sql = """
            SELECT nombre_archivo, tipo_contenido, contenido
            FROM rbac.adjunto_auditoria
            WHERE id_adjunto = @id;
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", id);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct))
            return null;
        return new ArchivoAdjunto(lector.GetString(0), lector.GetString(1), (byte[])lector[2]);
    }
}
