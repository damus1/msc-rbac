import { ErrorApi } from '../api';

/** Convierte cualquier error en un texto para el usuario, con su código ERR-xx si lo tiene. */
export function textoDeError(e: unknown): string {
  if (e instanceof ErrorApi) return e.codigo.startsWith('ERR') ? `${e.codigo}: ${e.message}` : e.message;
  return 'No se pudo conectar con el servidor. Revise su conexión e intente nuevamente.';
}
