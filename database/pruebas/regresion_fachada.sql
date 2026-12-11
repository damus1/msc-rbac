/* =====================================================================
   Prueba de regresión de los procedimientos fachada (T-23, CP-16)
   No forma parte del arranque: se ejecuta a mano (SSMS, Azure Data Studio o sqlcmd).
   En local, desde la carpeta del repo (PowerShell, una sola línea cada uno):
     docker compose cp database/pruebas/regresion_fachada.sql sqlserver:/tmp/regresion.sql
     docker compose exec sqlserver bash -c '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P $MSSQL_SA_PASSWORD -C -W -i /tmp/regresion.sql'

   Para cada colaborador activo que ya tenía permisos en el legado y cuyos
   permisos NO se han cambiado desde el RBAC (todo su permiso_efectivo es MIGRADO),
   compara fila por fila la respuesta del procedimiento original (esquema legado)
   con la de la fachada (esquema dbo). Deben ser idénticas.

   Resultado: una fila por caso y un resumen. Si hay diferencias, termina con error.
   En una base recién creada no se omite a nadie.
   ===================================================================== */
USE SecurityNetDemo;
SET NOCOUNT ON;

CREATE TABLE #usuarios (dc_usuario varchar(50) PRIMARY KEY, omitido bit NOT NULL);
INSERT #usuarios (dc_usuario, omitido)
SELECT DISTINCT usp.dc_usuario,
       CASE WHEN EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                         WHERE pe.dc_usuario = usp.dc_usuario AND pe.origen <> 'MIGRADO')
            THEN 1 ELSE 0 END
FROM dbo.tb_usuario_sistema_perfil usp
JOIN rbac.colaborador c ON c.dc_usuario = usp.dc_usuario AND c.estado = 'ACTIVO'
WHERE usp.dm_vigente = 'S';

CREATE TABLE #casos (dc_usuario varchar(50), dc_sistema int);
INSERT #casos SELECT u.dc_usuario, s.dc_sistema
FROM #usuarios u CROSS JOIN dbo.tb_sistema s
WHERE u.omitido = 0;

CREATE TABLE #resultado (procedimiento varchar(40), dc_usuario varchar(50), dc_sistema int NULL,
                         filas_legado int, filas_fachada int, diferencias int);

CREATE TABLE #a1 (dc_perfil int, dg_perfil varchar(200), dc_transaccion int, dg_transaccion varchar(200), dg_opcion_sistema varchar(200));
CREATE TABLE #b1 (dc_perfil int, dg_perfil varchar(200), dc_transaccion int, dg_transaccion varchar(200), dg_opcion_sistema varchar(200));
CREATE TABLE #a2 (dc_usuario varchar(50), dc_sistema int, dc_perfil int, dg_perfil varchar(200), dc_transaccion int, dg_transaccion varchar(200), dg_opcion_sistema varchar(200));
CREATE TABLE #b2 (dc_usuario varchar(50), dc_sistema int, dc_perfil int, dg_perfil varchar(200), dc_transaccion int, dg_transaccion varchar(200), dg_opcion_sistema varchar(200));
CREATE TABLE #a3 (dc_usuario varchar(50), dc_sistema int, dg_sistema varchar(200), dg_subsistema varchar(200), dm_vigente char(1));
CREATE TABLE #b3 (dc_usuario varchar(50), dc_sistema int, dg_sistema varchar(200), dg_subsistema varchar(200), dm_vigente char(1));

DECLARE @u varchar(50), @s int;

DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT dc_usuario, dc_sistema FROM #casos;
OPEN c;
FETCH NEXT FROM c INTO @u, @s;
WHILE @@FETCH_STATUS = 0
BEGIN
    TRUNCATE TABLE #a1; TRUNCATE TABLE #b1; TRUNCATE TABLE #a2; TRUNCATE TABLE #b2;

    INSERT #a1 EXEC legado.xspc_perfil_usuario @u, @s;
    INSERT #b1 EXEC dbo.xspc_perfil_usuario    @u, @s;
    INSERT #resultado
    SELECT 'xspc_perfil_usuario', @u, @s, (SELECT COUNT(*) FROM #a1), (SELECT COUNT(*) FROM #b1),
           (SELECT COUNT(*) FROM (SELECT * FROM #a1 EXCEPT SELECT * FROM #b1) d)
         + (SELECT COUNT(*) FROM (SELECT * FROM #b1 EXCEPT SELECT * FROM #a1) d);

    INSERT #a2 EXEC legado.spc_usuario_SISTEMA_perfil @u, @s;
    INSERT #b2 EXEC dbo.spc_usuario_SISTEMA_perfil    @u, @s;
    INSERT #resultado
    SELECT 'spc_usuario_SISTEMA_perfil', @u, @s, (SELECT COUNT(*) FROM #a2), (SELECT COUNT(*) FROM #b2),
           (SELECT COUNT(*) FROM (SELECT * FROM #a2 EXCEPT SELECT * FROM #b2) d)
         + (SELECT COUNT(*) FROM (SELECT * FROM #b2 EXCEPT SELECT * FROM #a2) d);

    FETCH NEXT FROM c INTO @u, @s;
END
CLOSE c; DEALLOCATE c;

DECLARE u CURSOR LOCAL FAST_FORWARD FOR SELECT dc_usuario FROM #usuarios WHERE omitido = 0;
OPEN u;
FETCH NEXT FROM u INTO @u;
WHILE @@FETCH_STATUS = 0
BEGIN
    TRUNCATE TABLE #a3; TRUNCATE TABLE #b3;
    INSERT #a3 EXEC legado.spc_sistemas_usuario @u;
    INSERT #b3 EXEC dbo.spc_sistemas_usuario    @u;
    INSERT #resultado
    SELECT 'spc_sistemas_usuario', @u, NULL, (SELECT COUNT(*) FROM #a3), (SELECT COUNT(*) FROM #b3),
           (SELECT COUNT(*) FROM (SELECT * FROM #a3 EXCEPT SELECT * FROM #b3) d)
         + (SELECT COUNT(*) FROM (SELECT * FROM #b3 EXCEPT SELECT * FROM #a3) d);
    FETCH NEXT FROM u INTO @u;
END
CLOSE u; DEALLOCATE u;

SELECT procedimiento, dc_usuario, dc_sistema, filas_legado, filas_fachada,
       CASE WHEN diferencias = 0 THEN 'IGUAL' ELSE 'DISTINTO' END AS resultado
FROM #resultado
ORDER BY procedimiento, dc_usuario, dc_sistema;

SELECT dc_usuario AS omitido_por_cambios_en_rbac FROM #usuarios WHERE omitido = 1;

DECLARE @casos int = (SELECT COUNT(*) FROM #resultado),
        @malos int = (SELECT COUNT(*) FROM #resultado WHERE diferencias > 0);
SELECT @casos AS casos, @casos - @malos AS iguales, @malos AS distintos,
       CASE WHEN @malos = 0 THEN 'REGRESION OK' ELSE 'REGRESION FALLA' END AS veredicto;

IF @malos > 0 RAISERROR('La fachada no responde igual que el legado en %d casos.', 16, 1, @malos);
