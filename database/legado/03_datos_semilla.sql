/* =====================================================================
   MSC.Security - Base DEMO para el Taller Integrado
   03: datos semilla SINTETICOS (personas, empresa y agencias inventadas).
   Se puede re-ejecutar: limpia y vuelve a cargar.
   ===================================================================== */
USE SecurityNetDemo;
GO
SET NOCOUNT ON;

DELETE dbo.tb_usuario_ad_staging;  DELETE dbo.tb_mail_pendiente;   DELETE dbo.tb_auditoria;
DELETE dbo.tb_bloqueo_registro;    DELETE dbo.tb_usuario_sistema_perfil;
DELETE dbo.tb_usuario_sistema;     DELETE dbo.tb_perfil_transaccion;
DELETE dbo.tb_perfil;              DELETE dbo.tb_transaccion;      DELETE dbo.tb_tipo_objeto;
DELETE dbo.tb_version_sistema;     DELETE dbo.tb_sistema;          DELETE dbo.tb_usuario;
DELETE dbo.tb_departamento;        DELETE dbo.tb_agencia;          DELETE dbo.tb_datos_empresa;
DELETE dbo.tb_parametro;
-- Reinicia identidades solo si ya se usaron (en tabla nueva RESEED 0 haria partir en 0).
DECLARE @t sysname;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT OBJECT_SCHEMA_NAME(object_id) + '.' + OBJECT_NAME(object_id)
    FROM sys.identity_columns
    WHERE OBJECT_NAME(object_id) LIKE 'tb[_]%' AND last_value IS NOT NULL;
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    DBCC CHECKIDENT (@t, RESEED, 0) WITH NO_INFOMSGS;
    FETCH NEXT FROM c INTO @t;
END
CLOSE c; DEALLOCATE c;
GO

INSERT dbo.tb_parametro (dc_parametro, dg_valor, dg_descripcion) VALUES
 ('MINUTOS_BLOQUEO', '30', 'Minutes before a record lock expires'),
 ('SMTP_DEMO',       'smtp.example.com', 'Demo only - mails are queued in tb_mail_pendiente');

INSERT dbo.tb_datos_empresa VALUES
 ('76.000.000-0', 'Naviera Demo', 'Naviera Demo SpA', 'Av. Ejemplo 1234', 'Comuna Demo', 'Santiago', 'Agencia de naves (ficticia)');

-- Codigos 1..6 = constantes COD_AGENCIA_* de ModSistema.vb
INSERT dbo.tb_agencia (dc_agencia, dg_agencia, dg_sigla, dg_direccion, dc_oficina, dg_oficina,
                       dc_sucursal, dg_sucursal, dc_puerto, dg_puerto, dc_puerto_edi, dc_aduana, dg_aduana) VALUES
 (1, 'Santiago',     'SCL', 'Calle Demo 100', 'SCL01', 'Oficina Santiago',     10, 'Sucursal Santiago',     900, 'San Antonio', 'CLSAI', 39, 'Aduana Demo SCL'),
 (2, 'Valparaiso',   'VAP', 'Calle Demo 200', 'VAP01', 'Oficina Valparaiso',   20, 'Sucursal Valparaiso',   901, 'Valparaiso',  'CLVAP', 34, 'Aduana Demo VAP'),
 (3, 'San Vicente',  'SVE', 'Calle Demo 300', 'SVE01', 'Oficina San Vicente',  30, 'Sucursal San Vicente',  902, 'San Vicente', 'CLSVE', 55, 'Aduana Demo SVE'),
 (4, 'Arica',        'ARI', 'Calle Demo 400', 'ARI01', 'Oficina Arica',        40, 'Sucursal Arica',        903, 'Arica',       'CLARI',  3, 'Aduana Demo ARI'),
 (5, 'Iquique',      'IQQ', 'Calle Demo 500', 'IQQ01', 'Oficina Iquique',      50, 'Sucursal Iquique',      904, 'Iquique',     'CLIQQ',  7, 'Aduana Demo IQQ'),
 (6, 'Antofagasta',  'ANF', 'Calle Demo 600', 'ANF01', 'Oficina Antofagasta',  60, 'Sucursal Antofagasta',  905, 'Antofagasta', 'CLANF', 14, 'Aduana Demo ANF');

INSERT dbo.tb_departamento VALUES (1, 'IT'), (2, 'Operaciones'), (3, 'Finanzas'), (4, 'Comercial');

-- Claves: Base64 de "Demo1234" (lo que produce el stub MSC.Encrypter). NO es seguro: es el hallazgo a corregir.
INSERT dbo.tb_usuario (dc_usuario, dg_usuario, dg_usuario_email, dg_password, dc_agencia, dg_agencia, dg_departamento, dm_vigente, dc_usuario_creo) VALUES
 ('admin',   'Administrador Demo', 'admin@example.com',   'RGVtbzEyMzQ=', 1, 'Santiago',   'IT',          'S', 'SEED'),
 ('jperez',  'Juan Perez (demo)',  'jperez@example.com',  'RGVtbzEyMzQ=', 2, 'Valparaiso', 'Operaciones', 'S', 'SEED'),
 ('mgarcia', 'Maria Garcia (demo)','mgarcia@example.com', 'RGVtbzEyMzQ=', 1, 'Santiago',   'Finanzas',    'S', 'SEED'),
 ('lrojas',  'Luis Rojas (demo)',  'lrojas@example.com',  'RGVtbzEyMzQ=', 4, 'Arica',      'Operaciones', 'S', 'SEED'),
 ('csoto',   'Carla Soto (demo)',  'csoto@example.com',   NULL,           5, 'Iquique',    'Comercial',   'N', 'SEED');

-- dc_sistema = 10 es esta aplicacion (ModSistema.glb_dc_subsistema = 10)
INSERT dbo.tb_sistema (dc_sistema, dg_sistema, dg_sigla, dg_descripcion, dn_version, dc_encargado_it, dc_departamento, dc_encargado_dpto, dc_base_datos, dm_vigente, dc_usuario_creo) VALUES
 (10, 'Security.NET',        'SEC', 'Users, profiles and permissions administration', 3, 'admin', 1, 'admin',   'SecurityNetDemo', 'S', 'SEED'),
 (20, 'Operaciones Demo',    'OPE', 'Vessel operations (fictitious)',                 2, 'admin', 2, 'jperez',  'OperacionesDemo', 'S', 'SEED'),
 (30, 'Facturacion Demo',    'FAC', 'Billing (fictitious)',                           1, 'admin', 3, 'mgarcia', 'FacturacionDemo', 'S', 'SEED');

INSERT dbo.tb_version_sistema (dc_sistema, dn_version, dm_produccion_test, dg_descripcion, dm_vigente, dc_usuario_version) VALUES
 (10, 1, 'P', 'Initial release',           'N', 'admin'),
 (10, 2, 'P', 'Profiles by transaction',   'N', 'admin'),
 (10, 3, 'T', 'Record unlocking',          'S', 'admin'),
 (20, 1, 'P', 'Initial release',           'N', 'admin'),
 (20, 2, 'P', 'Vessel schedule',           'S', 'admin'),
 (30, 1, 'P', 'Initial release',           'S', 'admin');

INSERT dbo.tb_tipo_objeto VALUES (1, 'Ribbon page'), (2, 'Menu button'), (3, 'Form button'), (4, 'Report');

-- Transacciones del sistema 10: una por opcion del menu principal (RibbonMDIMenuPrincipal).
-- dg_opcion_sistema = Name del item de menu: MSC.MenuConfigurator habilita/oculta por ese nombre.
INSERT dbo.tb_transaccion (dc_sistema, dg_transaccion, dc_tipo_objeto, dm_normal_especial, dg_opcion_sistema, dg_opcion_modulo, dm_visible_enable, dc_usuario_creo) VALUES
 (10, 'Transactions page',        1, 'N', 'RibbonPageTransactions',  'Menu',     'V', 'SEED'),
 (10, 'Security page',            1, 'N', 'RibbonPageSecurity',      'Menu',     'V', 'SEED'),
 (10, 'Reports page',             1, 'N', 'RibbonPageReports',       'Menu',     'V', 'SEED'),
 (10, 'Users maintenance',        2, 'N', 'BarBtnTransUsers',        'XSecUser',                'E', 'SEED'),
 (10, 'Transactions maintenance', 2, 'N', 'BarBtnTransTransactions', 'XSecTransactions',        'E', 'SEED'),
 (10, 'Profiles maintenance',     2, 'N', 'BarBtnTransProfile',      'XSecProfile',             'E', 'SEED'),
 (10, 'Profile x transaction',    2, 'N', 'BarBtnTransAssigning',    'XSecProfile_Transaction', 'E', 'SEED'),
 (10, 'Systems maintenance',      2, 'N', 'BarBtnTransSystems',      'XSecSystem',              'E', 'SEED'),
 (10, 'Unblock records',          2, 'E', 'BarBtnSecUnblocking',     'XSecUnblockRecord',       'E', 'SEED'),
 (10, 'User consulting',          4, 'N', 'BarBtnSecUserConsulting', 'XSecUserConsulting',      'E', 'SEED'),
 (10, 'Users report',             4, 'N', 'BarBtnRepUsersReport',    'Reports',                 'E', 'SEED'),
 (10, 'Audit log',                4, 'E', 'BtnLogAudit',             'XGeneralLogAudit',        'E', 'SEED'),
 (20, 'Vessel schedule',          2, 'N', 'XOpeSchedule',            'Ops',      'E', 'SEED'),
 (20, 'Port calls',               2, 'N', 'XOpePortCall',            'Ops',      'E', 'SEED'),
 (30, 'Invoices',                 2, 'N', 'XFacInvoice',             'Billing',  'E', 'SEED'),
 (30, 'Credit notes',             2, 'E', 'XFacCreditNote',          'Billing',  'E', 'SEED');

SET IDENTITY_INSERT dbo.tb_perfil ON;
INSERT dbo.tb_perfil (dc_perfil, dc_sistema, dg_perfil, dc_usuario_creo) VALUES
 (1, 10, 'ADMINISTRADOR', 'SEED'),
 (2, 10, 'CONSULTA',      'SEED'),
 (3, 20, 'OPERADOR',      'SEED'),
 (4, 30, 'FACTURADOR',    'SEED');
SET IDENTITY_INSERT dbo.tb_perfil OFF;
DBCC CHECKIDENT ('dbo.tb_perfil', RESEED) WITH NO_INFOMSGS;

-- ADMINISTRADOR: todas las transacciones del sistema 10
INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dc_usuario_creo)
SELECT 1, dc_transaccion, 'SEED' FROM dbo.tb_transaccion WHERE dc_sistema = 10;
-- CONSULTA: solo paginas de transacciones/reportes y consultas
INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dc_usuario_creo)
SELECT 2, dc_transaccion, 'SEED' FROM dbo.tb_transaccion
WHERE dc_sistema = 10 AND dg_opcion_sistema IN ('RibbonPageTransactions','RibbonPageSecurity','BarBtnSecUserConsulting','BarBtnTransUsers');
INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dc_usuario_creo)
SELECT 3, dc_transaccion, 'SEED' FROM dbo.tb_transaccion WHERE dc_sistema = 20;
INSERT dbo.tb_perfil_transaccion (dc_perfil, dc_transaccion, dc_usuario_creo)
SELECT 4, dc_transaccion, 'SEED' FROM dbo.tb_transaccion WHERE dc_sistema = 30;

INSERT dbo.tb_usuario_sistema (dc_usuario, dc_sistema, dc_usuario_creo) VALUES
 ('admin', 10, 'SEED'), ('admin', 20, 'SEED'), ('admin', 30, 'SEED'),
 ('jperez', 10, 'SEED'), ('jperez', 20, 'SEED'),
 ('mgarcia', 30, 'SEED'),
 ('lrojas', 20, 'SEED');

INSERT dbo.tb_usuario_sistema_perfil (dc_usuario, dc_sistema, dc_perfil, dc_usuario_creo) VALUES
 ('admin', 10, 1, 'SEED'), ('admin', 20, 3, 'SEED'), ('admin', 30, 4, 'SEED'),
 ('jperez', 10, 2, 'SEED'), ('jperez', 20, 3, 'SEED'),
 ('mgarcia', 30, 4, 'SEED'),
 ('lrojas', 20, 3, 'SEED');

INSERT dbo.tb_bloqueo_registro (dc_bloqueo, dc_id, dc_usuario, df_bloqueo) VALUES
 ('SISTEMA', '20', 'jperez', SYSDATETIME()),
 ('USUARIO', 'lrojas', 'mgarcia', DATEADD(HOUR, -2, SYSDATETIME()));

INSERT dbo.tb_auditoria (dc_usuario, df_evento, dg_accion, dg_objeto, dg_detalle) VALUES
 ('admin',  DATEADD(DAY, -3, SYSDATETIME()), 'LOGIN',  NULL,      'Security.NET'),
 ('admin',  DATEADD(DAY, -3, SYSDATETIME()), 'GRABA',  'USUARIO', 'jperez'),
 ('jperez', DATEADD(DAY, -1, SYSDATETIME()), 'LOGIN',  NULL,      'Security.NET'),
 ('admin',  DATEADD(HOUR, -5, SYSDATETIME()),'GRABA',  'SISTEMA', '20 - Operaciones Demo');

-- Origen simulado de Active Directory para spc_usuario_active_directory_import
INSERT dbo.tb_usuario_ad_staging VALUES
 ('jperez', 'Juan Perez Soto (demo)', 'jperez@example.com', 'Operaciones', 'Valparaiso'),
 ('pnavarro', 'Pedro Navarro (demo)', 'pnavarro@example.com', 'Comercial', 'Antofagasta');
GO
