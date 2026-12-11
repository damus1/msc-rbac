/* Quita los datos sintéticos de la prueba de carga (tests/carga/datos-sinteticos.sql). */
USE SecurityNetDemo;
SET XACT_ABORT ON;
BEGIN TRANSACTION;
-- RD-04 asigna y quita perfiles a los colaboradores sintéticos por la API: esas asignaciones y sus avisos a Redis
-- se borran antes que los colaboradores. Los eventos de la bitácora (rbac.evento_auditoria) quedan: es una tabla
-- ledger de solo agregar, a propósito.
DELETE rbac.asignacion_perfil WHERE id_colaborador IN (SELECT id_colaborador FROM rbac.colaborador WHERE dc_usuario LIKE 'sint%');
DELETE rbac.cambio_pendiente  WHERE dc_usuario LIKE 'sint%';
DELETE rbac.permiso_efectivo WHERE dc_usuario LIKE 'sint%';
DELETE rbac.colaborador      WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_usuario        WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_perfil         WHERE dc_sistema BETWEEN 101 AND 134;
DELETE dbo.tb_sistema        WHERE dc_sistema BETWEEN 101 AND 134;
COMMIT;
GO
