import type { EstadoAviso } from './avisos';

/** Mensaje de resultado. Ante un conflicto de edición (T-17) muestra el botón para recargar los datos. */
export function Aviso({ aviso, onRecargar }: { aviso: EstadoAviso | null; onRecargar?: () => void }) {
  if (!aviso) return null;
  return (
    <div
      className={aviso.tipo === 'error' ? 'msg msg-error' : 'msg msg-ok'}
      role={aviso.tipo === 'error' ? 'alert' : 'status'}
    >
      {aviso.texto}
      {aviso.conflicto && onRecargar && (
        <>
          {' '}
          <button type="button" className="link" onClick={onRecargar}>
            Recargar datos
          </button>
        </>
      )}
    </div>
  );
}
