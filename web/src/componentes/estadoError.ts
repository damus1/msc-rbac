import { ErrorApi } from '../api';

/** Por qué falló una carga. Cada causa tiene su propio texto y su propia acción en la pantalla. */
export type CausaError = 'conexion' | 'sesion' | 'permiso' | 'no-existe' | 'servidor' | 'datos';

export function causaDeError(e: unknown): CausaError {
  if (!(e instanceof ErrorApi)) return 'conexion';
  if (e.estadoHttp === 401) return 'sesion';
  if (e.estadoHttp === 403) return 'permiso';
  if (e.estadoHttp === 404) return 'no-existe';
  if (e.estadoHttp >= 500) return 'servidor';
  return 'datos';
}

/** Qué le pasó y qué puede hacer, en palabras del usuario (sin detalles técnicos: SEC-05). */
export const explicacion: Record<CausaError, { titulo: string; queHacer: string }> = {
  conexion: {
    titulo: 'No hay conexión con el servidor.',
    queHacer: 'Revise su conexión a la red y presione Reintentar. Si sigue igual, avise a la mesa de ayuda de TI.',
  },
  sesion: {
    titulo: 'Su sesión terminó.',
    queHacer: 'Vuelva a ingresar con su usuario y contraseña.',
  },
  permiso: {
    titulo: 'Su cuenta no tiene permiso para ver esta información.',
    queHacer: 'Si cree que debería tenerlo, pida el acceso a TI con un ticket.',
  },
  'no-existe': {
    titulo: 'Lo que busca ya no existe o fue cambiado por otra persona.',
    queHacer: 'Vuelva a la lista y búsquelo de nuevo.',
  },
  servidor: {
    titulo: 'El servidor tuvo un problema al responder.',
    queHacer: 'Espere un momento y presione Reintentar. Si se repite, avise a TI con la hora del error.',
  },
  datos: {
    titulo: 'El servidor no pudo entregar la información.',
    queHacer: 'Presione Reintentar. Si se repite, avise a TI con el código que aparece abajo.',
  },
};

/** El código para la mesa de ayuda: ERR-xx de la API, o el estado HTTP. Nunca el detalle interno. */
export function codigoDeError(e: unknown): string | null {
  if (e instanceof ErrorApi) return e.codigo;
  return null;
}
