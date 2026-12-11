using System.Data;
using System.Text.Json;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Infrastructure.Bajas;

/// <summary>
/// Baja en SQL Server, todo o nada en una transacción:
/// colaborador DESACTIVADO, perfiles cerrados (nunca se borran), excepciones revocadas, permisos efectivos borrados,
/// cuenta desactivada, usuario legado no vigente, cambio encolado para Redis y evento en la bitácora (RI-06, RI-07).
/// Si es por el directorio, además sale de dbo.tb_usuario_ad_staging y queda registrada la sincronización.
/// </summary>
public sealed class RepositorioBajas(FabricaConexiones conexiones) : IRepositorioBajas
{
    public const string OperadorDirectorio = "PROCESO_SINCRONIZACION";

    public async Task<ResultadoBaja> DarDeBajaAsync(SolicitudBaja s, CancellationToken ct)
    {
        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var tx = (SqlTransaction)await cn.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);

        // 1. Leer y bloquear la fila: dos bajas al mismo tiempo (una en cada servidor) no se cruzan.
        int? idColaborador = null;
        var estado = "";
        byte[] filaVersion = [];
        await using (var cmd = Comando(cn, tx, """
            SELECT id_colaborador, estado, fila_version
            FROM rbac.colaborador WITH (UPDLOCK, ROWLOCK)
            WHERE dc_usuario = @usuario
            """))
        {
            cmd.Parameters.Add("@usuario", SqlDbType.VarChar, 50).Value = s.Usuario;
            await using var lector = await cmd.ExecuteReaderAsync(ct);
            if (await lector.ReadAsync(ct))
            {
                idColaborador = lector.GetInt32(0);
                estado = lector.GetString(1);
                filaVersion = (byte[])lector[2];
            }
        }

        if (idColaborador is null)
            return await Cancelar(tx, ResultadoBaja.Error(ErroresBaja.NoExiste, $"El usuario {s.Usuario} no existe en el sistema."), ct);

        if (estado == "DESACTIVADO")
            return await Cancelar(tx, ResultadoBaja.Error(ErroresBaja.YaDesactivado, $"{s.Usuario} ya está dado de baja."), ct);

        // 2. Concurrencia (T-17): si otro administrador cambió el registro después de que el portal lo leyó, no se guarda nada.
        if (s.Origen == OrigenBaja.Manual && !filaVersion.AsSpan().SequenceEqual(s.Marca ?? []))
            return await Cancelar(tx, ResultadoBaja.Error(ErroresBaja.Conflicto, "Otro administrador modificó este registro. Recargue antes de continuar."), ct);

        var porDirectorio = s.Origen is OrigenBaja.Directorio or OrigenBaja.Sondeo;
        var operador = porDirectorio ? OperadorDirectorio : s.Operador;

        // 3. Quitar todo.
        await Ejecutar(cn, tx, """
            UPDATE rbac.colaborador
            SET estado = 'DESACTIVADO', desactivado_en = SYSUTCDATETIME(), desactivado_por = @operador
            WHERE id_colaborador = @id
            """, ct, ("@id", idColaborador.Value), ("@operador", operador));

        var perfiles = await Ejecutar(cn, tx, """
            UPDATE rbac.asignacion_perfil SET fecha_fin = SYSUTCDATETIME()
            WHERE id_colaborador = @id AND fecha_fin IS NULL
            """, ct, ("@id", idColaborador.Value));

        var excepciones = await Ejecutar(cn, tx, """
            UPDATE rbac.excepcion SET estado = 'REVOCADA'
            WHERE id_colaborador = @id AND estado IN ('PENDIENTE', 'APROBADA')
            """, ct, ("@id", idColaborador.Value));

        var permisos = await Ejecutar(cn, tx,
            "DELETE rbac.permiso_efectivo WHERE dc_usuario = @usuario", ct, ("@usuario", s.Usuario));

        // La cuenta queda desactivada y cambia su sello: no puede volver a ingresar (ServicioIngreso exige ACTIVA).
        await Ejecutar(cn, tx, """
            UPDATE rbac.cuenta
            SET estado = 'DESACTIVADA', sello_seguridad = CONVERT(varchar(100), NEWID())
            WHERE id_colaborador = @id
            """, ct, ("@id", idColaborador.Value));

        // El legado también lo deja no vigente; dg_password no se toca (otra aplicación la lee, entrevista EVA 3).
        await Ejecutar(cn, tx, """
            UPDATE dbo.tb_usuario
            SET dm_vigente = 'N', df_modificacion = SYSDATETIME(), dc_usuario_modif = @operador
            WHERE dc_usuario = @usuario
            """, ct, ("@usuario", s.Usuario), ("@operador", operador));

        // Outbox SQL -> Redis (D-12): si Redis no respondió ahora, el proceso de fondo lo aplica después.
        await Ejecutar(cn, tx,
            "INSERT rbac.cambio_pendiente (dc_usuario) VALUES (@usuario)", ct, ("@usuario", s.Usuario));

        if (s.Origen == OrigenBaja.Directorio)
        {
            // Simulación del aviso de AD: la persona ya no está en el directorio.
            await Ejecutar(cn, tx,
                "DELETE dbo.tb_usuario_ad_staging WHERE dc_usuario = @usuario", ct, ("@usuario", s.Usuario));
            await Ejecutar(cn, tx, """
                INSERT rbac.ejecucion_sincronizacion (origen, fin, bajas, motivo)
                VALUES ('EVENTO', SYSUTCDATETIME(), 1, @motivo)
                """, ct, ("@motivo", $"Desvinculación de {s.Usuario} avisada por el directorio"));
        }

        // 4. Bitácora (tabla ledger, solo agregar).
        var resumen = new ResumenBaja(perfiles, excepciones, permisos);
        var detalle = JsonSerializer.Serialize(new
        {
            origen = s.Origen switch { OrigenBaja.Directorio => "DIRECTORIO", OrigenBaja.Sondeo => "SONDEO", _ => "MANUAL" },
            solicitadaPor = s.Operador,
            fechaDirectorio = s.FechaDirectorio?.ToString("yyyy-MM-dd"),
            perfilesCerrados = perfiles,
            excepcionesRevocadas = excepciones,
            permisosQuitados = permisos,
        });
        await Ejecutar(cn, tx, """
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            VALUES (NEWID(), @tipo, @operador, @id, @motivo, @detalle)
            """, ct,
            ("@tipo", porDirectorio ? "BAJA_POR_DIRECTORIO" : "BAJA_MANUAL"),
            ("@operador", operador),
            ("@id", idColaborador.Value),
            ("@motivo", (object?)s.Motivo ?? DBNull.Value),
            ("@detalle", detalle));

        await tx.CommitAsync(ct);
        return ResultadoBaja.Ok(resumen);
    }

    private static SqlCommand Comando(SqlConnection cn, SqlTransaction tx, string sql) => new(sql, cn, tx);

    private static async Task<int> Ejecutar(SqlConnection cn, SqlTransaction tx, string sql, CancellationToken ct,
        params (string Nombre, object? Valor)[] parametros)
    {
        await using var cmd = Comando(cn, tx, sql);
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);
        return await cmd.ExecuteNonQueryAsync(ct);
    }

    private static async Task<ResultadoBaja> Cancelar(SqlTransaction tx, ResultadoBaja resultado, CancellationToken ct)
    {
        await tx.RollbackAsync(ct);
        return resultado;
    }
}
