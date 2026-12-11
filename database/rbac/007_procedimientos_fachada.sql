/* =====================================================================
   MSC RBAC · 007 · Procedimientos fachada (T-23, CP-16)
   Las aplicaciones satélite siguen llamando a los mismos procedimientos,
   con los mismos parámetros y las mismas columnas, pero ahora leen los
   permisos desde rbac.permiso_efectivo (lo que calcula el RBAC) en vez de
   dbo.tb_usuario_sistema_perfil (lo que se editaba a mano en el legado).

   Las versiones originales quedan en el esquema "legado" para:
     - la prueba de regresión (database/pruebas/regresion_fachada.sql)
     - volver atrás si algo falla en producción (rollback).
   ===================================================================== */
USE SecurityNetDemo;
GO
IF SCHEMA_ID(N'legado') IS NULL EXEC (N'CREATE SCHEMA legado');
GO

/* ---------- Copias exactas de los originales (02_procedimientos.sql) ---------- */

CREATE OR ALTER PROCEDURE legado.xspc_perfil_usuario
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

CREATE OR ALTER PROCEDURE legado.spc_usuario_SISTEMA_perfil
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

CREATE OR ALTER PROCEDURE legado.spc_sistemas_usuario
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

/* ---------- Fachadas: mismo nombre, parámetros y columnas; leen del RBAC ---------- */

-- ClsSistema.consulta_perfil_usuario: alimenta Habilita_Opcion (menús de cada aplicación).
CREATE OR ALTER PROCEDURE dbo.xspc_perfil_usuario
    @dc_usuario    varchar(50),
    @dc_subsistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT DISTINCT p.dc_perfil, p.dg_perfil, t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema
    FROM rbac.permiso_efectivo pe
    JOIN dbo.tb_perfil p              ON p.dc_perfil = pe.dc_perfil AND p.dm_vigente = 'S'
    JOIN dbo.tb_perfil_transaccion pt ON pt.dc_perfil = p.dc_perfil AND pt.dm_vigente = 'S'
    JOIN dbo.tb_transaccion t         ON t.dc_transaccion = pt.dc_transaccion AND t.dm_vigente = 'S'
    WHERE pe.dc_usuario = @dc_usuario AND pe.dc_sistema = @dc_subsistema;
END
GO

-- ClsSistema.spc_usuario_SISTEMA_perfil: perfiles del usuario en un sistema con sus transacciones.
CREATE OR ALTER PROCEDURE dbo.spc_usuario_SISTEMA_perfil
    @dc_usuario varchar(50),
    @dc_sistema int
AS
BEGIN
    SET NOCOUNT ON;
    SELECT pe.dc_usuario, pe.dc_sistema, p.dc_perfil, p.dg_perfil,
           t.dc_transaccion, t.dg_transaccion, t.dg_opcion_sistema
    FROM rbac.permiso_efectivo pe
    JOIN dbo.tb_perfil p                    ON p.dc_perfil = pe.dc_perfil
    LEFT JOIN dbo.tb_perfil_transaccion pt  ON pt.dc_perfil = p.dc_perfil AND pt.dm_vigente = 'S'
    LEFT JOIN dbo.tb_transaccion t          ON t.dc_transaccion = pt.dc_transaccion
    WHERE pe.dc_usuario = @dc_usuario AND pe.dc_sistema = @dc_sistema
    ORDER BY p.dg_perfil, t.dc_transaccion;
END
GO

-- ClsSistema.consulta_subsistemas_de_usuario: a qué aplicaciones puede entrar el usuario.
-- Un sistema aparece si el usuario tiene al menos un perfil vigente en él.
CREATE OR ALTER PROCEDURE dbo.spc_sistemas_usuario
    @dc_usuario    varchar(50),
    @dc_subsistema int = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT x.dc_usuario, x.dc_sistema, s.dg_sistema,
           s.dg_sistema AS dg_subsistema, CAST('S' AS char(1)) AS dm_vigente
    FROM (SELECT DISTINCT dc_usuario, dc_sistema
          FROM rbac.permiso_efectivo
          WHERE dc_usuario = @dc_usuario
            AND (ISNULL(@dc_subsistema, 0) = 0 OR dc_sistema = @dc_subsistema)) x
    JOIN dbo.tb_sistema s ON s.dc_sistema = x.dc_sistema
    ORDER BY s.dg_sistema;
END
GO
