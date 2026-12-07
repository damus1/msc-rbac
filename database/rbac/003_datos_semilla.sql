/* =====================================================================
   MSC RBAC · 003 · Datos semilla sintéticos del sistema nuevo
   Parte de los datos legados del taller (database/legado/03) y agrega
   los usuarios del plan de pruebas de la EVA 2: rsalas y ctorres
   (Administradores TI) y nuevo01 (solo existe en el directorio).
   Ningún dato deriva de la base real de MSC.
   ===================================================================== */
USE SecurityNetDemo;
GO
SET NOCOUNT ON;

/* Usuarios legados adicionales del plan de pruebas (sin clave legada) */
INSERT dbo.tb_usuario (dc_usuario, dg_usuario, dg_usuario_email, dg_password, dc_agencia, dg_agencia, dg_departamento, dm_vigente, dc_usuario_creo) VALUES
 ('rsalas',  'Rodrigo Salas (demo)',  'rsalas@example.com',  NULL, 1, 'Santiago', 'IT', 'S', 'SEED_RBAC'),
 ('ctorres', 'Camila Torres (demo)',  'ctorres@example.com', NULL, 1, 'Santiago', 'IT', 'S', 'SEED_RBAC');

/* Directorio simulado (AD): quiénes están activos en la empresa.
   nuevo01 está en el directorio pero todavía no en el sistema (CP-05).
   noexiste no está en ninguna parte (CP-26, CP-49). */
DELETE dbo.tb_usuario_ad_staging;
INSERT dbo.tb_usuario_ad_staging (dc_usuario, dg_usuario, dg_usuario_email, dg_departamento, dg_agencia) VALUES
 ('admin',   'Administrador Demo',   'admin@example.com',   'IT',          'Santiago'),
 ('jperez',  'Juan Perez (demo)',    'jperez@example.com',  'Operaciones', 'Valparaiso'),
 ('mgarcia', 'Maria Garcia (demo)',  'mgarcia@example.com', 'Finanzas',    'Santiago'),
 ('lrojas',  'Luis Rojas (demo)',    'lrojas@example.com',  'Operaciones', 'Arica'),
 ('rsalas',  'Rodrigo Salas (demo)', 'rsalas@example.com',  'IT',          'Santiago'),
 ('ctorres', 'Camila Torres (demo)', 'ctorres@example.com', 'IT',          'Santiago'),
 ('nuevo01', 'Nuevo Ingreso (demo)', 'nuevo01@example.com', 'Operaciones', 'Valparaiso');

/* Departamentos (HU06: datos semilla en el MVP) */
INSERT rbac.departamento (nombre)
SELECT dg_departamento FROM dbo.tb_departamento ORDER BY dc_departamento;

/* Catálogo de aplicaciones a partir del legado */
INSERT rbac.aplicacion (dc_sistema, activa)
SELECT dc_sistema, CASE dm_vigente WHEN 'S' THEN 1 ELSE 0 END FROM dbo.tb_sistema;

/* Colaboradores: usuarios legados vigentes que están en el directorio */
INSERT rbac.colaborador (id_directorio, dc_usuario, nombre, correo, departamento_ad)
SELECT u.dc_usuario, u.dc_usuario, ad.dg_usuario, ISNULL(ad.dg_usuario_email, u.dg_usuario_email), ad.dg_departamento
FROM dbo.tb_usuario u
JOIN dbo.tb_usuario_ad_staging ad ON ad.dc_usuario = u.dc_usuario
WHERE u.dm_vigente = 'S';

/* Perfiles corporativos (paquetes de permisos) */
DECLARE @it int  = (SELECT id_departamento FROM rbac.departamento WHERE nombre = 'IT');
DECLARE @ope int = (SELECT id_departamento FROM rbac.departamento WHERE nombre = 'Operaciones');
DECLARE @fin int = (SELECT id_departamento FROM rbac.departamento WHERE nombre = 'Finanzas');

INSERT rbac.perfil (id_departamento, nombre, version_actual) VALUES
 (@it,  N'Administrador Security.NET', 1),
 (@it,  N'Consulta Security.NET',      1),
 (@ope, N'Operador de muelle',         1),
 (@fin, N'Facturador',                 1);

INSERT rbac.perfil_version (id_perfil, version, creada_por)
SELECT id_perfil, 1, 'SEED_RBAC' FROM rbac.perfil;

/* Permisos de cada plantilla = perfiles legados por sistema (dbo.tb_perfil) */
INSERT rbac.perfil_version_permiso (id_perfil, version, dc_sistema, dc_perfil)
SELECT p.id_perfil, 1, lp.dc_sistema, lp.dc_perfil
FROM rbac.perfil p
JOIN dbo.tb_perfil lp ON
     (p.nombre = N'Administrador Security.NET' AND lp.dc_sistema = 10 AND lp.dg_perfil = 'ADMINISTRADOR')
  OR (p.nombre = N'Consulta Security.NET'      AND lp.dc_sistema = 10 AND lp.dg_perfil = 'CONSULTA')
  OR (p.nombre = N'Operador de muelle'         AND lp.dc_sistema = 20 AND lp.dg_perfil = 'OPERADOR')
  OR (p.nombre = N'Facturador'                 AND lp.dc_sistema = 30 AND lp.dg_perfil = 'FACTURADOR');

/* Carga inicial: un evento por colaborador y sus asignaciones (RI-07) */
DECLARE @op uniqueidentifier = NEWID();

DECLARE @asig TABLE (dc_usuario varchar(50), perfil nvarchar(100));
INSERT @asig VALUES
 ('admin',  N'Administrador Security.NET'), ('admin', N'Operador de muelle'), ('admin', N'Facturador'),
 ('jperez', N'Consulta Security.NET'),      ('jperez', N'Operador de muelle'),
 ('mgarcia', N'Facturador'),
 ('lrojas',  N'Operador de muelle'),
 ('rsalas',  N'Administrador Security.NET'),
 ('ctorres', N'Administrador Security.NET');

INSERT rbac.evento_auditoria (id_operacion, tipo_evento, id_operador, id_colaborador, justificacion, detalle)
SELECT @op, 'CARGA_INICIAL', 'SEED_RBAC', c.id_colaborador, N'Migración inicial desde el sistema legado',
       N'{"origen":"MIGRADO"}'
FROM rbac.colaborador c;

INSERT rbac.asignacion_perfil (id_colaborador, id_perfil, version, id_evento_origen)
SELECT c.id_colaborador, p.id_perfil, 1, e.id_evento
FROM @asig a
JOIN rbac.colaborador c ON c.dc_usuario = a.dc_usuario
JOIN rbac.perfil p ON p.nombre = a.perfil
JOIN rbac.evento_auditoria e ON e.id_operacion = @op AND e.id_colaborador = c.id_colaborador;

/* Proyección inicial: lo que hoy tiene cada usuario en el legado (origen MIGRADO) */
INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
SELECT usp.dc_usuario, usp.dc_sistema, usp.dc_perfil, 'MIGRADO'
FROM dbo.tb_usuario_sistema_perfil usp
JOIN rbac.colaborador c ON c.dc_usuario = usp.dc_usuario
WHERE usp.dm_vigente = 'S';

/* rsalas y ctorres reciben su permiso a partir de la asignación */
INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
SELECT DISTINCT c.dc_usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
FROM rbac.asignacion_perfil ap
JOIN rbac.colaborador c ON c.id_colaborador = ap.id_colaborador
JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = ap.id_perfil AND pvp.version = ap.version
WHERE c.dc_usuario IN ('rsalas','ctorres')
  AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                  WHERE pe.dc_usuario = c.dc_usuario AND pe.dc_sistema = pvp.dc_sistema AND pe.dc_perfil = pvp.dc_perfil);
GO
