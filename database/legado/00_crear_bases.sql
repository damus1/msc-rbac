/* =====================================================================
   MSC.Security - Base DEMO para el Taller Integrado
   00: crea las bases que referencia app.config.
   Datos 100% sinteticos. No derivan de la base real del sistema.
   ===================================================================== */
IF DB_ID(N'SecurityNetDemo') IS NULL
    CREATE DATABASE SecurityNetDemo;
GO
-- ConnectionCorp: definida en app.config pero no la usa el codigo.
IF DB_ID(N'CorpDemo') IS NULL
    CREATE DATABASE CorpDemo;
GO
