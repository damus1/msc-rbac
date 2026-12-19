// Contrato entre el portal y la API (ver docs/CONTRATO-API-H1.md y docs/CONTRATO-API-H2.md).

export type Rol = 'ADMINISTRADOR_TI' | 'COLABORADOR';

export interface Sesion {
  usuario: string;
  nombre: string;
  rol: Rol;
}

export interface Perfil {
  id: number;
  nombre: string;
  departamento: string;
  version: number;
  activo: boolean;
}

export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export interface Solicitud {
  id: number;
  usuario: string;
  nombre: string;
  departamento: string;
  creadaEn: string; // ISO 8601
  estado: EstadoSolicitud;
}

export interface PermisoEfectivo {
  sistema: string;
  perfil: string;
  origen: 'PERFIL' | 'EXCEPCION' | 'MIGRADO';
  detalle: string;
  vence: string | null;
}

// ---------- Hito 2: perfiles, colaboradores y excepciones ----------

/** Un permiso del sistema heredado: aplicación (tb_sistema) + perfil de esa aplicación (tb_perfil). */
export interface PermisoLegado {
  idSistema: number;
  sistema: string;
  idPerfilLegado: number;
  perfilLegado: string;
}

export interface PerfilDetalle extends Perfil {
  permisos: PermisoLegado[];
  /** Colaboradores que tienen este perfil asignado (para aplicar un cambio solo a algunos). */
  asignados: { usuario: string; nombre: string; version: number }[];
  /** Marca de concurrencia: se devuelve al guardar; si otro admin guardó antes, la API responde 409 (ERR-07). */
  marca: string;
}

export interface CambioDePerfil {
  permisos: { idSistema: number; idPerfilLegado: number }[];
  /** TODOS: todos los que tienen el perfil pasan a la versión nueva. ALGUNOS: solo los usuarios indicados. */
  aplicarA: 'TODOS' | 'ALGUNOS';
  usuarios: string[];
  motivo: string;
  marca: string;
}

/** Datos para crear un perfil nuevo (HU07). Queda en la versión 1. */
export interface NuevoPerfil {
  nombre: string;
  idDepartamento: number;
  permisos: { idSistema: number; idPerfilLegado: number }[];
  motivo: string;
}

/** Un departamento del catálogo propio (HU06). */
export interface Departamento {
  id: number;
  nombre: string;
  activo: boolean;
  /** Perfiles vigentes del departamento: mientras haya alguno, no se puede desactivar. */
  perfilesVigentes: number;
}

// ---------- Recertificación de accesos (HU11) ----------

export interface CampanaResumen {
  id: number;
  idDepartamento: number;
  departamento: string;
  estado: 'ABIERTA' | 'CERRADA';
  abiertaEn: string; // ISO 8601 en UTC
  abiertaPor: string | null;
  cerradaEn: string | null;
  cerradaPor: string | null;
  total: number;
  confirmados: number;
  revocados: number;
}

export type OrigenAcceso = 'PERFIL' | 'EXCEPCION' | 'MIGRADO';

export interface ItemRecertificacion {
  id: number;
  usuario: string;
  nombre: string;
  origen: OrigenAcceso;
  descripcion: string;
  decision: 'CONFIRMA' | 'REVOCA' | null;
  motivo: string | null;
  decididaPor: string | null;
  decididaEn: string | null;
}

export interface CampanaDetalle {
  campana: CampanaResumen;
  items: ItemRecertificacion[];
}

export type EstadoColaborador = 'ACTIVO' | 'DESACTIVADO';

export interface ColaboradorResumen {
  usuario: string;
  nombre: string;
  departamento: string;
  estado: EstadoColaborador;
  tieneCuenta: boolean;
  perfiles: string[];
}

export interface Colaborador extends Omit<ColaboradorResumen, 'perfiles'> {
  perfiles: { idPerfil: number; nombre: string; version: number }[];
  permisos: PermisoEfectivo[];
  excepciones: Excepcion[];
  marca: string;
}

export interface Comparacion {
  a: Colaborador;
  b: Colaborador;
}

export type TipoExcepcion = 'CONCESION' | 'RETIRO';
export type EstadoExcepcion = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'VENCIDA' | 'REVOCADA';

export interface Adjunto {
  nombre: string;
  tipo: string;
  bytes: number;
}

export interface Excepcion {
  id: number;
  usuario: string;
  nombreColaborador: string;
  tipo: TipoExcepcion;
  sistema: string;
  perfilLegado: string;
  termina: string; // fecha AAAA-MM-DD
  motivo: string;
  ticket: string;
  solicitadaPor: string;
  estado: EstadoExcepcion;
  adjuntos: Adjunto[];
}

export interface NuevaExcepcion {
  usuario: string;
  tipo: TipoExcepcion;
  idSistema: number;
  idPerfilLegado: number;
  termina: string; // AAAA-MM-DD, como máximo 180 días desde hoy
  motivo: string;
  ticket: string;
  adjuntos: File[];
}

/** Archivo de respaldo colgado de un evento de la bitácora (sin su contenido). */
export interface AdjuntoEvento {
  id: number;
  nombre: string;
  tipo: string;
  bytes: number;
}

/** Un evento de la bitácora inmutable (rbac.evento_auditoria), como lo entrega GET /api/bitacora. */
export interface EventoBitacora {
  id: number;
  idOperacion: string;
  fechaUtc: string; // ISO 8601 en UTC
  tipo: string;
  operador: string | null;
  usuario: string | null;
  nombreColaborador: string | null;
  ticket: string | null;
  justificacion: string | null;
  detalle: Record<string, unknown>;
  anulaA: number | null;
  adjuntos: AdjuntoEvento[];
}

/** Una página de la bitácora, con el total para paginar. */
export interface PaginaBitacora {
  total: number;
  pagina: number;
  tamano: number;
  eventos: EventoBitacora[];
}

/** Eventos por página en la bitácora. */
export const TAMANO_BITACORA = 25;

/** Filtros de la bitácora (HU04). Todos opcionales; las fechas son AAAA-MM-DD. */
export interface FiltroBitacora {
  usuario: string;
  tipo: string;
  desde: string;
  hasta: string;
  ticket: string;
  pagina: number;
}

/** Error de negocio con su código del catálogo ERR-01 a ERR-16 del informe. */
export class ErrorApi extends Error {
  constructor(
    public codigo: string,
    mensaje: string,
    public estadoHttp = 400,
  ) {
    super(mensaje);
  }
}

/** Correo que la API simulada "envía" (solo modo de prueba). */
export interface CorreoSimulado {
  para: string;
  asunto: string;
  token: string;
  tipo: 'activar' | 'restablecer';
}

export interface Api {
  ingresar(usuario: string, contrasena: string): Promise<Sesion>;
  salir(): Promise<void>;
  solicitarAcceso(usuario: string): Promise<void>;
  activarCuenta(token: string, contrasena: string): Promise<void>;
  /** HU18: pide un enlace nuevo de activación (el anterior venció). Siempre responde igual (no enumeración). */
  reenviarActivacion(usuario: string): Promise<void>;
  /** HU18: pide un enlace para crear una contraseña nueva. Siempre responde igual (no enumeración). */
  recuperarContrasena(usuario: string): Promise<void>;
  /** HU18: crea la contraseña nueva con el enlace de recuperación. También desbloquea la cuenta. */
  restablecerContrasena(token: string, contrasena: string): Promise<void>;
  listarSolicitudes(): Promise<Solicitud[]>;
  aprobarSolicitud(id: number, idPerfil: number): Promise<void>;
  rechazarSolicitud(id: number): Promise<void>;
  listarPerfiles(): Promise<Perfil[]>;
  misPermisos(): Promise<PermisoEfectivo[]>;
  /** Sesión vigente (al recargar la página). Responde 401 si no hay sesión. */
  sesionActual(): Promise<Sesion>;
  cambiarContrasena(actual: string, nueva: string): Promise<void>;

  // Hito 2
  catalogoPermisos(): Promise<PermisoLegado[]>;
  obtenerPerfil(id: number): Promise<PerfilDetalle>;
  guardarVersionPerfil(id: number, cambio: CambioDePerfil): Promise<PerfilDetalle>;
  listarColaboradores(texto: string): Promise<ColaboradorResumen[]>;
  obtenerColaborador(usuario: string): Promise<Colaborador>;
  asignarPerfil(usuario: string, idPerfil: number, marca: string): Promise<void>;
  quitarPerfil(usuario: string, idPerfil: number, marca: string): Promise<void>;
  darDeBaja(usuario: string, motivo: string, marca: string): Promise<void>;
  compararColaboradores(a: string, b: string): Promise<Comparacion>;
  /** HU08: copia al destino los perfiles elegidos de la referencia (nunca las excepciones). */
  clonarPerfiles(origen: string, destino: string, motivo: string, ticket: string, perfiles: number[]): Promise<void>;
  listarExcepciones(estado: EstadoExcepcion | 'TODAS'): Promise<Excepcion[]>;
  solicitarExcepcion(datos: NuevaExcepcion): Promise<void>;
  aprobarExcepcion(id: number): Promise<void>;
  rechazarExcepcion(id: number, motivo: string): Promise<void>;

  // Perfiles y departamentos (HU07, HU06)
  crearPerfil(datos: NuevoPerfil): Promise<PerfilDetalle>;
  /** Activa o desactiva un perfil. Desactivar exige motivo y que nadie lo tenga asignado (CP-27). */
  cambiarEstadoPerfil(id: number, activo: boolean, motivo: string, marca: string): Promise<PerfilDetalle>;
  listarDepartamentos(): Promise<Departamento[]>;
  crearDepartamento(nombre: string): Promise<Departamento>;
  renombrarDepartamento(id: number, nombre: string): Promise<void>;
  /** Activa o desactiva un departamento. Desactivar exige motivo y que no tenga perfiles vigentes. */
  cambiarEstadoDepartamento(id: number, activo: boolean, motivo: string): Promise<void>;

  // Recertificación (HU11)
  listarCampanas(): Promise<CampanaResumen[]>;
  obtenerCampana(id: number): Promise<CampanaDetalle>;
  abrirCampana(idDepartamento: number): Promise<CampanaDetalle>;
  /** Confirma o revoca un acceso. Revocar exige motivo y rige al instante. */
  decidirAcceso(idCampana: number, idItem: number, decision: 'CONFIRMA' | 'REVOCA', motivo: string): Promise<void>;
  cerrarCampana(id: number): Promise<void>;

  // Bitácora (HU04)
  consultarBitacora(filtro: FiltroBitacora): Promise<PaginaBitacora>;
  /** Dirección para descargar un adjunto de la bitácora (la sesión viaja en la cookie). */
  urlAdjunto(id: number): string;

  /** Solo en modo simulado: correos enviados, para probar el enlace sin servidor de correo. */
  buzonSimulado?(): CorreoSimulado[];
}
