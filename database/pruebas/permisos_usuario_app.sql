/* =====================================================================
   MSC RBAC · Prueba de regresión: permisos mínimos del usuario de la API (RI-06, CP-38)
   Se ejecuta en la Windows 1 después del despliegue, con una cuenta de administración:
       cd C:\msc-rbac\codigo\tests\carga
       .\ejecutar-sql.ps1 ..\..\database\pruebas\permisos_usuario_app.sql
   Se hace pasar por msc_rbac_app (EXECUTE AS) y comprueba lo que puede y lo que NO puede hacer.
   No cambia datos: todo lo que intenta se deshace o lo rechaza SQL Server.
   ===================================================================== */
USE SecurityNetDemo;
SET NOCOUNT ON;

IF USER_ID(N'msc_rbac_app') IS NULL
BEGIN
    RAISERROR(N'FALLA: no existe el usuario msc_rbac_app (ejecute 3-desplegar-api.ps1 -Instancia api1).', 16, 1);
    RETURN;
END

DECLARE @resultado TABLE (prueba nvarchar(120), esperado nvarchar(20), obtenido nvarchar(20));
DECLARE @ok bit;

EXECUTE AS USER = N'msc_rbac_app';

-- Lo que la API necesita: leer, escribir (en una transacción que se deshace) y ejecutar procedimientos.
BEGIN TRY
    DECLARE @n int = (SELECT COUNT(*) FROM rbac.colaborador);
    SET @ok = 1;
END TRY BEGIN CATCH SET @ok = 0; END CATCH
INSERT @resultado VALUES (N'Leer rbac.colaborador', N'permitido', IIF(@ok = 1, N'permitido', N'rechazado'));

BEGIN TRY
    BEGIN TRAN;
    EXEC (N'UPDATE rbac.colaborador SET estado = estado WHERE 1 = 0;');
    ROLLBACK;
    SET @ok = 1;
END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @ok = 0; END CATCH
INSERT @resultado VALUES (N'Modificar rbac.colaborador', N'permitido', IIF(@ok = 1, N'permitido', N'rechazado'));

SET @ok = IIF(HAS_PERMS_BY_NAME(N'rbac.recalcular_permisos', N'OBJECT', N'EXECUTE') = 1, 1, 0);
INSERT @resultado VALUES (N'Ejecutar rbac.recalcular_permisos', N'permitido', IIF(@ok = 1, N'permitido', N'rechazado'));

-- Lo que NO debe poder hacer.
BEGIN TRY
    EXEC (N'CREATE TABLE rbac.prueba_permisos (id int);');
    EXEC (N'DROP TABLE rbac.prueba_permisos;');
    SET @ok = 1;
END TRY BEGIN CATCH SET @ok = 0; END CATCH
INSERT @resultado VALUES (N'Crear o borrar tablas', N'rechazado', IIF(@ok = 1, N'permitido', N'rechazado'));

-- SQL Server rechaza al compilar cualquier UPDATE sobre una tabla ledger: se ejecuta como SQL dinámico para que el
-- error ocurra en un ámbito interno y TRY/CATCH lo capture.
BEGIN TRY
    BEGIN TRAN;
    EXEC (N'UPDATE rbac.evento_auditoria SET tipo_evento = tipo_evento WHERE 1 = 0;');
    ROLLBACK;
    SET @ok = 1;
END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; SET @ok = 0; END CATCH
INSERT @resultado VALUES (N'Modificar la bitácora', N'rechazado', IIF(@ok = 1, N'permitido', N'rechazado'));

SET @ok = IIF(HAS_PERMS_BY_NAME(N'rbac.evento_auditoria', N'OBJECT', N'DELETE') = 1, 1, 0);
INSERT @resultado VALUES (N'Borrar eventos de la bitácora', N'rechazado', IIF(@ok = 1, N'permitido', N'rechazado'));

SET @ok = IIF(IS_SRVROLEMEMBER(N'sysadmin') = 1 OR IS_MEMBER(N'db_owner') = 1, 1, 0);
INSERT @resultado VALUES (N'Ser sysadmin o db_owner', N'rechazado', IIF(@ok = 1, N'permitido', N'rechazado'));

SET @ok = IIF(HAS_DBACCESS(N'CorpDemo') = 1, 1, 0);
INSERT @resultado VALUES (N'Entrar a otra base (CorpDemo)', N'rechazado', IIF(@ok = 1, N'permitido', N'rechazado'));

REVERT;

SELECT prueba, esperado, obtenido, IIF(esperado = obtenido, N'OK', N'FALLA') AS estado FROM @resultado;

IF EXISTS (SELECT 1 FROM @resultado WHERE esperado <> obtenido)
    RAISERROR(N'FALLA: el usuario de la API no tiene los permisos esperados.', 16, 1);
ELSE
    PRINT N'OK: msc_rbac_app tiene solo los permisos que la API necesita.';
