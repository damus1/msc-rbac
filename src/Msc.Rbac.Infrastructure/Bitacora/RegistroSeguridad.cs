using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Logging;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Bitacora;

/// <summary>
/// Eventos de seguridad en la bitácora (informe EVA 2, sección 9.2): cada intento denegado queda registrado como
/// ACCESO_DENEGADO, para que se puedan detectar intentos repetidos. Si la base no responde, el intento se anota en
/// el registro de la API y la respuesta 403 sale igual: registrar no puede impedir que se niegue el acceso.
/// </summary>
public sealed class RegistroSeguridad(FabricaConexiones conexiones, ILogger<RegistroSeguridad> log)
{
    public async Task AccesoDenegadoAsync(string usuario, string metodo, string ruta, string? motivo, CancellationToken ct)
    {
        const string sql = """
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            SELECT NEWID(), 'ACCESO_DENEGADO', @usuario,
                   (SELECT c.id_colaborador FROM rbac.cuenta c WHERE c.nombre_usuario = @usuario), @motivo,
                   CONCAT(N'{"metodo":"', STRING_ESCAPE(@metodo, 'json'), N'","ruta":"', STRING_ESCAPE(@ruta, 'json'), N'"}');
            """;
        try
        {
            await using var cn = conexiones.Crear();
            await cn.OpenAsync(ct);
            await using var cmd = new SqlCommand(sql, cn);
            cmd.Parameters.AddWithValue("@usuario", usuario);
            cmd.Parameters.AddWithValue("@metodo", metodo);
            cmd.Parameters.AddWithValue("@ruta", ruta.Length > 200 ? ruta[..200] : ruta);
            cmd.Parameters.AddWithValue("@motivo", (object?)motivo ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Acceso denegado a {Usuario} en {Metodo} {Ruta}; no se pudo anotar en la bitácora.", usuario, metodo, ruta);
        }
    }
}
