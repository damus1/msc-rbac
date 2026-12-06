/* =====================================================================
   MSC RBAC · 001 · Esquema rbac (modelo de la sección 7 del informe EVA 2)
   Se ejecuta sobre la base legada SecurityNetDemo, porque los
   procedimientos fachada viven junto a las tablas dbo.tb_* que usan
   las aplicaciones satélite.
   Reglas de integridad RI-01 a RI-10 implementadas como restricciones.
   ===================================================================== */
USE SecurityNetDemo;
GO
IF SCHEMA_ID(N'rbac') IS NULL EXEC (N'CREATE SCHEMA rbac');
GO

/* ---------- Catálogos ---------- */
CREATE TABLE rbac.departamento (
    id_departamento int IDENTITY(1,1) NOT NULL CONSTRAINT pk_departamento PRIMARY KEY,
    nombre          nvarchar(100) NOT NULL CONSTRAINT uq_departamento_nombre UNIQUE,
    activo          bit NOT NULL CONSTRAINT df_departamento_activo DEFAULT 1,
    fila_version    rowversion NOT NULL
);

/* Catálogo de aplicaciones (RF-18): referencia a dbo.tb_sistema del legado */
CREATE TABLE rbac.aplicacion (
    dc_sistema      int NOT NULL CONSTRAINT pk_aplicacion PRIMARY KEY
                    CONSTRAINT fk_aplicacion_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    clave_hash      binary(32) NULL,             -- hash SHA-256 de la clave de la aplicación satélite (CP-42)
    activa          bit NOT NULL CONSTRAINT df_aplicacion_activa DEFAULT 1,
    fila_version    rowversion NOT NULL
);

/* ---------- Identidad ---------- */
CREATE TABLE rbac.colaborador (
    id_colaborador   int IDENTITY(1,1) NOT NULL CONSTRAINT pk_colaborador PRIMARY KEY,
    id_directorio    varchar(100) NOT NULL CONSTRAINT uq_colaborador_directorio UNIQUE,   -- RI-01
    dc_usuario       varchar(50)  NOT NULL CONSTRAINT uq_colaborador_usuario UNIQUE
                     CONSTRAINT fk_colaborador_usuario REFERENCES dbo.tb_usuario(dc_usuario),
    nombre           nvarchar(150) NOT NULL,
    correo           nvarchar(150) NOT NULL,
    departamento_ad  nvarchar(150) NULL,
    estado           varchar(12) NOT NULL CONSTRAINT df_colaborador_estado DEFAULT 'ACTIVO'
                     CONSTRAINT ck_colaborador_estado CHECK (estado IN ('ACTIVO','DESACTIVADO')),
    desactivado_en   datetime2 NULL,
    desactivado_por  varchar(50) NULL,
    fila_version     rowversion NOT NULL
);

/* Cuenta del portal. Las tablas de ASP.NET Core Identity se crean en una
   etapa posterior; aquí quedan las columnas propias del diseño. */
CREATE TABLE rbac.cuenta (
    id_cuenta          int IDENTITY(1,1) NOT NULL CONSTRAINT pk_cuenta PRIMARY KEY,
    id_colaborador     int NOT NULL CONSTRAINT uq_cuenta_colaborador UNIQUE
                       CONSTRAINT fk_cuenta_colaborador REFERENCES rbac.colaborador(id_colaborador),
    nombre_usuario     varchar(50) NOT NULL CONSTRAINT uq_cuenta_usuario UNIQUE,
    hash_contrasena    varchar(400) NULL,                         -- RI-09: solo hash
    rol                varchar(20) NOT NULL
                       CONSTRAINT ck_cuenta_rol CHECK (rol IN ('ADMINISTRADOR_TI','COLABORADOR')),
    estado             varchar(20) NOT NULL CONSTRAINT df_cuenta_estado DEFAULT 'PENDIENTE_ACTIVACION'
                       CONSTRAINT ck_cuenta_estado CHECK (estado IN ('PENDIENTE_ACTIVACION','ACTIVA','BLOQUEADA','DESACTIVADA')),
    intentos_fallidos  int NOT NULL CONSTRAINT df_cuenta_intentos DEFAULT 0,
    bloqueada_hasta    datetime2 NULL,
    sello_seguridad    varchar(100) NOT NULL CONSTRAINT df_cuenta_sello DEFAULT CONVERT(varchar(100), NEWID()),
    fila_version       rowversion NOT NULL
);

CREATE TABLE rbac.solicitud_acceso (
    id_solicitud      int IDENTITY(1,1) NOT NULL CONSTRAINT pk_solicitud_acceso PRIMARY KEY,
    id_colaborador    int NOT NULL CONSTRAINT fk_solicitud_colaborador REFERENCES rbac.colaborador(id_colaborador),
    estado            varchar(10) NOT NULL CONSTRAINT df_solicitud_estado DEFAULT 'PENDIENTE'
                      CONSTRAINT ck_solicitud_estado CHECK (estado IN ('PENDIENTE','APROBADA','RECHAZADA')),
    creada_en         datetime2 NOT NULL CONSTRAINT df_solicitud_creada DEFAULT SYSUTCDATETIME(),
    creada_por        int NULL CONSTRAINT fk_solicitud_creada_por REFERENCES rbac.cuenta(id_cuenta),
    resuelta_en       datetime2 NULL,
    resuelta_por      int NULL CONSTRAINT fk_solicitud_resuelta_por REFERENCES rbac.cuenta(id_cuenta),
    id_perfil_inicial int NULL,
    fila_version      rowversion NOT NULL,
    CONSTRAINT ck_solicitud_separacion CHECK (resuelta_por IS NULL OR creada_por IS NULL OR resuelta_por <> creada_por), -- RI-03
    CONSTRAINT ck_solicitud_perfil_aprobada CHECK (estado <> 'APROBADA' OR id_perfil_inicial IS NOT NULL)
);
CREATE UNIQUE INDEX ux_solicitud_pendiente ON rbac.solicitud_acceso(id_colaborador) WHERE estado = 'PENDIENTE';

CREATE TABLE rbac.enlace_un_uso (
    id_enlace    int IDENTITY(1,1) NOT NULL CONSTRAINT pk_enlace PRIMARY KEY,
    id_cuenta    int NOT NULL CONSTRAINT fk_enlace_cuenta REFERENCES rbac.cuenta(id_cuenta),
    tipo         char(1) NOT NULL CONSTRAINT ck_enlace_tipo CHECK (tipo IN ('A','R')),   -- Activación / Restablecimiento
    hash_token   binary(32) NOT NULL CONSTRAINT uq_enlace_hash UNIQUE,                   -- RI-09
    creado_en    datetime2 NOT NULL CONSTRAINT df_enlace_creado DEFAULT SYSUTCDATETIME(),
    expira_en    datetime2 NOT NULL,
    usado_en     datetime2 NULL,
    invalidado   bit NOT NULL CONSTRAINT df_enlace_invalidado DEFAULT 0
);

/* ---------- Perfiles ---------- */
CREATE TABLE rbac.perfil (
    id_perfil        int IDENTITY(1,1) NOT NULL CONSTRAINT pk_perfil PRIMARY KEY,
    id_departamento  int NOT NULL CONSTRAINT fk_perfil_departamento REFERENCES rbac.departamento(id_departamento),
    nombre           nvarchar(100) NOT NULL,
    activo           bit NOT NULL CONSTRAINT df_perfil_activo DEFAULT 1,
    version_actual   int NOT NULL CONSTRAINT df_perfil_version_actual DEFAULT 1,
    fila_version     rowversion NOT NULL,
    CONSTRAINT uq_perfil_nombre UNIQUE (id_departamento, nombre)
);
ALTER TABLE rbac.solicitud_acceso ADD CONSTRAINT fk_solicitud_perfil FOREIGN KEY (id_perfil_inicial) REFERENCES rbac.perfil(id_perfil);

CREATE TABLE rbac.perfil_version (
    id_perfil   int NOT NULL CONSTRAINT fk_pv_perfil REFERENCES rbac.perfil(id_perfil),
    version     int NOT NULL,
    creada_en   datetime2 NOT NULL CONSTRAINT df_pv_creada DEFAULT SYSUTCDATETIME(),
    creada_por  varchar(50) NOT NULL,
    CONSTRAINT pk_perfil_version PRIMARY KEY (id_perfil, version)
);

/* Un "permiso" es un perfil legado de un sistema (dbo.tb_perfil), que es
   lo que consultan los satélites en dbo.tb_usuario_sistema_perfil. */
CREATE TABLE rbac.perfil_version_permiso (
    id_perfil   int NOT NULL,
    version     int NOT NULL,
    dc_sistema  int NOT NULL CONSTRAINT fk_pvp_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dc_perfil   int NOT NULL CONSTRAINT fk_pvp_perfil_legado REFERENCES dbo.tb_perfil(dc_perfil),
    CONSTRAINT pk_perfil_version_permiso PRIMARY KEY (id_perfil, version, dc_sistema, dc_perfil),
    CONSTRAINT fk_pvp_version FOREIGN KEY (id_perfil, version) REFERENCES rbac.perfil_version(id_perfil, version)
);

/* ---------- Bitácora (la tabla y su inmutabilidad están en 002) ---------- */

/* ---------- Asignaciones y excepciones ---------- */
CREATE TABLE rbac.asignacion_perfil (
    id_asignacion     bigint IDENTITY(1,1) NOT NULL CONSTRAINT pk_asignacion PRIMARY KEY,
    id_colaborador    int NOT NULL CONSTRAINT fk_asig_colaborador REFERENCES rbac.colaborador(id_colaborador),
    id_perfil         int NOT NULL,
    version           int NOT NULL,
    fecha_inicio      datetime2 NOT NULL CONSTRAINT df_asig_inicio DEFAULT SYSUTCDATETIME(),
    fecha_fin         datetime2 NULL,                 -- nunca se borra: se cierra
    id_evento_origen  bigint NOT NULL,
    CONSTRAINT fk_asig_version FOREIGN KEY (id_perfil, version) REFERENCES rbac.perfil_version(id_perfil, version)
);
CREATE UNIQUE INDEX ux_asignacion_vigente ON rbac.asignacion_perfil(id_colaborador, id_perfil) WHERE fecha_fin IS NULL; -- RI-02

CREATE TABLE rbac.excepcion (
    id_excepcion    int IDENTITY(1,1) NOT NULL CONSTRAINT pk_excepcion PRIMARY KEY,
    id_colaborador  int NOT NULL CONSTRAINT fk_exc_colaborador REFERENCES rbac.colaborador(id_colaborador),
    dc_sistema      int NOT NULL CONSTRAINT fk_exc_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dc_perfil       int NOT NULL CONSTRAINT fk_exc_perfil_legado REFERENCES dbo.tb_perfil(dc_perfil),
    tipo            char(1) NOT NULL CONSTRAINT ck_exc_tipo CHECK (tipo IN ('C','R')),   -- Concesión / Retiro
    justificacion   nvarchar(500) NOT NULL,
    ticket          varchar(30) NOT NULL,
    fecha_inicio    date NOT NULL,
    fecha_termino   date NOT NULL,
    estado          varchar(12) NOT NULL CONSTRAINT df_exc_estado DEFAULT 'PENDIENTE'
                    CONSTRAINT ck_exc_estado CHECK (estado IN ('PENDIENTE','APROBADA','RECHAZADA','VENCIDA','REVOCADA')),
    solicitada_por  int NOT NULL CONSTRAINT fk_exc_solicitada REFERENCES rbac.cuenta(id_cuenta),
    resuelta_por    int NULL CONSTRAINT fk_exc_resuelta REFERENCES rbac.cuenta(id_cuenta),
    resuelta_en     datetime2 NULL,
    fila_version    rowversion NOT NULL,
    CONSTRAINT ck_exc_fechas CHECK (fecha_termino > fecha_inicio AND DATEDIFF(DAY, fecha_inicio, fecha_termino) <= 180), -- RI-04, ERR-11
    CONSTRAINT ck_exc_separacion CHECK (resuelta_por IS NULL OR resuelta_por <> solicitada_por)                       -- RI-03
);

/* ---------- Proyección leída por los procedimientos fachada ---------- */
CREATE TABLE rbac.permiso_efectivo (
    dc_usuario    varchar(50) NOT NULL,
    dc_sistema    int NOT NULL,
    dc_perfil     int NOT NULL,
    origen        varchar(10) NOT NULL CONSTRAINT ck_pe_origen CHECK (origen IN ('PERFIL','EXCEPCION','MIGRADO')),
    calculado_en  datetime2 NOT NULL CONSTRAINT df_pe_calculado DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_permiso_efectivo PRIMARY KEY (dc_usuario, dc_sistema, dc_perfil)
);

/* ---------- Sincronización con el directorio (RNF-13) ---------- */
CREATE TABLE rbac.ejecucion_sincronizacion (
    id_ejecucion     int IDENTITY(1,1) NOT NULL CONSTRAINT pk_ejecucion PRIMARY KEY,
    origen           varchar(10) NOT NULL CONSTRAINT ck_ejec_origen CHECK (origen IN ('SONDEO','EVENTO','MANUAL')),
    inicio           datetime2 NOT NULL CONSTRAINT df_ejec_inicio DEFAULT SYSUTCDATETIME(),
    fin              datetime2 NULL,
    activos_recibidos int NULL,
    altas            int NOT NULL CONSTRAINT df_ejec_altas DEFAULT 0,
    bajas            int NOT NULL CONSTRAINT df_ejec_bajas DEFAULT 0,
    frenada          bit NOT NULL CONSTRAINT df_ejec_frenada DEFAULT 0,
    motivo           nvarchar(300) NULL
);

/* ---------- Cambios pendientes SQL -> Redis (outbox, decisión D-12) ---------- */
CREATE TABLE rbac.cambio_pendiente (
    id_cambio      bigint IDENTITY(1,1) NOT NULL CONSTRAINT pk_cambio_pendiente PRIMARY KEY,
    dc_usuario     varchar(50) NOT NULL,
    creado_en      datetime2 NOT NULL CONSTRAINT df_cambio_creado DEFAULT SYSUTCDATETIME(),
    procesado_en   datetime2 NULL,
    intentos       int NOT NULL CONSTRAINT df_cambio_intentos DEFAULT 0
);
CREATE INDEX ix_cambio_pendiente ON rbac.cambio_pendiente(id_cambio) WHERE procesado_en IS NULL;

/* ---------- Recertificación (HU11, EVA 4) ---------- */
CREATE TABLE rbac.campana_recertificacion (
    id_campana       int IDENTITY(1,1) NOT NULL CONSTRAINT pk_campana PRIMARY KEY,
    id_departamento  int NOT NULL CONSTRAINT fk_campana_departamento REFERENCES rbac.departamento(id_departamento),
    estado           varchar(8) NOT NULL CONSTRAINT df_campana_estado DEFAULT 'ABIERTA'
                     CONSTRAINT ck_campana_estado CHECK (estado IN ('ABIERTA','CERRADA')),
    abierta_en       datetime2 NOT NULL CONSTRAINT df_campana_abierta DEFAULT SYSUTCDATETIME(),
    cerrada_en       datetime2 NULL
);
CREATE TABLE rbac.decision_recertificacion (
    id_decision     int IDENTITY(1,1) NOT NULL CONSTRAINT pk_decision PRIMARY KEY,
    id_campana      int NOT NULL CONSTRAINT fk_decision_campana REFERENCES rbac.campana_recertificacion(id_campana),
    id_colaborador  int NOT NULL CONSTRAINT fk_decision_colaborador REFERENCES rbac.colaborador(id_colaborador),
    dc_sistema      int NOT NULL,
    dc_perfil       int NOT NULL,
    decision        varchar(10) NOT NULL CONSTRAINT ck_decision CHECK (decision IN ('CONFIRMA','REVOCA')),
    decidida_por    int NOT NULL CONSTRAINT fk_decision_cuenta REFERENCES rbac.cuenta(id_cuenta),
    decidida_en     datetime2 NOT NULL CONSTRAINT df_decision_en DEFAULT SYSUTCDATETIME()
);
GO
