/* =====================================================================
   MSC RBAC · 002 · Bitácora inmutable (RI-06, RI-07, RNF-04)
   evento_auditoria es una tabla ledger de solo agregado (SQL Server 2022):
   la base rechaza cualquier UPDATE o DELETE y permite verificar su
   integridad con sys.sp_verify_database_ledger (CP-38).
   ===================================================================== */
USE SecurityNetDemo;
GO
CREATE TABLE rbac.evento_auditoria (
    id_evento          bigint IDENTITY(1,1) NOT NULL CONSTRAINT pk_evento PRIMARY KEY,
    id_operacion       uniqueidentifier NOT NULL,              -- agrupa los eventos de una misma operación
    fecha_utc          datetime2 NOT NULL CONSTRAINT df_evento_fecha DEFAULT SYSUTCDATETIME(),
    tipo_evento        varchar(30) NOT NULL,
    id_operador        varchar(50) NULL,                       -- cuenta o PROCESO_SINCRONIZACION
    id_colaborador     int NULL,
    ticket             varchar(30) NULL,
    justificacion      nvarchar(500) NULL,
    detalle            nvarchar(4000) NOT NULL CONSTRAINT ck_evento_detalle CHECK (ISJSON(detalle) = 1),
    id_evento_anulado  bigint NULL                              -- una corrección crea un evento ANULACION
)
WITH (LEDGER = ON (APPEND_ONLY = ON));
GO
CREATE INDEX ix_evento_colaborador_fecha ON rbac.evento_auditoria(id_colaborador, fecha_utc);
CREATE INDEX ix_evento_fecha ON rbac.evento_auditoria(fecha_utc);
GO

/* Adjuntos de respaldo de las excepciones: máximo 5 MB (ERR-10, CP-30) */
CREATE TABLE rbac.adjunto_auditoria (
    id_adjunto     int IDENTITY(1,1) NOT NULL CONSTRAINT pk_adjunto PRIMARY KEY,
    id_evento      bigint NOT NULL CONSTRAINT fk_adjunto_evento REFERENCES rbac.evento_auditoria(id_evento),
    nombre_archivo nvarchar(200) NOT NULL,
    tipo_contenido varchar(100) NOT NULL
                   CONSTRAINT ck_adjunto_tipo CHECK (tipo_contenido IN ('application/pdf','image/png','image/jpeg')),
    contenido      varbinary(max) NOT NULL,
    sha256         binary(32) NOT NULL,
    CONSTRAINT ck_adjunto_tamano CHECK (DATALENGTH(contenido) <= 5242880)
);
GO
CREATE TRIGGER rbac.tr_adjunto_inmutable ON rbac.adjunto_auditoria
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    THROW 51006, 'La bitácora y sus adjuntos no se pueden modificar ni borrar (RI-06).', 1;
END;
GO

/* Toda asignación nace de un evento (RI-07) */
ALTER TABLE rbac.asignacion_perfil
    ADD CONSTRAINT fk_asig_evento FOREIGN KEY (id_evento_origen) REFERENCES rbac.evento_auditoria(id_evento);
GO
