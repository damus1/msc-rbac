/* =====================================================================
   MSC RBAC · 008 · Recertificación de accesos (HU11, RF-10, EVA 4)
   Una campaña revisa los accesos vigentes de un departamento: cada uno se confirma o se revoca, y la campaña
   cerrada queda como evidencia de solo lectura.
   Los accesos de la campaña se fotografían al abrirla (item_recertificacion): lo que se revisó no cambia aunque
   después cambien los perfiles. Cada ítem guarda su propia decisión, por eso la tabla decision_recertificacion
   del esquema inicial (sin uso y sin filas) se reemplaza.
   ===================================================================== */
USE SecurityNetDemo;
GO
IF OBJECT_ID(N'rbac.decision_recertificacion') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM rbac.decision_recertificacion)
    DROP TABLE rbac.decision_recertificacion;
GO
IF COL_LENGTH(N'rbac.campana_recertificacion', N'abierta_por') IS NULL
    ALTER TABLE rbac.campana_recertificacion ADD
        abierta_por  varchar(50) NULL,
        cerrada_por  varchar(50) NULL,
        fila_version rowversion;
GO
-- Una sola campaña abierta por departamento a la vez
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ux_campana_abierta')
    CREATE UNIQUE INDEX ux_campana_abierta ON rbac.campana_recertificacion(id_departamento) WHERE estado = 'ABIERTA';
GO
IF OBJECT_ID(N'rbac.item_recertificacion') IS NULL
CREATE TABLE rbac.item_recertificacion (
    id_item         int IDENTITY(1,1) NOT NULL CONSTRAINT pk_item_recert PRIMARY KEY,
    id_campana      int NOT NULL CONSTRAINT fk_item_campana REFERENCES rbac.campana_recertificacion(id_campana),
    id_colaborador  int NOT NULL CONSTRAINT fk_item_colaborador REFERENCES rbac.colaborador(id_colaborador),
    -- De dónde viene el acceso: un perfil asignado, una concesión aprobada o un permiso migrado del legado
    origen          varchar(10) NOT NULL CONSTRAINT ck_item_origen CHECK (origen IN ('PERFIL','EXCEPCION','MIGRADO')),
    id_perfil       int NULL CONSTRAINT fk_item_perfil REFERENCES rbac.perfil(id_perfil),
    version         int NULL,
    id_excepcion    int NULL CONSTRAINT fk_item_excepcion REFERENCES rbac.excepcion(id_excepcion),
    dc_sistema      int NULL,
    dc_perfil       int NULL,
    descripcion     nvarchar(300) NOT NULL,
    decision        varchar(10) NULL CONSTRAINT ck_item_decision CHECK (decision IN ('CONFIRMA','REVOCA')),
    motivo          nvarchar(500) NULL,
    decidida_por    varchar(50) NULL,
    decidida_en     datetime2 NULL,
    CONSTRAINT ck_item_referencia CHECK (
        (origen = 'PERFIL' AND id_perfil IS NOT NULL AND version IS NOT NULL)
        OR (origen = 'EXCEPCION' AND id_excepcion IS NOT NULL)
        OR (origen = 'MIGRADO' AND dc_sistema IS NOT NULL AND dc_perfil IS NOT NULL)),
    -- Revocar exige motivo
    CONSTRAINT ck_item_motivo CHECK (decision IS NULL OR decision = 'CONFIRMA' OR motivo IS NOT NULL)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'ix_item_campana')
    CREATE INDEX ix_item_campana ON rbac.item_recertificacion(id_campana);
GO
