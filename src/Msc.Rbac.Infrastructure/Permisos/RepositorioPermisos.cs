using System.Data;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Permisos;

/// <summary>Lecturas de la consulta de permisos y la cola rbac.cambio_pendiente en SQL Server (consultas parametrizadas, SEC-01).</summary>
public sealed class RepositorioPermisos(FabricaConexiones conexiones) : IRepositorioPermisos
{
    public async Task<IReadOnlyList<PermisoAplicacion>> LeerAsync(string usuario, CancellationToken ct)
    {
        // Lectura por la clave primaria de la proyección (dc_usuario, dc_sistema, dc_perfil): una búsqueda por índice.
        // Solo colaboradores ACTIVO: uno desactivado o inexistente responde vacío (CP-06), sin revelar si existe.
        const string sql = """
            SELECT pe.dc_sistema, s.dg_sistema, pe.dc_perfil, lp.dg_perfil, pe.origen
            FROM rbac.permiso_efectivo pe
            JOIN rbac.colaborador c ON c.dc_usuario = pe.dc_usuario AND c.estado = 'ACTIVO'
            JOIN dbo.tb_sistema s ON s.dc_sistema = pe.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = pe.dc_perfil
            WHERE pe.dc_usuario = @usuario
            ORDER BY s.dg_sistema, lp.dg_perfil;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        // varchar(50) igual que la columna: con nvarchar SQL Server convertiría la columna y no usaría el índice.
        cmd.Parameters.Add("@usuario", SqlDbType.VarChar, 50).Value = usuario;

        var permisos = new List<PermisoAplicacion>();
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        while (await lector.ReadAsync(ct))
        {
            permisos.Add(new PermisoAplicacion(
                lector.GetInt32(0),
                lector.IsDBNull(1) ? "" : lector.GetString(1),
                lector.GetInt32(2),
                lector.IsDBNull(3) ? "" : lector.GetString(3),
                lector.GetString(4)));
        }
        return permisos;
    }

    public async Task<byte[]?> HashClaveAplicacionAsync(int dcSistema, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(
            "SELECT clave_hash FROM rbac.aplicacion WHERE dc_sistema = @sistema AND activa = 1", cn);
        cmd.Parameters.Add("@sistema", SqlDbType.Int).Value = dcSistema;
        return await cmd.ExecuteScalarAsync(ct) as byte[];
    }

    public async Task<IReadOnlyList<CambioPendiente>> PendientesAsync(int maximo, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand("""
            SELECT TOP (@maximo) id_cambio, dc_usuario
            FROM rbac.cambio_pendiente
            WHERE procesado_en IS NULL
            ORDER BY id_cambio;
            """, cn);
        cmd.Parameters.Add("@maximo", SqlDbType.Int).Value = maximo;

        var pendientes = new List<CambioPendiente>();
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        while (await lector.ReadAsync(ct))
            pendientes.Add(new CambioPendiente(lector.GetInt64(0), lector.GetString(1)));
        return pendientes;
    }

    public Task MarcarProcesadosAsync(IReadOnlyCollection<long> ids, CancellationToken ct) =>
        ActualizarAsync("procesado_en = SYSUTCDATETIME()", ids, ct);

    public Task SumarIntentoAsync(IReadOnlyCollection<long> ids, CancellationToken ct) =>
        ActualizarAsync("intentos = intentos + 1", ids, ct);

    /// <summary>UPDATE sobre una lista de ids, con un parámetro por id (nunca se concatena un valor al SQL).</summary>
    private async Task ActualizarAsync(string asignacion, IReadOnlyCollection<long> ids, CancellationToken ct)
    {
        if (ids.Count == 0)
            return;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand { Connection = cn };
        var nombres = new List<string>(ids.Count);
        foreach (var id in ids)
        {
            var nombre = $"@id{nombres.Count}";
            cmd.Parameters.Add(nombre, SqlDbType.BigInt).Value = id;
            nombres.Add(nombre);
        }
        cmd.CommandText =
            $"UPDATE rbac.cambio_pendiente SET {asignacion} WHERE procesado_en IS NULL AND id_cambio IN ({string.Join(", ", nombres)});";
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
