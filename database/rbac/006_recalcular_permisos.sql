/* =====================================================================
   MSC RBAC · 006 · Recalcular los permisos efectivos de una persona
   permisos = perfiles vigentes + concesiones vigentes − retiros vigentes.
   Los MIGRADO (del sistema anterior) se mantienen, salvo que un retiro los quite.
   Lo usan las excepciones (T-19) y debe llamarse dentro de una transacción.
   ===================================================================== */
USE SecurityNetDemo;
GO
CREATE OR ALTER PROCEDURE rbac.recalcular_permisos
    @usuario varchar(50)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @id int, @estado varchar(12), @hoy date = CAST(SYSUTCDATETIME() AS date);
    SELECT @id = id_colaborador, @estado = estado FROM rbac.colaborador WHERE dc_usuario = @usuario;

    -- Un colaborador dado de baja no tiene ningún permiso (CP-06)
    IF @id IS NULL OR @estado <> 'ACTIVO'
    BEGIN
        DELETE rbac.permiso_efectivo WHERE dc_usuario = @usuario;
        RETURN;
    END

    -- 1. Se rehacen los que vienen de perfiles y de excepciones
    DELETE rbac.permiso_efectivo WHERE dc_usuario = @usuario AND origen IN ('PERFIL', 'EXCEPCION');

    -- 2. Perfiles vigentes, cada uno en su versión
    INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
    SELECT DISTINCT @usuario, pvp.dc_sistema, pvp.dc_perfil, 'PERFIL'
    FROM rbac.asignacion_perfil a
    JOIN rbac.perfil_version_permiso pvp ON pvp.id_perfil = a.id_perfil AND pvp.version = a.version
    WHERE a.id_colaborador = @id AND a.fecha_fin IS NULL
      AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                      WHERE pe.dc_usuario = @usuario AND pe.dc_sistema = pvp.dc_sistema AND pe.dc_perfil = pvp.dc_perfil);

    -- 3. Concesiones aprobadas y vigentes
    INSERT rbac.permiso_efectivo (dc_usuario, dc_sistema, dc_perfil, origen)
    SELECT DISTINCT @usuario, e.dc_sistema, e.dc_perfil, 'EXCEPCION'
    FROM rbac.excepcion e
    WHERE e.id_colaborador = @id AND e.tipo = 'C' AND e.estado = 'APROBADA'
      AND @hoy BETWEEN e.fecha_inicio AND e.fecha_termino
      AND NOT EXISTS (SELECT 1 FROM rbac.permiso_efectivo pe
                      WHERE pe.dc_usuario = @usuario AND pe.dc_sistema = e.dc_sistema AND pe.dc_perfil = e.dc_perfil);

    -- 4. Retiros aprobados y vigentes: quitan el permiso, venga de donde venga
    DELETE pe
    FROM rbac.permiso_efectivo pe
    JOIN rbac.excepcion e ON e.dc_sistema = pe.dc_sistema AND e.dc_perfil = pe.dc_perfil
    WHERE pe.dc_usuario = @usuario AND e.id_colaborador = @id AND e.tipo = 'R' AND e.estado = 'APROBADA'
      AND @hoy BETWEEN e.fecha_inicio AND e.fecha_termino;
END;
GO