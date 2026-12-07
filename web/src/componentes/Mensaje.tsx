import { ErrorApi } from '../api';

interface Props {
  tipo: 'error' | 'ok';
  texto: string;
}

export function Mensaje({ tipo, texto }: Props) {
  return (
    <div className={tipo === 'error' ? 'msg msg-error' : 'msg msg-ok'} role={tipo === 'error' ? 'alert' : 'status'}>
      {texto}
    </div>
  );
}

/** Convierte cualquier error en un texto para el usuario, con su código ERR-xx si lo tiene. */
export function textoDeError(e: unknown): string {
  if (e instanceof ErrorApi) return e.codigo.startsWith('ERR') ? `${e.codigo}: ${e.message}` : e.message;
  return 'No se pudo conectar con el servidor. Revise su conexión e intente nuevamente.';
}
