using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Perfiles;

/// <summary>Un perfil tal como lo ve el Admin TI.</summary>
public sealed record PerfilResumen(int Id, string Nombre, string Departamento, int Version, bool Activo);

/// <summary>Lee los perfiles corporativos de rbac.perfil.</summary>
public sealed class RepositorioPerfiles(FabricaConexiones conexiones)
{
    public async Task<List<PerfilResumen>> ListarAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT p.id_perfil, p.nombre, d.nombre, p.version_actual, p.activo
            FROM rbac.perfil p
            JOIN rbac.departamento d ON d.id_departamento = p.id_departamento
            ORDER BY d.nombre, p.nombre
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        await using var lector = await cmd.ExecuteReaderAsync(ct);

        var lista = new List<PerfilResumen>();
        while (await lector.ReadAsync(ct))
        {
            lista.Add(new PerfilResumen(
                lector.GetInt32(0),
                lector.GetString(1),
                lector.GetString(2),
                lector.GetInt32(3),
                lector.GetBoolean(4)));
        }
        return lista;
    }
}