using System.Data;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Bajas;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Directorio;

/// <summary>
/// Altas desde el directorio en SQL Server, todo o nada en una transacción.
/// El directorio es dbo.tb_usuario_ad_staging (simulación de Active Directory del taller).
/// </summary>
public sealed class RepositorioDirectorio(FabricaConexiones conexiones) : IRepositorioDirectorio
{
    /// <summary>Candado de SQL Server: las dos instancias de la API sondean, pero solo una sincroniza a la vez.</summary>
    private const string Candado = "msc-rbac:sincronizacion-directorio";

    public async Task<AltasAplicadas?> AplicarAltasAsync(OrigenSincronizacion origen, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var tx = (SqlTransaction)await cn.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);

        // 1. Si la otra instancia está sincronizando, no se espera: esta vuelta se omite.
        var candado = (int)(await Escalar(cn, tx, """
            DECLARE @r int;
            EXEC @r = sp_getapplock @Resource = @recurso, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 0;
            SELECT @r;
            """, ct, ("@recurso", Candado)))!;
        if (candado < 0)
        {
            await tx.RollbackAsync(ct);
            return null;
        }

        var textoOrigen = Texto(origen);
        var idEjecucion = (int)(await Escalar(cn, tx, """
            INSERT rbac.ejecucion_sincronizacion (origen) OUTPUT inserted.id_ejecucion VALUES (@origen)
            """, ct, ("@origen", textoOrigen)))!;

        var activosEnDirectorio = (int)(await Escalar(cn, tx,
            "SELECT COUNT(*) FROM dbo.tb_usuario_ad_staging", ct))!;

        // 2. Sin correo no se puede enviar el enlace de activación: se cuentan y no se dan de alta.
        var sinCorreo = (int)(await Escalar(cn, tx, """
            SELECT COUNT(*)
            FROM dbo.tb_usuario_ad_staging ad
            LEFT JOIN dbo.tb_usuario u ON u.dc_usuario = ad.dc_usuario
            WHERE NOT EXISTS (SELECT 1 FROM rbac.colaborador c WHERE c.dc_usuario = ad.dc_usuario)
              AND COALESCE(NULLIF(LTRIM(ad.dg_usuario_email), ''), NULLIF(LTRIM(u.dg_usuario_email), '')) IS NULL
            """, ct))!;

        // 3. El legado: rbac.colaborador exige que el usuario exista en dbo.tb_usuario. Se crea sin clave legada.
        await Ejecutar(cn, tx, """
            INSERT dbo.tb_usuario (dc_usuario, dg_usuario, dg_usuario_email, dg_agencia, dg_departamento, dm_vigente, dc_usuario_creo)
            SELECT ad.dc_usuario, ad.dg_usuario, ad.dg_usuario_email, ad.dg_agencia, ad.dg_departamento, 'S', @operador
            FROM dbo.tb_usuario_ad_staging ad
            WHERE NOT EXISTS (SELECT 1 FROM dbo.tb_usuario u WHERE u.dc_usuario = ad.dc_usuario)
              AND NULLIF(LTRIM(ad.dg_usuario_email), '') IS NOT NULL
            """, ct, ("@operador", RepositorioBajas.OperadorDirectorio));

        // 4. Altas: colaborador ACTIVO, sin cuenta ni permisos (CP-05), y un evento por persona en la bitácora (RI-07).
        var nuevos = new List<string>();
        await using (var cmd = Comando(cn, tx, """
            SET NOCOUNT ON;
            DECLARE @altas TABLE (id_colaborador int, dc_usuario varchar(50));

            INSERT rbac.colaborador (id_directorio, dc_usuario, nombre, correo, departamento_ad)
            OUTPUT inserted.id_colaborador, inserted.dc_usuario INTO @altas
            SELECT ad.dc_usuario, ad.dc_usuario, ad.dg_usuario,
                   COALESCE(NULLIF(LTRIM(ad.dg_usuario_email), ''), NULLIF(LTRIM(u.dg_usuario_email), '')),
                   ad.dg_departamento
            FROM dbo.tb_usuario_ad_staging ad
            JOIN dbo.tb_usuario u ON u.dc_usuario = ad.dc_usuario
            WHERE NOT EXISTS (SELECT 1 FROM rbac.colaborador c
                              WHERE c.dc_usuario = ad.dc_usuario OR c.id_directorio = ad.dc_usuario)
              AND COALESCE(NULLIF(LTRIM(ad.dg_usuario_email), ''), NULLIF(LTRIM(u.dg_usuario_email), '')) IS NOT NULL;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            SELECT NEWID(), 'ALTA_POR_DIRECTORIO', @operador, a.id_colaborador, N'Alta informada por el directorio (AD)',
                   CONCAT(N'{"usuario":"', STRING_ESCAPE(a.dc_usuario, 'json'), N'","origen":"', @origen,
                          N'","idEjecucion":', @ejecucion, N'}')
            FROM @altas a;

            SELECT dc_usuario FROM @altas ORDER BY dc_usuario;
            """))
        {
            cmd.Parameters.AddWithValue("@operador", RepositorioBajas.OperadorDirectorio);
            cmd.Parameters.AddWithValue("@origen", textoOrigen);
            cmd.Parameters.AddWithValue("@ejecucion", idEjecucion);
            await using var lector = await cmd.ExecuteReaderAsync(ct);
            while (await lector.ReadAsync(ct))
                nuevos.Add(lector.GetString(0));
        }

        // 5. Si AD cambió el nombre, el correo o el departamento de alguien activo, se actualiza.
        var actualizados = await Ejecutar(cn, tx, """
            UPDATE c
            SET nombre = ad.dg_usuario,
                correo = COALESCE(NULLIF(LTRIM(ad.dg_usuario_email), ''), c.correo),
                departamento_ad = ad.dg_departamento
            FROM rbac.colaborador c
            JOIN dbo.tb_usuario_ad_staging ad ON ad.dc_usuario = c.dc_usuario
            WHERE c.estado = 'ACTIVO'
              AND (c.nombre <> ad.dg_usuario
                   OR ISNULL(c.departamento_ad, N'') <> ISNULL(ad.dg_departamento, N'')
                   OR (NULLIF(LTRIM(ad.dg_usuario_email), '') IS NOT NULL AND c.correo <> ad.dg_usuario_email))
            """, ct);

        // 6. Quiénes siguen activos en el sistema pero ya no están en el directorio (las bajas las decide el servicio).
        var activosEnSistema = (int)(await Escalar(cn, tx,
            "SELECT COUNT(*) FROM rbac.colaborador WHERE estado = 'ACTIVO'", ct))!;
        var ausentes = new List<string>();
        await using (var cmd = Comando(cn, tx, """
            SELECT c.dc_usuario
            FROM rbac.colaborador c
            WHERE c.estado = 'ACTIVO'
              AND NOT EXISTS (SELECT 1 FROM dbo.tb_usuario_ad_staging ad WHERE ad.dc_usuario = c.dc_usuario)
            ORDER BY c.dc_usuario
            """))
        {
            await using var lector = await cmd.ExecuteReaderAsync(ct);
            while (await lector.ReadAsync(ct))
                ausentes.Add(lector.GetString(0));
        }

        await tx.CommitAsync(ct);
        return new AltasAplicadas(idEjecucion, activosEnDirectorio, activosEnSistema, nuevos, actualizados, sinCorreo, ausentes);
    }

    public async Task CerrarEjecucionAsync(int idEjecucion, int altas, int bajas, bool frenada, string motivo, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand("""
            UPDATE rbac.ejecucion_sincronizacion
            SET fin = SYSUTCDATETIME(),
                activos_recibidos = (SELECT COUNT(*) FROM dbo.tb_usuario_ad_staging),
                altas = @altas, bajas = @bajas, frenada = @frenada, motivo = @motivo
            WHERE id_ejecucion = @id
            """, cn);
        cmd.Parameters.AddWithValue("@id", idEjecucion);
        cmd.Parameters.AddWithValue("@altas", altas);
        cmd.Parameters.AddWithValue("@bajas", bajas);
        cmd.Parameters.AddWithValue("@frenada", frenada);
        cmd.Parameters.AddWithValue("@motivo", motivo);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task<bool> AgregarAlDirectorioAsync(IngresoDirectorio i, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand("""
            INSERT dbo.tb_usuario_ad_staging (dc_usuario, dg_usuario, dg_usuario_email, dg_departamento, dg_agencia)
            SELECT @usuario, @nombre, @correo, @departamento, @agencia
            WHERE NOT EXISTS (SELECT 1 FROM dbo.tb_usuario_ad_staging WITH (UPDLOCK, HOLDLOCK) WHERE dc_usuario = @usuario)
            """, cn);
        cmd.Parameters.Add("@usuario", SqlDbType.VarChar, 50).Value = i.Usuario;
        cmd.Parameters.Add("@nombre", SqlDbType.VarChar, 150).Value = i.Nombre;
        cmd.Parameters.Add("@correo", SqlDbType.VarChar, 150).Value = i.Correo;
        cmd.Parameters.Add("@departamento", SqlDbType.VarChar, 100).Value = (object?)i.Departamento ?? DBNull.Value;
        cmd.Parameters.Add("@agencia", SqlDbType.VarChar, 100).Value = (object?)i.Agencia ?? DBNull.Value;
        try
        {
            return await cmd.ExecuteNonQueryAsync(ct) == 1;
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627) // la agregó otra instancia al mismo tiempo
        {
            return false;
        }
    }

    private static string Texto(OrigenSincronizacion origen) => origen switch
    {
        OrigenSincronizacion.Evento => "EVENTO",
        OrigenSincronizacion.Manual => "MANUAL",
        _ => "SONDEO",
    };

    private static SqlCommand Comando(SqlConnection cn, SqlTransaction tx, string sql) => new(sql, cn, tx);

    private static async Task<object?> Escalar(SqlConnection cn, SqlTransaction tx, string sql, CancellationToken ct,
        params (string Nombre, object? Valor)[] parametros)
    {
        await using var cmd = Comando(cn, tx, sql);
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);
        return await cmd.ExecuteScalarAsync(ct);
    }

    private static async Task<int> Ejecutar(SqlConnection cn, SqlTransaction tx, string sql, CancellationToken ct,
        params (string Nombre, object? Valor)[] parametros)
    {
        await using var cmd = Comando(cn, tx, sql);
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);
        return await cmd.ExecuteNonQueryAsync(ct);
    }
}
