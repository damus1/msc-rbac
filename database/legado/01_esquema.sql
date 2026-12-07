/* =====================================================================
   MSC.Security - Base DEMO para el Taller Integrado
   01: esquema (tablas) RECONSTRUIDO a partir del codigo VB.NET:
       nombres de columnas leidos en ClsSistema.vb, en los formularios
       XSec*.vb (dr.Item / FieldName) y en los parametros de cada SP.
   Es un modelo inferido: la base real no forma parte de esta copia.
   Requiere SQL Server 2016 SP1 o superior (DROP ... IF EXISTS).
   ===================================================================== */
USE SecurityNetDemo;
GO

DROP TABLE IF EXISTS dbo.tb_usuario_ad_staging;
DROP TABLE IF EXISTS dbo.tb_mail_pendiente;
DROP TABLE IF EXISTS dbo.tb_auditoria;
DROP TABLE IF EXISTS dbo.tb_bloqueo_registro;
DROP TABLE IF EXISTS dbo.tb_usuario_sistema_perfil;
DROP TABLE IF EXISTS dbo.tb_usuario_sistema;
DROP TABLE IF EXISTS dbo.tb_perfil_transaccion;
DROP TABLE IF EXISTS dbo.tb_perfil;
DROP TABLE IF EXISTS dbo.tb_transaccion;
DROP TABLE IF EXISTS dbo.tb_tipo_objeto;
DROP TABLE IF EXISTS dbo.tb_version_sistema;
DROP TABLE IF EXISTS dbo.tb_sistema;
DROP TABLE IF EXISTS dbo.tb_usuario;
DROP TABLE IF EXISTS dbo.tb_departamento;
DROP TABLE IF EXISTS dbo.tb_agencia;
DROP TABLE IF EXISTS dbo.tb_datos_empresa;
DROP TABLE IF EXISTS dbo.tb_parametro;
GO

/* ---------- Catalogos generales ---------- */
CREATE TABLE dbo.tb_parametro (
    dc_parametro    varchar(50)  NOT NULL CONSTRAINT pk_parametro PRIMARY KEY,
    dg_valor        varchar(500) NULL,
    dg_descripcion  varchar(200) NULL
);

-- Datos de la empresa (spc_datos_Msc_Chile). Valores ficticios.
CREATE TABLE dbo.tb_datos_empresa (
    dc_rut             varchar(15)  NOT NULL CONSTRAINT pk_datos_empresa PRIMARY KEY,
    dg_nombre          varchar(100) NOT NULL,
    dg_razon_social    varchar(150) NOT NULL,
    dg_direccion       varchar(200) NULL,
    dg_comuna          varchar(100) NULL,
    dg_ciudad          varchar(100) NULL,
    dg_giro_comercial  varchar(150) NULL
);

-- Agencia + datos de oficina/sucursal/puerto/aduana (variables glb_* de ModSistema)
CREATE TABLE dbo.tb_agencia (
    dc_agencia     int          NOT NULL CONSTRAINT pk_agencia PRIMARY KEY,
    dg_agencia     varchar(100) NOT NULL,
    dg_sigla       varchar(10)  NOT NULL,
    dg_direccion   varchar(200) NULL,
    dc_oficina     varchar(10)  NULL,
    dg_oficina     varchar(100) NULL,
    dc_sucursal    int          NULL,
    dg_sucursal    varchar(100) NULL,
    dc_puerto      int          NULL,
    dg_puerto      varchar(100) NULL,
    dc_puerto_edi  varchar(10)  NULL,
    dc_aduana      int          NULL,
    dg_aduana      varchar(100) NULL
);

CREATE TABLE dbo.tb_departamento (
    dc_departamento int          NOT NULL CONSTRAINT pk_departamento PRIMARY KEY,
    dg_departamento varchar(100) NOT NULL CONSTRAINT uq_departamento UNIQUE
);

/* ---------- Usuarios ---------- */
CREATE TABLE dbo.tb_usuario (
    dc_usuario        varchar(50)  NOT NULL CONSTRAINT pk_usuario PRIMARY KEY,
    dg_usuario        varchar(150) NOT NULL,
    dg_usuario_email  varchar(150) NULL,
    -- LEGADO: la app guarda la clave con cifrado REVERSIBLE (MSC.Encrypter).
    -- Se conserva asi para reproducir el comportamiento; en .NET 10 debe ser hash.
    dg_password       varchar(500) NULL,
    dc_agencia        int          NULL CONSTRAINT fk_usuario_agencia REFERENCES dbo.tb_agencia(dc_agencia),
    dg_agencia        varchar(100) NULL,
    dg_departamento   varchar(100) NULL,
    id_activacion     uniqueidentifier NOT NULL CONSTRAINT df_usuario_activacion DEFAULT NEWID(),
    dm_vigente        char(1)      NOT NULL CONSTRAINT df_usuario_vigente DEFAULT 'S'
                                   CONSTRAINT ck_usuario_vigente CHECK (dm_vigente IN ('S','N')),
    df_creacion       datetime2(0) NOT NULL CONSTRAINT df_usuario_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo   varchar(50)  NULL,
    df_modificacion   datetime2(0) NULL,
    dc_usuario_modif  varchar(50)  NULL
);

/* ---------- Sistemas (en el codigo tambien se les llama "subsistemas") ---------- */
CREATE TABLE dbo.tb_sistema (
    dc_sistema         int          NOT NULL CONSTRAINT pk_sistema PRIMARY KEY,
    dg_sistema         varchar(100) NOT NULL,
    dg_sigla           varchar(20)  NULL,
    dg_descripcion     varchar(500) NULL,
    dn_version         int          NOT NULL CONSTRAINT df_sistema_version DEFAULT 1,
    dc_encargado_it    varchar(50)  NULL CONSTRAINT fk_sistema_encargado_it REFERENCES dbo.tb_usuario(dc_usuario),
    dc_departamento    int          NULL CONSTRAINT fk_sistema_departamento REFERENCES dbo.tb_departamento(dc_departamento),
    dc_encargado_dpto  varchar(50)  NULL,
    dc_base_datos      varchar(100) NULL,
    dm_vigente         char(1)      NOT NULL CONSTRAINT df_sistema_vigente DEFAULT 'S'
                                    CONSTRAINT ck_sistema_vigente CHECK (dm_vigente IN ('S','N')),
    df_creacion        datetime2(0) NOT NULL CONSTRAINT df_sistema_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo    varchar(50)  NULL,
    df_modificacion    datetime2(0) NULL,
    dc_usuario_modif   varchar(50)  NULL
);

CREATE TABLE dbo.tb_version_sistema (
    dc_sistema          int          NOT NULL CONSTRAINT fk_version_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dn_version          int          NOT NULL,
    dm_produccion_test  char(1)      NOT NULL CONSTRAINT ck_version_ambiente CHECK (dm_produccion_test IN ('P','T')),
    dg_descripcion      varchar(500) NULL,
    dm_vigente          char(1)      NOT NULL CONSTRAINT df_version_vigente DEFAULT 'S',
    dc_usuario_version  varchar(50)  NULL,
    df_creacion         datetime2(0) NOT NULL CONSTRAINT df_version_creacion DEFAULT SYSDATETIME(),
    CONSTRAINT pk_version_sistema PRIMARY KEY (dc_sistema, dn_version)
);

/* ---------- Transacciones (opciones de menu / permisos) ---------- */
CREATE TABLE dbo.tb_tipo_objeto (
    dc_tipo_objeto int          NOT NULL CONSTRAINT pk_tipo_objeto PRIMARY KEY,
    dg_tipo_objeto varchar(100) NOT NULL
);

CREATE TABLE dbo.tb_transaccion (
    dc_transaccion      int IDENTITY(1,1) NOT NULL CONSTRAINT pk_transaccion PRIMARY KEY,
    dc_sistema          int          NOT NULL CONSTRAINT fk_transaccion_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dg_transaccion      varchar(150) NOT NULL,
    dc_tipo_objeto      int          NULL CONSTRAINT fk_transaccion_tipo REFERENCES dbo.tb_tipo_objeto(dc_tipo_objeto),
    dm_normal_especial  char(1)      NOT NULL CONSTRAINT df_transaccion_ne DEFAULT 'N'
                                     CONSTRAINT ck_transaccion_ne CHECK (dm_normal_especial IN ('N','E')),
    dg_opcion_sistema   varchar(150) NULL,   -- nombre del control/opcion en la UI (p.ej. BarBtnUsers)
    dg_opcion_modulo    varchar(150) NULL,
    dm_visible_enable   char(1)      NOT NULL CONSTRAINT df_transaccion_ve DEFAULT 'E'
                                     CONSTRAINT ck_transaccion_ve CHECK (dm_visible_enable IN ('V','E')),
    dm_vigente          char(1)      NOT NULL CONSTRAINT df_transaccion_vigente DEFAULT 'S',
    df_creacion         datetime2(0) NOT NULL CONSTRAINT df_transaccion_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo     varchar(50)  NULL,
    df_modificacion     datetime2(0) NULL,
    dc_usuario_modif    varchar(50)  NULL
);

/* ---------- Perfiles y permisos ---------- */
CREATE TABLE dbo.tb_perfil (
    dc_perfil         int IDENTITY(1,1) NOT NULL CONSTRAINT pk_perfil PRIMARY KEY,
    dc_sistema        int          NOT NULL CONSTRAINT fk_perfil_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dg_perfil         varchar(100) NOT NULL,
    dm_vigente        char(1)      NOT NULL CONSTRAINT df_perfil_vigente DEFAULT 'S',
    df_creacion       datetime2(0) NOT NULL CONSTRAINT df_perfil_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo   varchar(50)  NULL,
    df_modificacion   datetime2(0) NULL,
    dc_usuario_modif  varchar(50)  NULL,
    CONSTRAINT uq_perfil_sistema_nombre UNIQUE (dc_sistema, dg_perfil)
);

CREATE TABLE dbo.tb_perfil_transaccion (
    dc_perfil         int          NOT NULL CONSTRAINT fk_pt_perfil REFERENCES dbo.tb_perfil(dc_perfil),
    dc_transaccion    int          NOT NULL CONSTRAINT fk_pt_transaccion REFERENCES dbo.tb_transaccion(dc_transaccion),
    dm_vigente        char(1)      NOT NULL CONSTRAINT df_pt_vigente DEFAULT 'S',
    df_creacion       datetime2(0) NOT NULL CONSTRAINT df_pt_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo   varchar(50)  NULL,
    df_modificacion   datetime2(0) NULL,
    dc_usuario_modif  varchar(50)  NULL,
    CONSTRAINT pk_perfil_transaccion PRIMARY KEY (dc_perfil, dc_transaccion)
);

CREATE TABLE dbo.tb_usuario_sistema (
    dc_usuario        varchar(50)  NOT NULL CONSTRAINT fk_us_usuario REFERENCES dbo.tb_usuario(dc_usuario),
    dc_sistema        int          NOT NULL CONSTRAINT fk_us_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dm_vigente        char(1)      NOT NULL CONSTRAINT df_us_vigente DEFAULT 'S',
    df_creacion       datetime2(0) NOT NULL CONSTRAINT df_us_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo   varchar(50)  NULL,
    df_modificacion   datetime2(0) NULL,
    dc_usuario_modif  varchar(50)  NULL,
    CONSTRAINT pk_usuario_sistema PRIMARY KEY (dc_usuario, dc_sistema)
);

CREATE TABLE dbo.tb_usuario_sistema_perfil (
    dc_usuario        varchar(50)  NOT NULL CONSTRAINT fk_usp_usuario REFERENCES dbo.tb_usuario(dc_usuario),
    dc_sistema        int          NOT NULL CONSTRAINT fk_usp_sistema REFERENCES dbo.tb_sistema(dc_sistema),
    dc_perfil         int          NOT NULL CONSTRAINT fk_usp_perfil REFERENCES dbo.tb_perfil(dc_perfil),
    dm_vigente        char(1)      NOT NULL CONSTRAINT df_usp_vigente DEFAULT 'S',
    df_creacion       datetime2(0) NOT NULL CONSTRAINT df_usp_creacion DEFAULT SYSDATETIME(),
    dc_usuario_creo   varchar(50)  NULL,
    df_modificacion   datetime2(0) NULL,
    dc_usuario_modif  varchar(50)  NULL,
    CONSTRAINT pk_usuario_sistema_perfil PRIMARY KEY (dc_usuario, dc_sistema, dc_perfil)
);

/* ---------- Bloqueo pesimista de registros (XSecUnblockRecord) ---------- */
CREATE TABLE dbo.tb_bloqueo_registro (
    dc_bloqueo  varchar(20)  NOT NULL,   -- SISTEMA / USUARIO / PERFIL / TRANSACCION (ModSistema.COD_BLOQUEO_*)
    dc_id       varchar(50)  NOT NULL,   -- id del registro bloqueado
    dc_usuario  varchar(50)  NOT NULL,   -- quien lo tiene tomado
    df_bloqueo  datetime2(0) NOT NULL CONSTRAINT df_bloqueo_fecha DEFAULT SYSDATETIME(),
    CONSTRAINT pk_bloqueo_registro PRIMARY KEY (dc_bloqueo, dc_id)
);

/* ---------- Auditoria ---------- */
CREATE TABLE dbo.tb_auditoria (
    id_auditoria  bigint IDENTITY(1,1) NOT NULL CONSTRAINT pk_auditoria PRIMARY KEY,
    dc_usuario    varchar(50)  NOT NULL,
    df_evento     datetime2(0) NOT NULL CONSTRAINT df_auditoria_fecha DEFAULT SYSDATETIME(),
    dg_accion     varchar(50)  NOT NULL,
    dg_objeto     varchar(50)  NULL,
    dg_detalle    varchar(500) NULL,
    dg_equipo     varchar(128) NULL CONSTRAINT df_auditoria_equipo DEFAULT HOST_NAME()
);
CREATE INDEX ix_auditoria_usuario ON dbo.tb_auditoria (dc_usuario, df_evento DESC);

/* ---------- Simulaciones de efectos externos ---------- */
-- spc_envia_mail_password: en vez de enviar correo, deja el mensaje en esta tabla.
CREATE TABLE dbo.tb_mail_pendiente (
    id_mail         int IDENTITY(1,1) NOT NULL CONSTRAINT pk_mail_pendiente PRIMARY KEY,
    dg_destinatario varchar(150) NOT NULL,
    dg_asunto       varchar(200) NOT NULL,
    dg_cuerpo       varchar(max) NOT NULL,
    df_creacion     datetime2(0) NOT NULL CONSTRAINT df_mail_creacion DEFAULT SYSDATETIME()
);

-- spc_usuario_active_directory_import: origen simulado de Active Directory.
CREATE TABLE dbo.tb_usuario_ad_staging (
    dc_usuario        varchar(50)  NOT NULL CONSTRAINT pk_usuario_ad_staging PRIMARY KEY,
    dg_usuario        varchar(150) NOT NULL,
    dg_usuario_email  varchar(150) NULL,
    dg_departamento   varchar(100) NULL,
    dg_agencia        varchar(100) NULL
);
GO
