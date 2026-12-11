using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Perfiles;

/// <summary>Un perfil tal como lo ve el Admin TI.</summary>
public sealed record PerfilResumen(int Id, string Nombre, string Departamento, int Version, bool Activo);

/// <summary>Un permiso que se puede poner en un perfil: un perfil legado de un sistema.</summary>
public sealed record PermisoCatalogo(int IdSistema, string Sistema, int IdPerfilLegado, string PerfilLegado);

/// <summary>Alguien que tiene el perfil asignado, y en qué versión.</summary>
public sealed record Asignado(string Usuario, string Nombre, int Version);

/// <summary>Un perfil completo: sus permisos actuales, quién lo tiene y su marca para la concurrencia.</summary>
public sealed record PerfilDetalle(
    int Id, string Nombre, string Departamento, int Version, bool Activo,
    List<PermisoCatalogo> Permisos, List<Asignado> Asignados, string Marca);

/// <summary>Cómo terminó un intento de guardar una versión nueva.</summary>
public enum ResultadoVersion
{
    Correcta,
    NoVigente,        // ERR-06
    Conflicto,        // ERR-05
    PermisoInvalido   // ERR-03
}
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
    
    public async Task<List<PermisoCatalogo>> CatalogoAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT s.dc_sistema, s.dg_sistema, p.dc_perfil, p.dg_perfil
            FROM dbo.tb_perfil p
            JOIN dbo.tb_sistema s ON s.dc_sistema = p.dc_sistema
            WHERE p.dm_vigente = 'S'
            ORDER BY s.dg_sistema, p.dg_perfil
            """;

            await using var cn = conexiones.Crear();
            await cn.OpenAsync(ct);
            await using var cmd = new SqlCommand(sql, cn);
            await using var lector = await cmd.ExecuteReaderAsync(ct);

            var lista = new List<PermisoCatalogo>();
            while (await lector.ReadAsync(ct))
                lista.Add(new PermisoCatalogo(lector.GetInt32(0), lector.GetString(1), lector.GetInt32(2), lector.GetString(3)));
            return lista;  
    }

    // Devuelve el perfil con sus permisos de la versión actual y quiénes lo tienen asignado. null si no existe.
    public async Task<PerfilDetalle?> DetalleAsync(int idPerfil, CancellationToken ct)
    {
        const string sql = """
            SELECT p.id_perfil, p.nombre, d.nombre, p.version_actual, p.activo, p.fila_version
            FROM rbac.perfil p
            JOIN rbac.departamento d ON d.id_departamento = p.id_departamento
            WHERE p.id_perfil = @id;

            SELECT s.dc_sistema, s.dg_sistema, lp.dc_perfil, lp.dg_perfil
            FROM rbac.perfil p
            JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = p.id_perfil AND pvp.version = p.version_actual
            JOIN dbo.tb_sistema s ON s.dc_sistema = pvp.dc_sistema
            JOIN dbo.tb_perfil lp ON lp.dc_perfil = pvp.dc_perfil
            WHERE p.id_perfil = @id
            ORDER BY s.dg_sistema, lp.dg_perfil;

            SELECT c.dc_usuario, c.nombre, a.version
            FROM rbac.asignacion_perfil a
            JOIN rbac.colaborador c ON c.id_colaborador = a.id_colaborador
            WHERE a.id_perfil = @id AND a.fecha_fin IS NULL AND c.estado = 'ACTIVO'
            ORDER BY c.nombre;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idPerfil);
        await using var lector =await cmd.ExecuteReaderAsync(ct);

        // 1. El perfil
        if (!await lector.ReadAsync(ct))
            return null;
        var id = lector.GetInt32(0);
        var nombre = lector.GetString(1);
        var departamento = lector.GetString(2);
        var version = lector.GetInt32(3);
        var activo = lector.GetBoolean(4);
        var marca = Convert.ToBase64String((byte[])lector[5]);

        // 2. Sus permisos
        await lector.NextResultAsync(ct);
        var permisos = new List<PermisoCatalogo>();
        while (await lector.ReadAsync(ct))
            permisos.Add(new PermisoCatalogo(lector.GetInt32(0), lector.GetString(1), lector.GetInt32(2), lector.GetString(3)));

        // 3. Quiénes lo tienen
        await lector.NextResultAsync(ct);
        var asignados = new List<Asignado>();
        while (await lector.ReadAsync(ct))
            asignados.Add(new Asignado(lector.GetString(0), lector.GetString(1), lector.GetInt32(2)));

        return new PerfilDetalle(id, nombre, departamento, version, activo, permisos, asignados, marca);
    }
        // Crea la versión n+1 del perfil y la aplica a todos o solo a algunos, todo o nada.
    public async Task<ResultadoVersion> VersionarAsync(
        int idPerfil, string permisosJson, bool aTodos, string usuariosJson,
        string motivo, byte[] marca, string operador, CancellationToken ct)
    {
        const string sql = """
            SET NOCOUNT ON;
            SET XACT_ABORT ON;
            BEGIN TRAN;

            -- 1. El perfil tiene que estar activo (ERR-06) y la marca coincidir (ERR-05)
            DECLARE @v int = (SELECT version_actual FROM rbac.perfil WITH (UPDLOCK, HOLDLOCK)
                              WHERE id_perfil = @id AND activo = 1);
            IF @v IS NULL BEGIN ROLLBACK; SELECT 'NOVIGENTE'; RETURN; END

            UPDATE rbac.perfil SET version_actual = @v + 1
            WHERE id_perfil = @id AND fila_version = @marca;
            IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'CONFLICTO'; RETURN; END
            DECLARE @nueva int = @v + 1;

            -- 2. La versión nueva con sus permisos
            INSERT rbac.perfil_version (id_perfil, version, creada_por) VALUES (@id, @nueva, @operador);
            INSERT rbac.perfil_version_permiso (id_perfil, version, dc_sistema, dc_perfil)
            SELECT DISTINCT @id, @nueva, j.idSistema, j.idPerfilLegado
            FROM OPENJSON(@permisos) WITH (idSistema int, idPerfilLegado int) j;

            -- 3. El evento en la bitácora
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), 'PERFIL_VERSIONADO', @operador, NULL, @motivo,
                    CONCAT(N'{"idPerfil":', @id, N',"version":', @nueva, N',"aplicarA":"',
                           IIF(@todos = 1, N'TODOS', N'ALGUNOS'), N'"}'));
            DECLARE @evento bigint = SCOPE_IDENTITY();

            -- 4. Las asignaciones que pasan a la versión nueva (se cierran y se abren de nuevo, nunca se borran)
            DECLARE @afectados TABLE (id_asignacion bigint, id_colaborador int, dc_usuario varchar(50));
            INSERT @afectados
            SELECT a.id_asignacion, a.id_colaborador, c.dc_usuario
            FROM rbac.asignacion_perfil a
            JOIN rbac.colaborador c ON c.id_colaborador = a.id_colaborador
            WHERE a.id_perfil = @id AND a.fecha_fin IS NULL
              AND (@todos = 1 OR c.dc_usuario IN (SELECT value FROM OPENJSON(@usuarios)));

            UPDATE rbac.asignacion_perfil SET fecha_fin = SYSUTCDATETIME()
            WHERE id_asignacion IN (SELECT id_asignacion FROM @afectados);

            INSERT rbac.asignacion_perfil (id_colaborador, id_perfil, version, id_evento_origen)
            SELECT id_colaborador, @id, @nueva, @evento FROM @afectados;

            -- 5. Recalcular los permisos efectivos de los afectados (los MIGRADO y EXCEPCION no se tocan)
            DELETE rbac.permiso_efectivo
            WHERE origen = 'PERFIL' AND dc_usuario IN (SELECT dc_usuario FROM @afectados);

            INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
            SELECT DISTINCT c.dc_usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
            FROM rbac.asignacion_perfil a
            JOIN rbac.colaborador c ON c.id_colaborador = a.id_colaborador
            JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = a.id_perfil AND pvp.version = a.version
            WHERE a.fecha_fin IS NULL AND c.dc_usuario IN (SELECT dc_usuario FROM @afectados)
              AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                              WHERE pe.dc_usuario = c.dc_usuario AND pe.dc_sistema = pvp.dc_sistema
                                AND pe.dc_perfil = pvp.dc_perfil);

            -- 6. Aviso para replicar al sistema legado
            INSERT rbac.cambio_pendiente (dc_usuario) SELECT dc_usuario FROM @afectados;

            COMMIT;
            SELECT 'OK';
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idPerfil);
        cmd.Parameters.AddWithValue("@permisos", permisosJson);
        cmd.Parameters.AddWithValue("@todos", aTodos);
        cmd.Parameters.AddWithValue("@usuarios", usuariosJson);
        cmd.Parameters.AddWithValue("@motivo", motivo);
        cmd.Parameters.AddWithValue("@marca", marca);
        cmd.Parameters.AddWithValue("@operador", operador);

        try
        {
            return (string?)await cmd.ExecuteScalarAsync(ct) switch
            {
                "NOVIGENTE" => ResultadoVersion.NoVigente,
                "CONFLICTO" => ResultadoVersion.Conflicto,
                _ => ResultadoVersion.Correcta
            };
        }
        catch (SqlException ex) when (ex.Number == 547) // un permiso que no existe en el catálogo
        {
            return ResultadoVersion.PermisoInvalido;
        }
    }
}