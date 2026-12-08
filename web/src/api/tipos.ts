// Contrato entre el portal y la API (ver docs/CONTRATO-API-H1.md).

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
  /** Solo en modo simulado: correos enviados, para probar el enlace sin servidor de correo. */
  buzonSimulado?(): CorreoSimulado[];
}
