using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Departamentos;

/// <summary>Un departamento del catálogo propio (HU06), con cuántos perfiles vigentes lo usan.</summary>
public sealed record Departamento(int Id, string Nombre, bool Activo, int PerfilesVigentes);

/// <summary>Cómo terminó un cambio en el catálogo de departamentos.</summary>
public enum ResultadoDepartamento
{
    Correcto,
    NoExiste,         // ERR-06 (404)
    NombreRepetido,   // ERR-06: el nombre es único (uq_departamento_nombre)
    TienePerfiles,    // ERR-06: no se desactiva si tiene perfiles vigentes (informe EVA 2, sección 6)
}

/// <summary>
/// Catálogo de departamentos (HU06, RF-07): organiza los perfiles sin depender de Microsoft Graph.
/// Nunca se borra un departamento: se desactiva (RI-08). Cada cambio deja su evento en la bitácora.
/// </summary>
public sealed class RepositorioDepartamentos(FabricaConexiones conexiones)
{
    public const int LargoMaximoNombre = 100;

    public async Task<List<Departamento>> ListarAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT d.id_departamento, d.nombre, d.activo,
                   (SELECT COUNT(*) FROM rbac.perfil p WHERE p.id_departamento = d.id_departamento AND p.activo = 1)
            FROM rbac.departamento d
            ORDER BY d.activo DESC, d.nombre
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        var lista = new List<Departamento>();
        while (await lector.ReadAsync(ct))
            lista.Add(new Departamento(lector.GetInt32(0), lector.GetString(1), lector.GetBoolean(2), lector.GetInt32(3)));
        return lista;
    }

    public async Task<(ResultadoDepartamento Resultado, int Id)> CrearAsync(string nombre, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;
            IF EXISTS (SELECT 1 FROM rbac.departamento WITH (UPDLOCK, HOLDLOCK) WHERE nombre = @nombre)
            BEGIN ROLLBACK; SELECT 'REPETIDO', 0; RETURN; END

            INSERT rbac.departamento (nombre) VALUES (@nombre);
            DECLARE @id int = SCOPE_IDENTITY();

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'DEPARTAMENTO_CREADO', @operador, NULL, NULL,
                    CONCAT(N'{"idDepartamento":', @id, N',"nombre":"', STRING_ESCAPE(@nombre, 'json'), N'"}'));
            COMMIT;
            SELECT 'OK', @id;
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@nombre", nombre);
        cmd.Parameters.AddWithValue("@operador", operador);
        await using var lector = await cmd.ExecuteReaderAsync(ct);
        await lector.ReadAsync(ct);
        return lector.GetString(0) == "OK"
            ? (ResultadoDepartamento.Correcto, lector.GetInt32(1))
            : (ResultadoDepartamento.NombreRepetido, 0);
    }

    public async Task<ResultadoDepartamento> RenombrarAsync(int id, string nombre, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;
            DECLARE @anterior nvarchar(100) =
                (SELECT nombre FROM rbac.departamento WITH (UPDLOCK, HOLDLOCK) WHERE id_departamento = @id);
            IF @anterior IS NULL BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF EXISTS (SELECT 1 FROM rbac.departamento WITH (UPDLOCK, HOLDLOCK)
                       WHERE nombre = @nombre AND id_departamento <> @id)
            BEGIN ROLLBACK; SELECT 'REPETIDO'; RETURN; END

            UPDATE rbac.departamento SET nombre = @nombre WHERE id_departamento = @id;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'DEPARTAMENTO_RENOMBRADO', @operador, NULL, NULL,
                    CONCAT(N'{"idDepartamento":', @id, N',"anterior":"', STRING_ESCAPE(@anterior, 'json'),
                           N'","nombre":"', STRING_ESCAPE(@nombre, 'json'), N'"}'));
            COMMIT;
            SELECT 'OK';
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@nombre", nombre);
        cmd.Parameters.AddWithValue("@operador", operador);
        return Resultado((string?)await cmd.ExecuteScalarAsync(ct));
    }

    /// <summary>Activa o desactiva. No se desactiva un departamento con perfiles vigentes.</summary>
    public async Task<ResultadoDepartamento> CambiarEstadoAsync(
        int id, bool activo, string? motivo, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;
            IF NOT EXISTS (SELECT 1 FROM rbac.departamento WITH (UPDLOCK, HOLDLOCK) WHERE id_departamento = @id)
            BEGIN ROLLBACK; SELECT 'NOEXISTE'; RETURN; END
            IF @activo = 0 AND EXISTS (SELECT 1 FROM rbac.perfil WHERE id_departamento = @id AND activo = 1)
            BEGIN ROLLBACK; SELECT 'PERFILES'; RETURN; END

            UPDATE rbac.departamento SET activo = @activo WHERE id_departamento = @id;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), IIF(@activo = 1, 'DEPARTAMENTO_ACTIVADO', 'DEPARTAMENTO_DESACTIVADO'), @operador, NULL,
                    @motivo, CONCAT(N'{"idDepartamento":', @id, N'}'));
            COMMIT;
            SELECT 'OK';
            """;
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@activo", activo);
        cmd.Parameters.AddWithValue("@motivo", (object?)motivo ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@operador", operador);
        return Resultado((string?)await cmd.ExecuteScalarAsync(ct));
    }

    private static ResultadoDepartamento Resultado(string? codigo) => codigo switch
    {
        "NOEXISTE" => ResultadoDepartamento.NoExiste,
        "REPETIDO" => ResultadoDepartamento.NombreRepetido,
        "PERFILES" => ResultadoDepartamento.TienePerfiles,
        _ => ResultadoDepartamento.Correcto,
    };
}
