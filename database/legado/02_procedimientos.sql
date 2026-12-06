/* =====================================================================
   MSC.Security - Base DEMO para el Taller Integrado
   02: los 38 stored procedures que invoca el codigo, RECONSTRUIDOS.

   Como se dedujeron:
   - Nombre y parametros: ClsSistema.vb (AddInParameter / AddOutParameter
     de Enterprise Library y SqlParameter de SqlHelper).
   - Columnas devueltas: lo que leen los formularios (dr.Item(...),
     GetFocusedRowCellValue(...), FieldName de las grillas, ValueMember).
   - La logica interna es una SUPOSICION razonable: el original no esta
     disponible. Cada SP documenta sus supuestos.

   IMPORTANTE - orden de parametros:
   Las llamadas via SqlHelper (Microsoft.ApplicationBlocks.Data) asignan
   los valores POR POSICION, no por nombre (el codigo a veces usa nombres
   distintos, p.ej. "@dg_usuario" contra spc_usuario). Por eso el orden
   de los parametros de esos SPs debe respetarse.

   Convenciones del legado: dm_* = flag char(1) 'S'/'N';
   @dg_resultado OUTPUT = mensaje de error ('' = OK).
   ===================================================================== */
USE SecurityNetDemo;
GO

/* =====================================================================
   CONSULTAS GENERALES
   ===================================================================== */

-- ClsSistema.consulta_parametro / consulta_parametros
CREATE OR ALTER PROCEDURE dbo.spc_parametro
    @dc_parametro varchar(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT dc_parametro, dg_valor, dg_descripcion
    FROM dbo.tb_parametro
    WHERE @dc_parametro IS NULL OR @dc_parametro = '' OR dc_parametro = @dc_parametro;
END
GO

-- ClsSistema.consulta_datos_Msc_Chile -> RibbonMDIMenuPrincipal (datos de la empresa)
CREATE OR ALTER PROCEDURE dbo.spc_datos_Msc_Chile
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (1) dc_rut, dg_nombre, dg_razon_social, dg_direccion,
                   dg_comuna, dg_ciudad, dg_giro_comercial
    FROM dbo.tb_datos_empresa;
END
GO

-- ClsSistema.consulta_subsistema -> RibbonMDIMenuPrincipal lee dc_base_datos
CREATE OR ALTER PROCEDURE dbo.spc_subsistema
    @dc_subsistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT dc_sistema AS dc_subsistema, dg_sistema AS dg_subsistema, dc_base_datos, dn_version
    FROM dbo.tb_sistema
    WHERE dc_sistema = @dc_subsistema;
END
GO

-- ClsSistema.consulta_agencias
CREATE OR ALTER PROCEDURE dbo.spc_agencia
AS
BEGIN
    SET NOCOUNT ON;
    SELECT dc_agencia, dg_agencia, dg_sigla, dg_direccion
    FROM dbo.tb_agencia
    ORDER BY dg_agencia;
END
GO

-- ClsSistema.consulta_tipos_objeto (el nombre "objecto" viene asi del legado)
CREATE OR ALTER PROCEDURE dbo.spc_tipo_objecto
    @dc_tipo_objecto smallint = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT dc_tipo_objeto, dg_tipo_objeto
    FROM dbo.tb_tipo_objeto
    WHERE ISNULL(@dc_tipo_objecto, 0) = 0 OR dc_tipo_objeto = @dc_tipo_objecto
    ORDER BY dg_tipo_objeto;
END
GO

/* =====================================================================
   BLOQUEO DE REGISTROS (bloqueo pesimista entre usuarios)
   Supuesto: un bloqueo vence a los N minutos (parametro MINUTOS_BLOQUEO).
   ===================================================================== */

-- ClsSistema.valida_bloquea_registro: si nadie mas lo tiene, lo bloquea para el usuario.
CREATE OR ALTER PROCEDURE dbo.spv_bloqueo_registro
    @dc_bloqueo         varchar(20),
    @dc_id              varchar(50),
    @dc_usuario_bloqueo varchar(50),
    @dg_resultado       varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    DECLARE @minutos int = ISNULL((SELECT TRY_CAST(dg_valor AS int) FROM dbo.tb_parametro
                                   WHERE dc_parametro = 'MINUTOS_BLOQUEO'), 30);
    DECLARE @dueno varchar(50), @desde datetime2(0);

    BEGIN TRAN;
        SELECT @dueno = dc_usuario, @desde = df_bloqueo
        FROM dbo.tb_bloqueo_registro WITH (UPDLOCK, HOLDLOCK)
        WHERE dc_bloqueo = @dc_bloqueo AND dc_id = @dc_id;

        IF @dueno IS NOT NULL AND @dueno <> @dc_usuario_bloqueo
           AND @desde > DATEADD(MINUTE, -@minutos, SYSDATETIME())
        BEGIN
            SET @dg_resultado = 'The record is locked by user ' + @dueno
                              + ' since ' + CONVERT(varchar(19), @desde, 120) + '.';
            ROLLBACK;
            RETURN;
        END

        IF @dueno IS NULL
            INSERT dbo.tb_bloqueo_registro (dc_bloqueo, dc_id, dc_usuario)
            VALUES (@dc_bloqueo, @dc_id, @dc_usuario_bloqueo);
        ELSE
            UPDATE dbo.tb_bloqueo_registro
               SET dc_usuario = @dc_usuario_bloqueo, df_bloqueo = SYSDATETIME()
             WHERE dc_bloqueo = @dc_bloqueo AND dc_id = @dc_id;
    COMMIT;
END
GO

-- ClsSistema.desbloquea_registro
CREATE OR ALTER PROCEDURE dbo.spd_bloqueo_registro
    @dc_bloqueo         varchar(20),
    @dc_id              varchar(50),
    @dc_usuario_bloqueo varchar(50),
    @dg_resultado       varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    DELETE dbo.tb_bloqueo_registro
    WHERE dc_bloqueo = @dc_bloqueo AND dc_id = @dc_id;

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES (ISNULL(@dc_usuario_bloqueo, SUSER_SNAME()), 'DESBLOQUEO', @dc_bloqueo, 'Id ' + @dc_id);
END
GO

-- ClsSistema.consulta_registros_bloqueados -> grilla de XSecUnblockRecord
CREATE OR ALTER PROCEDURE dbo.spc_registros_bloqueados
    @dc_usuario   varchar(50)  = NULL,
    @dg_resultado varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT b.dc_bloqueo, b.dc_id, b.dc_usuario, u.dg_usuario, b.df_bloqueo
    FROM dbo.tb_bloqueo_registro b
    LEFT JOIN dbo.tb_usuario u ON u.dc_usuario = b.dc_usuario
    WHERE @dc_usuario IS NULL OR @dc_usuario = '' OR b.dc_usuario = @dc_usuario
    ORDER BY b.df_bloqueo;

    SET @dg_resultado = CASE WHEN @@ROWCOUNT = 0 THEN 'There are no locked records.' ELSE '' END;
END
GO

/* =====================================================================
   SISTEMAS Y VERSIONES
   ===================================================================== */

-- ClsSistema.consulta_sistemas / consulta_sistemas_grilla / spc_sistema
-- Se llama con y sin parametro; NULL o 0 = todos.
-- Devuelve alias dc_subsistema/dg_subsistema porque XSecProfile2 los usa.
CREATE OR ALTER PROCEDURE dbo.spc_sistema
    @dc_sistema int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT s.dc_sistema,
           s.dc_sistema       AS dc_subsistema,
           s.dg_sistema,
           s.dg_sistema       AS dg_subsistema,
           s.dg_sigla, s.dg_descripcion, s.dn_version,
           s.dc_encargado_it, it.dg_usuario AS dg_encargado_it,
           s.dc_departamento, d.dg_departamento,
           s.dc_encargado_dpto, ISNULL(dp.dg_usuario, s.dc_encargado_dpto) AS dg_encargado_dpto,
           s.dc_base_datos, s.dm_vigente, s.df_creacion, s.dc_usuario_creo
    FROM dbo.tb_sistema s
    LEFT JOIN dbo.tb_usuario      it ON it.dc_usuario = s.dc_encargado_it
    LEFT JOIN dbo.tb_usuario      dp ON dp.dc_usuario = s.dc_encargado_dpto
    LEFT JOIN dbo.tb_departamento d  ON d.dc_departamento = s.dc_departamento
    WHERE ISNULL(@dc_sistema, 0) = 0 OR s.dc_sistema = @dc_sistema
    ORDER BY s.dg_sistema;
END
GO

-- Usado por DOS caminos con firmas distintas:
--  * ClsSistema.agrega_sistema (EntLib, por NOMBRE, incluye @dn_version)
--  * ClsSistema.spi_sistema    (SqlHelper, por POSICION, 12 valores sin version)
-- Por eso @dn_version va al final y con valor por defecto.
-- @dc_sistema NULL/0 = alta (se asigna MAX+1); si existe = modificacion.
CREATE OR ALTER PROCEDURE dbo.spi_sistema
    @dc_sistema         int          = NULL,
    @dg_sistema         varchar(100),
    @dg_sigla           varchar(20)  = NULL,
    @dg_descripcion     varchar(500) = NULL,
    @dc_encargado_it    varchar(50)  = NULL,
    @dc_departamento    int          = NULL,
    @dc_encargado_dpto  varchar(50)  = NULL,
    @dc_base_datos      varchar(100) = NULL,
    @dc_usuario_creo    varchar(50)  = NULL,
    @dc_usuario_modif   varchar(50)  = NULL,
    @dm_vigente         char(1)      = 'S',
    @dg_resultado       varchar(255) = NULL OUTPUT,
    @dn_version         int          = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF LTRIM(RTRIM(ISNULL(@dg_sistema, ''))) = ''
    BEGIN
        SET @dg_resultado = 'System name is required.';
        RETURN;
    END
    IF @dc_encargado_it = '' SET @dc_encargado_it = NULL;
    IF @dc_departamento = 0  SET @dc_departamento = NULL;

    IF ISNULL(@dc_sistema, 0) = 0 OR NOT EXISTS (SELECT 1 FROM dbo.tb_sistema WHERE dc_sistema = @dc_sistema)
    BEGIN
        IF ISNULL(@dc_sistema, 0) = 0
            SELECT @dc_sistema = ISNULL(MAX(dc_sistema), 0) + 1 FROM dbo.tb_sistema;

        INSERT dbo.tb_sistema (dc_sistema, dg_sistema, dg_sigla, dg_descripcion, dn_version,
                               dc_encargado_it, dc_departamento, dc_encargado_dpto, dc_base_datos,
                               dm_vigente, dc_usuario_creo)
        VALUES (@dc_sistema, @dg_sistema, @dg_sigla, @dg_descripcion, ISNULL(@dn_version, 1),
                @dc_encargado_it, @dc_departamento, @dc_encargado_dpto, @dc_base_datos,
                ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
    END
    ELSE
        UPDATE dbo.tb_sistema
           SET dg_sistema        = @dg_sistema,
               dg_sigla          = ISNULL(@dg_sigla, dg_sigla),
               dg_descripcion    = ISNULL(@dg_descripcion, dg_descripcion),
               dn_version        = ISNULL(@dn_version, dn_version),
               dc_encargado_it   = ISNULL(@dc_encargado_it, dc_encargado_it),
               dc_departamento   = ISNULL(@dc_departamento, dc_departamento),
               dc_encargado_dpto = ISNULL(@dc_encargado_dpto, dc_encargado_dpto),
               dc_base_datos     = ISNULL(@dc_base_datos, dc_base_datos),
               dm_vigente        = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion   = SYSDATETIME(),
               dc_usuario_modif  = @dc_usuario_modif
         WHERE dc_sistema = @dc_sistema;

    -- Si llega una version nueva, queda registrada en el historial.
    IF @dn_version IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM dbo.tb_version_sistema WHERE dc_sistema = @dc_sistema AND dn_version = @dn_version)
        INSERT dbo.tb_version_sistema (dc_sistema, dn_version, dm_produccion_test, dg_descripcion, dc_usuario_version)
        VALUES (@dc_sistema, @dn_version, 'T', 'Version registered from system maintenance', ISNULL(@dc_usuario_modif, @dc_usuario_creo));

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES (ISNULL(ISNULL(@dc_usuario_modif, @dc_usuario_creo), SUSER_SNAME()), 'GRABA', 'SISTEMA',
            CONCAT(@dc_sistema, ' - ', @dg_sistema));
END
GO

-- ClsSistema.consulta_versiones / consulta_versiones_grilla (dn_version 0 = todas)
CREATE OR ALTER PROCEDURE dbo.spc_version
    @dc_sistema int,
    @dn_version int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT dc_sistema, dn_version, dm_produccion_test, dg_descripcion, dm_vigente,
           dc_usuario_version, df_creacion
    FROM dbo.tb_version_sistema
    WHERE dc_sistema = @dc_sistema
      AND (ISNULL(@dn_version, 0) = 0 OR dn_version = @dn_version)
    ORDER BY dn_version DESC;
END
GO

/* =====================================================================
   TRANSACCIONES
   ===================================================================== */

-- ClsSistema.consulta_transacciones_de_sistema (XSecSystem, XSecTransactions, XSecProfile/2)
CREATE OR ALTER PROCEDURE dbo.spc_transacciones_sistema
    @dc_subsistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.dc_transaccion, t.dc_sistema, s.dg_sistema, t.dg_transaccion,
           t.dc_tipo_objeto, o.dg_tipo_objeto, t.dg_opcion_sistema, t.dg_opcion_modulo,
           t.dm_normal_especial, t.dm_visible_enable, t.dm_vigente,
           t.df_creacion, t.dc_usuario_creo
    FROM dbo.tb_transaccion t
    JOIN dbo.tb_sistema s          ON s.dc_sistema = t.dc_sistema
    LEFT JOIN dbo.tb_tipo_objeto o ON o.dc_tipo_objeto = t.dc_tipo_objeto
    WHERE ISNULL(@dc_subsistema, 0) = 0 OR t.dc_sistema = @dc_subsistema
    ORDER BY t.dc_sistema, t.dc_transaccion;
END
GO

-- ClsSistema.spc_transaccion (SqlHelper, POSICIONAL): busqueda por texto.
CREATE OR ALTER PROCEDURE dbo.spc_transaccion
    @dc_sistema     int          = NULL,
    @dg_transaccion varchar(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.dc_transaccion, t.dg_transaccion, t.dc_sistema, s.dg_sistema,
           t.dg_opcion_sistema, t.dm_vigente
    FROM dbo.tb_transaccion t
    JOIN dbo.tb_sistema s ON s.dc_sistema = t.dc_sistema
    WHERE (ISNULL(@dc_sistema, 0) = 0 OR t.dc_sistema = @dc_sistema)
      AND (@dg_transaccion IS NULL OR t.dg_transaccion LIKE '%' + @dg_transaccion + '%')
    ORDER BY t.dg_transaccion;
END
GO

-- ClsSistema.agrega_transaccion_sistema (EntLib, por nombre).
-- @dc_transaccion es solo OUTPUT: si ya existe una transaccion con el mismo
-- nombre en el sistema se actualiza; si no, se crea.
CREATE OR ALTER PROCEDURE dbo.spi_transaccion_sistema
    @dc_transaccion     int          = NULL OUTPUT,
    @dc_sistema         int,
    @dg_transaccion     varchar(150),
    @dc_tipo_objecto    int          = NULL,
    @dm_normal_especial char(1)      = 'N',
    @dg_opcion_sistema  varchar(150) = NULL,
    @dg_opcion_modulo   varchar(150) = NULL,
    @dm_visible_enable  char(1)      = 'E',
    @dc_usuario_creo    varchar(50)  = NULL,
    @dc_usuario_modif   varchar(50)  = NULL,
    @dm_vigente         char(1)      = 'S',
    @dg_resultado       varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF LTRIM(RTRIM(ISNULL(@dg_transaccion, ''))) = ''
    BEGIN
        SET @dg_resultado = 'Transaction name is required.';
        RETURN;
    END
    IF NOT EXISTS (SELECT 1 FROM dbo.tb_sistema WHERE dc_sistema = @dc_sistema)
    BEGIN
        SET @dg_resultado = 'System does not exist.';
        RETURN;
    END
    IF @dc_tipo_objecto = 0 SET @dc_tipo_objecto = NULL;

    SELECT @dc_transaccion = dc_transaccion
    FROM dbo.tb_transaccion
    WHERE dc_sistema = @dc_sistema AND dg_transaccion = @dg_transaccion;

    IF @dc_transaccion IS NULL
    BEGIN
        INSERT dbo.tb_transaccion (dc_sistema, dg_transaccion, dc_tipo_objeto, dm_normal_especial,
                                   dg_opcion_sistema, dg_opcion_modulo, dm_visible_enable,
                                   dm_vigente, dc_usuario_creo)
        VALUES (@dc_sistema, @dg_transaccion, @dc_tipo_objecto, ISNULL(@dm_normal_especial, 'N'),
                @dg_opcion_sistema, @dg_opcion_modulo, ISNULL(@dm_visible_enable, 'E'),
                ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
        SET @dc_transaccion = SCOPE_IDENTITY();
    END
    ELSE
        UPDATE dbo.tb_transaccion
           SET dc_tipo_objeto     = @dc_tipo_objecto,
               dm_normal_especial = ISNULL(@dm_normal_especial, dm_normal_especial),
               dg_opcion_sistema  = @dg_opcion_sistema,
               dg_opcion_modulo   = @dg_opcion_modulo,
               dm_visible_enable  = ISNULL(@dm_visible_enable, dm_visible_enable),
               dm_vigente         = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion    = SYSDATETIME(),
               dc_usuario_modif   = @dc_usuario_modif
         WHERE dc_transaccion = @dc_transaccion;
END
GO

-- ClsSistema.spi_transaccion (SqlHelper, POSICIONAL, 11 valores).
-- @dc_transaccion NULL/0 = alta; si no = modificacion.
CREATE OR ALTER PROCEDURE dbo.spi_transaccion
    @dc_transaccion     int          = NULL,
    @dc_sistema         int,
    @dg_transaccion     varchar(150),
    @dc_tipo_objeto     int          = NULL,
    @dm_normal_especial char(1)      = 'N',
    @dg_opcion_sistema  varchar(150) = NULL,
    @dg_opcion_modulo   varchar(150) = NULL,
    @dm_visible_enable  char(1)      = 'E',
    @dc_usuario_creo    varchar(50)  = NULL,
    @dc_usuario_modif   varchar(50)  = NULL,
    @dm_vigente         char(1)      = 'S'
AS
BEGIN
    SET NOCOUNT ON;
    IF @dc_tipo_objeto = 0 SET @dc_tipo_objeto = NULL;

    IF ISNULL(@dc_transaccion, 0) = 0
        INSERT dbo.tb_transaccion (dc_sistema, dg_transaccion, dc_tipo_objeto, dm_normal_especial,
                                   dg_opcion_sistema, dg_opcion_modulo, dm_visible_enable,
                                   dm_vigente, dc_usuario_creo)
        VALUES (@dc_sistema, @dg_transaccion, @dc_tipo_objeto, ISNULL(@dm_normal_especial, 'N'),
                @dg_opcion_sistema, @dg_opcion_modulo, ISNULL(@dm_visible_enable, 'E'),
                ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
    ELSE
        UPDATE dbo.tb_transaccion
           SET dc_sistema         = @dc_sistema,
               dg_transaccion     = @dg_transaccion,
               dc_tipo_objeto     = @dc_tipo_objeto,
               dm_normal_especial = ISNULL(@dm_normal_especial, dm_normal_especial),
               dg_opcion_sistema  = @dg_opcion_sistema,
               dg_opcion_modulo   = @dg_opcion_modulo,
               dm_visible_enable  = ISNULL(@dm_visible_enable, dm_visible_enable),
               dm_vigente         = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion    = SYSDATETIME(),
               dc_usuario_modif   = @dc_usuario_modif
         WHERE dc_transaccion = @dc_transaccion;
END
GO

/* =====================================================================
   PERFILES Y PERMISOS (perfil <-> transaccion)
   ===================================================================== */

-- ClsSistema.spc_perfil (SqlHelper, POSICIONAL)
CREATE OR ALTER PROCEDURE dbo.spc_perfil
    @dc_sistema int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT p.dc_perfil, p.dg_perfil, p.dc_sistema, s.dg_sistema,
           p.dm_vigente, p.df_creacion, p.dc_usuario_creo
    FROM dbo.tb_perfil p
    JOIN dbo.tb_sistema s ON s.dc_sistema = p.dc_sistema
    WHERE ISNULL(@dc_sistema, 0) = 0 OR p.dc_sistema = @dc_sistema
    ORDER BY p.dg_perfil;
END
GO

-- ClsSistema.spi_perfil (SqlHelper, POSICIONAL, 7 valores). NULL/0 = alta.
CREATE OR ALTER PROCEDURE dbo.spi_perfil
    @dc_perfil        int          = NULL,
    @dc_sistema       int,
    @dg_perfil        varchar(100),
    @dc_usuario_creo  varchar(50)  = NULL,
    @dc_usuario_modif varchar(50)  = NULL,
    @dm_vigente       char(1)      = 'S',
    @dg_resultado     varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF ISNULL(@dc_perfil, 0) = 0
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.tb_perfil WHERE dc_sistema = @dc_sistema AND dg_perfil = @dg_perfil)
        BEGIN
            SET @dg_resultado = 'The profile already exists for this system.';
            RETURN;
        END
        INSERT dbo.tb_perfil (dc_sistema, dg_perfil, dm_vigente, dc_usuario_creo)
        VALUES (@dc_sistema, @dg_perfil, ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
    END
    ELSE
        UPDATE dbo.tb_perfil
           SET dg_perfil = @dg_perfil, dm_vigente = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
         WHERE dc_perfil = @dc_perfil;
END
GO

-- ClsSistema.agrega_perfil_sistema (EntLib). @dc_perfil es solo OUTPUT:
-- si el nombre ya existe en el sistema se actualiza; si no, se crea.
CREATE OR ALTER PROCEDURE dbo.xspi_perfil_sistema
    @dc_perfil        int          = NULL OUTPUT,
    @dc_subsistema    int,
    @dg_perfil        varchar(100),
    @dc_usuario_creo  varchar(50)  = NULL,
    @dc_usuario_modif varchar(50)  = NULL,
    @dm_vigente       char(1)      = 'S',
    @dg_resultado     varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF LTRIM(RTRIM(ISNULL(@dg_perfil, ''))) = ''
    BEGIN
        SET @dg_resultado = 'Profile name is required.';
        RETURN;
    END

    SELECT @dc_perfil = dc_perfil FROM dbo.tb_perfil
    WHERE dc_sistema = @dc_subsistema AND dg_perfil = @dg_perfil;

    IF @dc_perfil IS NULL
    BEGIN
        INSERT dbo.tb_perfil (dc_sistema, dg_perfil, dm_vigente, dc_usuario_creo)
        VALUES (@dc_subsistema, @dg_perfil, ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
        SET @dc_perfil = SCOPE_IDENTITY();
    END
    ELSE
        UPDATE dbo.tb_perfil
           SET dm_vigente = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
         WHERE dc_perfil = @dc_perfil;
END
GO

-- ClsSistema.consulta_transacciones_de_perfil -> grilla de XSecProfile2
CREATE OR ALTER PROCEDURE dbo.xspc_transaccion_perfil_sistema
    @dc_subsistema int,
    @dc_perfil     int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema,
           t.dm_normal_especial, t.dm_visible_enable, pt.dm_vigente
    FROM dbo.tb_perfil_transaccion pt
    JOIN dbo.tb_transaccion t ON t.dc_transaccion = pt.dc_transaccion
    WHERE pt.dc_perfil = @dc_perfil AND t.dc_sistema = @dc_subsistema
    ORDER BY t.dc_transaccion;
END
GO

-- ClsSistema.agregar_transaccion_de_perfil
CREATE OR ALTER PROCEDURE dbo.xspi_transaccion_perfil_sistema
    @dc_perfil      int,
    @dc_subsistema  int,
    @dc_transaccion int,
    @dg_resultado   varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF NOT EXISTS (SELECT 1 FROM dbo.tb_transaccion WHERE dc_transaccion = @dc_transaccion AND dc_sistema = @dc_subsistema)
       OR NOT EXISTS (SELECT 1 FROM dbo.tb_perfil WHERE dc_perfil = @dc_perfil AND dc_sistema = @dc_subsistema)
    BEGIN
        SET @dg_resultado = 'Profile and transaction must belong to the same system.';
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM dbo.tb_perfil_transaccion WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion)
        UPDATE dbo.tb_perfil_transaccion SET dm_vigente = 'S', df_modificacion = SYSDATETIME()
        WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion;
    ELSE
        INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dm_vigente)
        VALUES (@dc_perfil, @dc_transaccion, 'S');
END
GO

-- ClsSistema.eliminar_transaccion_de_perfil
CREATE OR ALTER PROCEDURE dbo.xspd_transaccion_perfil_sistema
    @dc_perfil      int,
    @dc_subsistema  int,
    @dc_transaccion int,
    @dg_resultado   varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';
    DELETE dbo.tb_perfil_transaccion
    WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion;
    IF @@ROWCOUNT = 0
        SET @dg_resultado = 'The transaction was not assigned to the profile.';
END
GO

-- ClsSistema.spc_transacciones_perfil_full (SqlHelper, POSICIONAL)
-- Todas las transacciones del sistema con columna Selected (1/0): XSecProfile_Transaction.
CREATE OR ALTER PROCEDURE dbo.spc_transacciones_perfil_full
    @dc_perfil  int,
    @dc_sistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT CASE WHEN pt.dc_transaccion IS NOT NULL AND pt.dm_vigente = 'S' THEN 1 ELSE 0 END AS Selected,
           t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema
    FROM dbo.tb_transaccion t
    LEFT JOIN dbo.tb_perfil_transaccion pt
           ON pt.dc_transaccion = t.dc_transaccion AND pt.dc_perfil = @dc_perfil
    WHERE t.dc_sistema = @dc_sistema AND t.dm_vigente = 'S'
    ORDER BY t.dc_transaccion;
END
GO

-- ClsSistema.spi_transaccion_perfil (SqlHelper, POSICIONAL)
-- @dm_Selected 'S' = asignar, 'N' = quitar.
CREATE OR ALTER PROCEDURE dbo.spi_transaccion_perfil
    @dc_transaccion   int,
    @dc_perfil        int,
    @dc_usuario_creo  varchar(50) = NULL,
    @dc_usuario_modif varchar(50) = NULL,
    @dm_Selected      char(1)     = 'S'
AS
BEGIN
    SET NOCOUNT ON;
    IF @dm_Selected = 'S'
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.tb_perfil_transaccion WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion)
            UPDATE dbo.tb_perfil_transaccion
               SET dm_vigente = 'S', df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
             WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion;
        ELSE
            INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dm_vigente, dc_usuario_creo)
            VALUES (@dc_perfil, @dc_transaccion, 'S', @dc_usuario_creo);
    END
    ELSE
        DELETE dbo.tb_perfil_transaccion
        WHERE dc_perfil = @dc_perfil AND dc_transaccion = @dc_transaccion;

    SELECT 'OK' AS dg_resultado;   -- se invoca con ExecuteDataset
END
GO

-- ClsSistema.spc_transaccion_sistema_perfil (SqlHelper, POSICIONAL)
-- Transacciones asignadas a un perfil (filtro de texto opcional).
CREATE OR ALTER PROCEDURE dbo.spc_transaccion_sistema_perfil
    @dc_perfil      int,
    @dc_sistema     int,
    @dg_transaccion varchar(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT p.dc_sistema, s.dg_sistema, p.dc_perfil, p.dg_perfil,
           t.dc_transaccion, t.dg_transaccion
    FROM dbo.tb_perfil_transaccion pt
    JOIN dbo.tb_perfil p      ON p.dc_perfil = pt.dc_perfil
    JOIN dbo.tb_transaccion t ON t.dc_transaccion = pt.dc_transaccion
    JOIN dbo.tb_sistema s     ON s.dc_sistema = p.dc_sistema
    WHERE pt.dc_perfil = @dc_perfil
      AND (ISNULL(@dc_sistema, 0) = 0 OR p.dc_sistema = @dc_sistema)
      AND pt.dm_vigente = 'S'
      AND (@dg_transaccion IS NULL OR t.dg_transaccion LIKE '%' + @dg_transaccion + '%')
    ORDER BY t.dc_transaccion;
END
GO

/* =====================================================================
   USUARIOS
   ===================================================================== */

-- ClsSistema.consulta_usuario / consulta_usuarios_msc (EntLib, @dc_usuario)
-- ClsSistema.spc_usuario y ucBusqueda_* (SqlHelper, POSICIONAL; el codigo lo nombra @dg_usuario)
-- '' o NULL = todos. Con valor: coincidencia exacta de codigo primero, luego busqueda por texto.
CREATE OR ALTER PROCEDURE dbo.spc_usuario
    @dc_usuario varchar(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.dc_usuario, u.dg_usuario, u.dg_usuario_email, u.dg_password,
           u.dc_agencia, ISNULL(a.dg_agencia, u.dg_agencia) AS dg_agencia,
           u.dg_departamento, u.id_activacion, u.dm_vigente,
           u.df_creacion, u.dc_usuario_creo
    FROM dbo.tb_usuario u
    LEFT JOIN dbo.tb_agencia a ON a.dc_agencia = u.dc_agencia
    WHERE @dc_usuario IS NULL OR @dc_usuario = ''
       OR u.dc_usuario = @dc_usuario
       OR u.dc_usuario LIKE @dc_usuario + '%'
       OR u.dg_usuario LIKE '%' + @dc_usuario + '%'
    ORDER BY CASE WHEN u.dc_usuario = @dc_usuario THEN 0 ELSE 1 END, u.dg_usuario;
END
GO

-- ClsSistema.graba_datos_usuario (alta/modificacion de usuario)
CREATE OR ALTER PROCEDURE dbo.spi_usuario
    @dc_usuario       varchar(50),
    @dg_usuario       varchar(150),
    @dg_usuario_email varchar(150) = NULL,
    @dg_agencia       varchar(100) = NULL,
    @dg_departamento  varchar(100) = NULL,
    @dc_usuario_creo  varchar(50)  = NULL,
    @dc_usuario_modif varchar(50)  = NULL,
    @dm_vigente       char(1)      = 'S',
    @dg_resultado     varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF LTRIM(RTRIM(ISNULL(@dc_usuario, ''))) = '' OR LTRIM(RTRIM(ISNULL(@dg_usuario, ''))) = ''
    BEGIN
        SET @dg_resultado = 'User code and name are required.';
        RETURN;
    END
    IF @dg_usuario_email IS NOT NULL AND @dg_usuario_email <> '' AND @dg_usuario_email NOT LIKE '%_@_%._%'
    BEGIN
        SET @dg_resultado = 'Invalid e-mail address.';
        RETURN;
    END

    -- La pantalla manda la agencia como texto: se acepta codigo, sigla o nombre.
    DECLARE @dc_agencia int =
        (SELECT TOP (1) dc_agencia FROM dbo.tb_agencia
         WHERE CAST(dc_agencia AS varchar(10)) = @dg_agencia OR dg_sigla = @dg_agencia OR dg_agencia = @dg_agencia);

    IF EXISTS (SELECT 1 FROM dbo.tb_usuario WHERE dc_usuario = @dc_usuario)
        UPDATE dbo.tb_usuario
           SET dg_usuario = @dg_usuario, dg_usuario_email = @dg_usuario_email,
               dc_agencia = ISNULL(@dc_agencia, dc_agencia), dg_agencia = @dg_agencia,
               dg_departamento = @dg_departamento, dm_vigente = ISNULL(@dm_vigente, dm_vigente),
               df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
         WHERE dc_usuario = @dc_usuario;
    ELSE
        INSERT dbo.tb_usuario (dc_usuario, dg_usuario, dg_usuario_email, dc_agencia, dg_agencia,
                               dg_departamento, dm_vigente, dc_usuario_creo)
        VALUES (@dc_usuario, @dg_usuario, @dg_usuario_email, @dc_agencia, @dg_agencia,
                @dg_departamento, ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES (ISNULL(ISNULL(@dc_usuario_modif, @dc_usuario_creo), SUSER_SNAME()), 'GRABA', 'USUARIO', @dc_usuario);
END
GO

-- ClsSistema.spu_usuario_password. Recibe la clave YA cifrada por MSC.Encrypter.
CREATE OR ALTER PROCEDURE dbo.spu_usuario_password
    @dc_usuario  varchar(50),
    @dg_password varchar(500)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE dbo.tb_usuario
       SET dg_password = @dg_password, df_modificacion = SYSDATETIME()
     WHERE dc_usuario = @dc_usuario;

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES (@dc_usuario, 'CAMBIO_CLAVE', 'USUARIO', @dc_usuario);
END
GO

-- ClsSistema.spc_envia_mail_password.
-- HALLAZGO DE SEGURIDAD (se reproduce a proposito): la pantalla envia la clave
-- EN TEXTO PLANO para mandarla por correo. Aqui solo se encola en tb_mail_pendiente.
CREATE OR ALTER PROCEDURE dbo.spc_envia_mail_password
    @dc_usuario  varchar(50),
    @dg_password varchar(500)
AS
BEGIN
    SET NOCOUNT ON;
    INSERT dbo.tb_mail_pendiente (dg_destinatario, dg_asunto, dg_cuerpo)
    SELECT dg_usuario_email,
           'Security.NET - access password',
           'Dear ' + dg_usuario + ', your password is: ' + @dg_password
    FROM dbo.tb_usuario
    WHERE dc_usuario = @dc_usuario AND dg_usuario_email IS NOT NULL;
END
GO

-- ClsSistema.spc_usuario_active_directory_import.
-- Simulacion: sincroniza tb_usuario_ad_staging (que hace de Active Directory) -> tb_usuario.
CREATE OR ALTER PROCEDURE dbo.spc_usuario_active_directory_import
AS
BEGIN
    SET NOCOUNT ON;
    MERGE dbo.tb_usuario AS u
    USING dbo.tb_usuario_ad_staging AS ad ON ad.dc_usuario = u.dc_usuario
    WHEN MATCHED THEN
        UPDATE SET dg_usuario = ad.dg_usuario, dg_usuario_email = ad.dg_usuario_email,
                   dg_departamento = ad.dg_departamento, dg_agencia = ad.dg_agencia,
                   df_modificacion = SYSDATETIME(), dc_usuario_modif = 'AD_IMPORT'
    WHEN NOT MATCHED BY TARGET THEN
        INSERT (dc_usuario, dg_usuario, dg_usuario_email, dg_departamento, dg_agencia, dm_vigente, dc_usuario_creo)
        VALUES (ad.dc_usuario, ad.dg_usuario, ad.dg_usuario_email, ad.dg_departamento, ad.dg_agencia, 'S', 'AD_IMPORT');

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES ('AD_IMPORT', 'IMPORTA', 'USUARIO', CONCAT(@@ROWCOUNT, ' users synchronized'));
END
GO

-- ClsSistema.asigna_sistema_a_usuario
CREATE OR ALTER PROCEDURE dbo.spi_usuario_sistema
    @dc_usuario       varchar(50),
    @dc_sistema       int,
    @dc_usuario_creo  varchar(50)  = NULL,
    @dc_usuario_modif varchar(50)  = NULL,
    @dm_vigente       char(1)      = 'S',
    @dg_resultado     varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @dg_resultado = '';

    IF NOT EXISTS (SELECT 1 FROM dbo.tb_usuario WHERE dc_usuario = @dc_usuario)
    BEGIN
        SET @dg_resultado = 'User does not exist.';
        RETURN;
    END

    IF EXISTS (SELECT 1 FROM dbo.tb_usuario_sistema WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema)
        UPDATE dbo.tb_usuario_sistema
           SET dm_vigente = ISNULL(@dm_vigente, dm_vigente), df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
         WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema;
    ELSE
        INSERT dbo.tb_usuario_sistema (dc_usuario, dc_sistema, dm_vigente, dc_usuario_creo)
        VALUES (@dc_usuario, @dc_sistema, ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);
END
GO

-- ClsSistema.consulta_subsistemas_de_usuario (XSecUser, XSecProfile_Transaction, XSecAssign)
CREATE OR ALTER PROCEDURE dbo.spc_sistemas_usuario
    @dc_usuario    varchar(50),
    @dc_subsistema int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT us.dc_usuario, us.dc_sistema, s.dg_sistema,
           s.dg_sistema AS dg_subsistema, us.dm_vigente
    FROM dbo.tb_usuario_sistema us
    JOIN dbo.tb_sistema s ON s.dc_sistema = us.dc_sistema
    WHERE us.dc_usuario = @dc_usuario
      AND (ISNULL(@dc_subsistema, 0) = 0 OR us.dc_sistema = @dc_subsistema)
    ORDER BY s.dg_sistema;
END
GO

-- ClsSistema.usuarios_sistema (EntLib, solo @dc_usuario)
-- ClsSistema.spc_usuario_sistema (SqlHelper, POSICIONAL, @dc_usuario + @dc_sistema)
-- Grilla de XSecUser: sistemas y perfiles asignados al usuario.
CREATE OR ALTER PROCEDURE dbo.spc_usuario_sistema
    @dc_usuario varchar(50),
    @dc_sistema int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT usp.dc_usuario, usp.dc_sistema, s.dg_sistema,
           usp.dc_perfil, p.dg_perfil, usp.dm_vigente, usp.df_creacion
    FROM dbo.tb_usuario_sistema_perfil usp
    JOIN dbo.tb_sistema s ON s.dc_sistema = usp.dc_sistema
    JOIN dbo.tb_perfil  p ON p.dc_perfil  = usp.dc_perfil
    WHERE usp.dc_usuario = @dc_usuario
      AND (ISNULL(@dc_sistema, 0) = 0 OR usp.dc_sistema = @dc_sistema)
    ORDER BY s.dg_sistema, p.dg_perfil;
END
GO

-- ClsSistema.spi_usuario_sistema_perfil (SqlHelper, POSICIONAL, 8 valores)
-- El codigo lee .Tables(0).Rows(0).Item(0): siempre devuelve 1 fila con el mensaje.
CREATE OR ALTER PROCEDURE dbo.spi_usuario_sistema_perfil
    @dc_usuario       varchar(50),
    @dc_sistema       int,
    @dc_perfil        int,
    @df_creacion      varchar(30) = NULL,   -- se ignora: la fecha la pone el servidor
    @dc_usuario_creo  varchar(50) = NULL,
    @df_modificacion  varchar(30) = NULL,   -- idem
    @dc_usuario_modif varchar(50) = NULL,
    @dm_vigente       char(1)     = 'S'
AS
BEGIN
    SET NOCOUNT ON;

    IF NOT EXISTS (SELECT 1 FROM dbo.tb_perfil WHERE dc_perfil = @dc_perfil AND dc_sistema = @dc_sistema)
    BEGIN
        SELECT 'The profile does not belong to the selected system.' AS dg_resultado;
        RETURN;
    END

    BEGIN TRAN;
        IF NOT EXISTS (SELECT 1 FROM dbo.tb_usuario_sistema WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema)
            INSERT dbo.tb_usuario_sistema (dc_usuario, dc_sistema, dm_vigente, dc_usuario_creo)
            VALUES (@dc_usuario, @dc_sistema, 'S', @dc_usuario_creo);

        IF EXISTS (SELECT 1 FROM dbo.tb_usuario_sistema_perfil
                   WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema AND dc_perfil = @dc_perfil)
            UPDATE dbo.tb_usuario_sistema_perfil
               SET dm_vigente = ISNULL(@dm_vigente, dm_vigente), df_modificacion = SYSDATETIME(), dc_usuario_modif = @dc_usuario_modif
             WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema AND dc_perfil = @dc_perfil;
        ELSE
            INSERT dbo.tb_usuario_sistema_perfil (dc_usuario, dc_sistema, dc_perfil, dm_vigente, dc_usuario_creo)
            VALUES (@dc_usuario, @dc_sistema, @dc_perfil, ISNULL(@dm_vigente, 'S'), @dc_usuario_creo);

        INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
        VALUES (ISNULL(@dc_usuario_creo, SUSER_SNAME()), 'ASIGNA_PERFIL', 'USUARIO',
                CONCAT(@dc_usuario, ' -> sistema ', @dc_sistema, ' / perfil ', @dc_perfil));
    COMMIT;

    SELECT 'OK' AS dg_resultado;
END
GO

-- ClsSistema.spd_usuario_sistema_perfil (SqlHelper, POSICIONAL)
CREATE OR ALTER PROCEDURE dbo.spd_usuario_sistema_perfil
    @dc_usuario varchar(50),
    @dc_sistema int,
    @dc_perfil  int
AS
BEGIN
    SET NOCOUNT ON;
    DELETE dbo.tb_usuario_sistema_perfil
    WHERE dc_usuario = @dc_usuario AND dc_sistema = @dc_sistema AND dc_perfil = @dc_perfil;

    INSERT dbo.tb_auditoria (dc_usuario, dg_accion, dg_objeto, dg_detalle)
    VALUES (SUSER_SNAME(), 'QUITA_PERFIL', 'USUARIO',
            CONCAT(@dc_usuario, ' -> sistema ', @dc_sistema, ' / perfil ', @dc_perfil));
END
GO

-- ClsSistema.spc_usuario_SISTEMA_perfil (SqlHelper, POSICIONAL)
-- Perfiles del usuario en un sistema con sus transacciones.
CREATE OR ALTER PROCEDURE dbo.spc_usuario_SISTEMA_perfil
    @dc_usuario varchar(50),
    @dc_sistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT usp.dc_usuario, usp.dc_sistema, p.dc_perfil, p.dg_perfil,
           t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema
    FROM dbo.tb_usuario_sistema_perfil usp
    JOIN dbo.tb_perfil p                    ON p.dc_perfil = usp.dc_perfil
    LEFT JOIN dbo.tb_perfil_transaccion pt  ON pt.dc_perfil = p.dc_perfil AND pt.dm_vigente = 'S'
    LEFT JOIN dbo.tb_transaccion t          ON t.dc_transaccion = pt.dc_transaccion
    WHERE usp.dc_usuario = @dc_usuario AND usp.dc_sistema = @dc_sistema AND usp.dm_vigente = 'S'
    ORDER BY p.dg_perfil, t.dc_transaccion;
END
GO

-- ClsSistema.spc_sistema_perfil_by_departament (SqlHelper, POSICIONAL)
-- Sistemas/perfiles que ya usan otras personas del mismo departamento ("perfiles sugeridos").
CREATE OR ALTER PROCEDURE dbo.spc_sistema_perfil_by_departament
    @DG_DEPARTAMENT varchar(100)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT usp.dc_sistema, s.dg_sistema, usp.dc_perfil, p.dg_perfil,
           COUNT(DISTINCT usp.dc_usuario) AS dn_usuarios
    FROM dbo.tb_usuario u
    JOIN dbo.tb_usuario_sistema_perfil usp ON usp.dc_usuario = u.dc_usuario AND usp.dm_vigente = 'S'
    JOIN dbo.tb_sistema s ON s.dc_sistema = usp.dc_sistema
    JOIN dbo.tb_perfil  p ON p.dc_perfil  = usp.dc_perfil
    WHERE u.dg_departamento = @DG_DEPARTAMENT
    GROUP BY usp.dc_sistema, s.dg_sistema, usp.dc_perfil, p.dg_perfil
    ORDER BY dn_usuarios DESC, s.dg_sistema;
END
GO

-- ClsSistema.consulta_perfil_usuario: transacciones habilitadas del usuario en un sistema.
-- Es lo que alimenta Habilita_Opcion ("{sistema}T{transaccion};...").
CREATE OR ALTER PROCEDURE dbo.xspc_perfil_usuario
    @dc_usuario    varchar(50),
    @dc_subsistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT DISTINCT p.dc_perfil, p.dg_perfil, t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema
    FROM dbo.tb_usuario_sistema_perfil usp
    JOIN dbo.tb_perfil p              ON p.dc_perfil = usp.dc_perfil AND p.dm_vigente = 'S'
    JOIN dbo.tb_perfil_transaccion pt ON pt.dc_perfil = p.dc_perfil AND pt.dm_vigente = 'S'
    JOIN dbo.tb_transaccion t         ON t.dc_transaccion = pt.dc_transaccion AND t.dm_vigente = 'S'
    WHERE usp.dc_usuario = @dc_usuario AND usp.dc_sistema = @dc_subsistema AND usp.dm_vigente = 'S';
END
GO

/* =====================================================================
   AUDITORIA
   ===================================================================== */

-- ClsSistema.consulta_auditoria_usuario -> XGeneralLogAudit ('' = todos)
CREATE OR ALTER PROCEDURE dbo.spc_usuario_auditoria
    @dc_usuario varchar(50) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT a.id_auditoria, a.dc_usuario, u.dg_usuario, a.df_evento,
           a.dg_accion, a.dg_objeto, a.dg_detalle, a.dg_equipo
    FROM dbo.tb_auditoria a
    LEFT JOIN dbo.tb_usuario u ON u.dc_usuario = a.dc_usuario
    WHERE @dc_usuario IS NULL OR @dc_usuario = '' OR a.dc_usuario = @dc_usuario
    ORDER BY a.df_evento DESC;
END
GO

/* =====================================================================
   AGREGADOS PARA HABILITAR VISTAS OCULTAS (no estaban en el codigo activo)
   XSecUserConsulting y XSecUnblockRecord llamaban, en codigo comentado,
   a ClsSistema.consulta_info_usuarios_sistema y consulta_usuarios_sistema,
   que no existian. Se agregan ambos metodos y estos dos SPs.
   ===================================================================== */

-- XSecUserConsulting: usuarios del sistema con su perfil (0 = todos los sistemas).
CREATE OR ALTER PROCEDURE dbo.spc_info_usuarios_sistema
    @dc_subsistema int          = NULL,
    @dg_resultado  varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT ISNULL(a.dg_agencia, u.dg_agencia) AS dg_agencia,
           s.dg_sistema, p.dg_perfil,
           u.dc_usuario, u.dg_usuario, u.dg_usuario_email,
           usp.df_creacion, usp.dm_vigente
    FROM dbo.tb_usuario_sistema_perfil usp
    JOIN dbo.tb_usuario u      ON u.dc_usuario = usp.dc_usuario
    JOIN dbo.tb_perfil  p      ON p.dc_perfil  = usp.dc_perfil
    JOIN dbo.tb_sistema s      ON s.dc_sistema = usp.dc_sistema
    LEFT JOIN dbo.tb_agencia a ON a.dc_agencia = u.dc_agencia
    WHERE ISNULL(@dc_subsistema, 0) = 0 OR usp.dc_sistema = @dc_subsistema
    ORDER BY u.dg_usuario, s.dg_sistema;

    SET @dg_resultado = CASE WHEN @@ROWCOUNT = 0 THEN 'There are no users for this system.' ELSE '' END;
END
GO

-- XSecUnblockRecord (combo de usuarios): usuarios del sistema MAS los que tienen
-- registros bloqueados, para poder liberar bloqueos de cualquier usuario.
CREATE OR ALTER PROCEDURE dbo.spc_usuarios_sistema
    @dc_subsistema int          = NULL,
    @dg_resultado  varchar(255) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT u.dc_usuario, u.dg_usuario
    FROM dbo.tb_usuario u
    WHERE EXISTS (SELECT 1 FROM dbo.tb_usuario_sistema us
                  WHERE us.dc_usuario = u.dc_usuario
                    AND (ISNULL(@dc_subsistema, 0) = 0 OR us.dc_sistema = @dc_subsistema))
       OR EXISTS (SELECT 1 FROM dbo.tb_bloqueo_registro b WHERE b.dc_usuario = u.dc_usuario)
    ORDER BY u.dg_usuario;

    SET @dg_resultado = '';
END
GO
