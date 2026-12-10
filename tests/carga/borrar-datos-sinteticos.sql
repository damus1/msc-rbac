/* Quita los datos sintéticos de la prueba de carga (tests/carga/datos-sinteticos.sql). */
USE SecurityNetDemo;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DELETE rbac.permiso_efectivo WHERE dc_usuario LIKE 'sint%';
DELETE rbac.colaborador      WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_usuario        WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_perfil         WHERE dc_sistema BETWEEN 101 AND 134;
DELETE dbo.tb_sistema        WHERE dc_sistema BETWEEN 101 AND 134;
COMMIT;
GO
