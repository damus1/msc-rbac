/* =====================================================================
   MSC RBAC · Datos sintéticos para la prueba de carga (informe EVA 2, 10.5)
   SOLO para el ambiente de pruebas. NO ejecutar en producción.

   Crea:
     - 34 aplicaciones de prueba (dc_sistema 101 a 134): con las 3 de demo suman 37.
     - 2 perfiles legados por aplicación (CONSULTA y OPERADOR).
     - 1.000 colaboradores sintéticos (sint0001 a sint1000), activos.
     - 8 permisos efectivos por colaborador en rbac.permiso_efectivo (8.000 filas),
       que es lo que lee la consulta de permisos de las aplicaciones (T-22).
   Se puede ejecutar varias veces: primero borra lo que creó antes.
   Para quitarlo todo: tests/carga/borrar-datos-sinteticos.sql
   ===================================================================== */
USE SecurityNetDemo;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DELETE rbac.permiso_efectivo WHERE dc_usuario LIKE 'sint%';
DELETE rbac.colaborador      WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_usuario        WHERE dc_usuario LIKE 'sint%';
DELETE dbo.tb_perfil         WHERE dc_sistema BETWEEN 101 AND 134;
DELETE dbo.tb_sistema        WHERE dc_sistema BETWEEN 101 AND 134;

/* 34 aplicaciones de prueba */
;WITH n AS (SELECT TOP (34) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS i FROM sys.all_objects)
INSERT dbo.tb_sistema (dc_sistema, dg_sistema, dg_sigla, dg_descripcion, dn_version, dm_vigente, dc_usuario_creo)
SELECT 100 + i, CONCAT('Aplicacion prueba ', 100 + i), CONCAT('P', 100 + i), 'Datos sinteticos para prueba de carga', 1, 'S', 'CARGA'
FROM n;

/* 2 perfiles legados por aplicación */
INSERT dbo.tb_perfil (dc_sistema, dg_perfil, dc_usuario_creo)
SELECT s.dc_sistema, p.nombre, 'CARGA'
FROM dbo.tb_sistema s CROSS JOIN (VALUES ('CONSULTA'), ('OPERADOR')) AS p(nombre)
WHERE s.dc_sistema BETWEEN 101 AND 134;

/* 1.000 colaboradores sintéticos */
;WITH n AS (SELECT TOP (1000) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS i FROM sys.all_objects a CROSS JOIN sys.all_objects b)
INSERT dbo.tb_usuario (dc_usuario, dg_usuario, dg_usuario_email, dm_vigente, dc_usuario_creo)
SELECT CONCAT('sint', RIGHT(CONCAT('000', i), 4)), CONCAT('Colaborador sintetico ', i),
       CONCAT('sint', RIGHT(CONCAT('000', i), 4), '@example.com'), 'S', 'CARGA'
FROM n;

INSERT rbac.colaborador (id_directorio, dc_usuario, nombre, correo, departamento_ad, estado)
SELECT CONCAT('carga-', dc_usuario), dc_usuario, dg_usuario, dg_usuario_email, 'Prueba de carga', 'ACTIVO'
FROM dbo.tb_usuario WHERE dc_usuario LIKE 'sint%';

/* 8 permisos por colaborador, repartidos entre las 37 aplicaciones (determinístico: se puede repetir) */
;WITH permisos AS (
    SELECT p.dc_sistema, p.dc_perfil, ROW_NUMBER() OVER (ORDER BY p.dc_sistema, p.dc_perfil) - 1 AS k,
           COUNT(*) OVER () AS total
    FROM dbo.tb_perfil p
    WHERE p.dc_sistema IN (10, 20, 30) OR p.dc_sistema BETWEEN 101 AND 134
),
usuarios AS (
    SELECT dc_usuario, CAST(RIGHT(dc_usuario, 4) AS int) AS u FROM rbac.colaborador WHERE dc_usuario LIKE 'sint%'
),
ocho AS (SELECT TOP (8) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS j FROM sys.all_objects)
INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
SELECT DISTINCT u.dc_usuario, p.dc_sistema, p.dc_perfil, 'PERFIL'
FROM usuarios u
CROSS JOIN ocho o
JOIN permisos p ON p.k = (u.u * 7 + o.j * 9) % p.total;

COMMIT;

SELECT COUNT(*) AS colaboradores_sinteticos FROM rbac.colaborador WHERE dc_usuario LIKE 'sint%';
SELECT COUNT(*) AS permisos_efectivos, COUNT(*) * 1.0 / 1000 AS promedio_por_colaborador
FROM rbac.permiso_efectivo WHERE dc_usuario LIKE 'sint%';
GO
