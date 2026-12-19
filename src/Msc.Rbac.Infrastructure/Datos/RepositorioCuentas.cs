using Microsoft.Data.SqlClient;
namespace Msc.Rbac.Infrastructure.Datos;

/// <sumary> datos de una cuenta que necesita el login </sumary>
public sealed record CuentaAcceso(  //Guarda solo los datos quie el login necesita en la base. "Nombre" viene de la tabla <rbac.colaborador> porque el contrario pide devolver el nombre
    int IdCuenta,
    string Usuario,
    string Nombre,
    string? HashContrasena,
    string Rol,
    string Estado,
    int IntentosFallidos,
    DateTime? BloqueadaHasta
);

public interface IRepositorioCuentas
{
    Task<CuentaAcceso?> BuscarPorUsuarioAsync(string usuario, CancellationToken ct);
    Task RegistrarFalloAsync(int idCuenta, CancellationToken ct);
    Task ReiniciarIntentosAsync(int idCuenta, CancellationToken ct);
    Task CambiarContrasenaAsync(int idCuenta, string hashContrasena, string usuario, CancellationToken ct);
}

///<sumary> Lee y actualiza cuentas en rbac.cuenta</sumary>
public sealed class RepositorioCuentas(FabricaConexiones conexiones) : IRepositorioCuentas  
{
    public async Task<CuentaAcceso?> BuscarPorUsuarioAsync(string usuario, CancellationToken ct) //busca la cuenta en la base de datos y devuelve un <CuentaAcceso> o null si no existe
    {
        const string sql = """
            SELECT c.id_cuenta, c.nombre_usuario, co.nombre, c.hash_contrasena,
                   c.rol, c.estado, c.intentos_fallidos, c.bloqueada_hasta
            FROM rbac.cuenta c
            JOIN rbac.colaborador co ON co.id_colaborador = c.id_colaborador  
            WHERE c.nombre_usuario = @usuario
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql,cn);
        cmd.Parameters.AddWithValue("@usuario", usuario);

        await  using var lector = await cmd.ExecuteReaderAsync(ct);
        if (!await lector.ReadAsync(ct))
            return null;

        return new CuentaAcceso(
            lector.GetInt32(0),
            lector.GetString(1),
            lector.GetString(2),
            lector.IsDBNull(3) ? null : lector.GetString(3),
            lector.GetString(4),
            lector.GetString(5),
            lector.GetInt32(6),
            lector.IsDBNull(7) ? null : lector.GetDateTime(7)
        );

    }
    
        public async Task RegistrarFalloAsync(int idCuenta, CancellationToken ct) //incrementa intentos_fallidos y bloquea la cuenta si es necesario
    {
        const string sql = """
            UPDATE rbac.cuenta
            SET intentos_fallidos = intentos_fallidos + 1,
                bloqueada_hasta = CASE WHEN intentos_fallidos + 1 >= 5 THEN DATEADD(MINUTE, 15, SYSUTCDATETIME()) ELSE bloqueada_hasta END
            WHERE id_cuenta = @id;

            -- Evento de seguridad (informe EVA 2, sección 9.2): cada intento fallido queda en la bitácora, nunca la contraseña
            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            SELECT NEWID(), 'LOGIN_FALLIDO', c.nombre_usuario, c.id_colaborador, NULL,
                   CONCAT(N'{"intento":', c.intentos_fallidos, N',"bloqueada":', IIF(c.intentos_fallidos >= 5, N'true', N'false'), N'}')
            FROM rbac.cuenta c WHERE c.id_cuenta = @id;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idCuenta);
        await cmd.ExecuteNonQueryAsync(ct);
    }
    
        public async Task ReiniciarIntentosAsync(int idCuenta, CancellationToken ct) //reinicia intentos_fallidos y desbloquea la cuenta
    {
        const string sql = """
            UPDATE rbac.cuenta
            SET intentos_fallidos = 0,
                bloqueada_hasta = NULL
            WHERE id_cuenta = @id
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@id", idCuenta);
        await cmd.ExecuteNonQueryAsync(ct);
    }
        // Guarda el hash nuevo, cambia el sello de seguridad y registra el evento.
    public async Task CambiarContrasenaAsync(int idCuenta, string hashContrasena, string usuario, CancellationToken ct)
    {
        const string sql = """
            SET XACT_ABORT ON;
            BEGIN TRAN;
            UPDATE rbac.cuenta
            SET hash_contrasena = @hash, sello_seguridad = CONVERT(varchar(100), NEWID())
            WHERE id_cuenta = @cuenta;

            INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
            SELECT NEWID(), 'CONTRASENA_CAMBIADA', @usuario, c.id_colaborador,
                   N'Cambio de contraseña con sesión iniciada', CONCAT(N'{"idCuenta":', @cuenta, N'}')
            FROM rbac.cuenta c WHERE c.id_cuenta = @cuenta;
            COMMIT;
            """;

        await using var cn = conexiones.Crear();
        await cn.OpenAsync(ct);
        await using var cmd = new SqlCommand(sql, cn);
        cmd.Parameters.AddWithValue("@cuenta", idCuenta);
        cmd.Parameters.AddWithValue("@hash", hashContrasena);
        cmd.Parameters.AddWithValue("@usuario", usuario);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
