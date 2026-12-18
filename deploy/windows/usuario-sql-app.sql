/* =====================================================================
   MSC RBAC · Usuario de la API en SQL Server con permisos mínimos (RI-06, CP-38)
   Lo ejecuta deploy/windows/3-desplegar-api.ps1 en la Windows 1, con la cuenta sa, en cada despliegue.
   Es idempotente. La contraseña llega como parámetro (@clave): NO está en el repositorio (SEC-04).

   Qué puede hacer la API con este usuario:
     - leer y escribir datos (db_datareader, db_datawriter) y ejecutar procedimientos (EXECUTE),
       solo en la base SecurityNetDemo;
   y qué NO puede hacer:
     - crear, modificar ni borrar tablas, vistas o procedimientos (eso lo hace el despliegue con sa);
     - administrar el servidor, ver otras bases ni crear usuarios;
     - modificar o borrar la bitácora (rbac.evento_auditoria, que además es una tabla ledger).
   ===================================================================== */
SET NOCOUNT ON;

DECLARE @sql nvarchar(max);
IF SUSER_ID(N'msc_rbac_app') IS NULL
    SET @sql = N'CREATE LOGIN msc_rbac_app WITH PASSWORD = ' + QUOTENAME(@clave, '''') + N', CHECK_POLICY = ON;';
ELSE
    SET @sql = N'ALTER LOGIN msc_rbac_app WITH PASSWORD = ' + QUOTENAME(@clave, '''') + N'; ALTER LOGIN msc_rbac_app ENABLE;';
EXEC (@sql);

USE SecurityNetDemo;

IF USER_ID(N'msc_rbac_app') IS NULL
    CREATE USER msc_rbac_app FOR LOGIN msc_rbac_app;

ALTER ROLE db_datareader ADD MEMBER msc_rbac_app;
ALTER ROLE db_datawriter ADD MEMBER msc_rbac_app;
GRANT EXECUTE TO msc_rbac_app;

-- La bitácora solo admite agregar eventos.
DENY UPDATE, DELETE ON rbac.evento_auditoria TO msc_rbac_app;
-- El registro de scripts aplicados es del despliegue, no de la API.
DENY INSERT, UPDATE, DELETE ON dbo.script_aplicado TO msc_rbac_app;

SELECT 'msc_rbac_app' AS usuario,
       IS_ROLEMEMBER('db_datareader', 'msc_rbac_app') AS lee,
       IS_ROLEMEMBER('db_datawriter', 'msc_rbac_app') AS escribe,
       IS_ROLEMEMBER('db_owner', 'msc_rbac_app')      AS es_duenio;
