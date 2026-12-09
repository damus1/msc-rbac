import { ErrorApi } from '../api';
import { textoDeError } from './textoDeError';

export interface EstadoAviso {
  tipo: 'ok' | 'error';
  texto: string;
  /** true cuando otro administrador cambió el registro (ERR-05, HTTP 409): se ofrece recargar. */
  conflicto?: boolean;
}

export const avisoOk = (texto: string): EstadoAviso => ({ tipo: 'ok', texto });
export const avisoDeError = (e: unknown): EstadoAviso => ({
  tipo: 'error',
  texto: textoDeError(e),
  conflicto: e instanceof ErrorApi && e.estadoHttp === 409,
});
