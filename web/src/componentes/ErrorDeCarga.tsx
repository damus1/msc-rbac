import { causaDeError, codigoDeError, explicacion } from './estadoError';
import { avisarSesionTerminada } from './sesion';

interface Props {
  /** Qué no se pudo cargar, tal como lo diría la pantalla: "las solicitudes", "la ficha de lrojas". */
  que: string;
  error: unknown;
  onReintentar?: () => void;
}

/**
 * Estado de error propio de cada pantalla (A1): reemplaza a la lista o al formulario cuando su carga falla, en vez de
 * mostrar una lista vacía que parecería un resultado válido. Dice qué falló, por qué y qué hacer, según la causa.
 */
export function ErrorDeCarga({ que, error, onReintentar }: Props) {
  const causa = causaDeError(error);
  const { titulo, queHacer } = explicacion[causa];
  const codigo = codigoDeError(error);

  return (
    <div className="estado-error" role="alert" data-causa={causa}>
      <p className="estado-error-titulo">No se pudo cargar {que}.</p>
      <p>{titulo}</p>
      <p className="mut">{queHacer}</p>
      {codigo && <p className="mut nota">Código para TI: {codigo}</p>}
      <div className="fila">
        {causa === 'sesion' ? (
          <button type="button" className="btn" onClick={avisarSesionTerminada}>
            Ingresar de nuevo
          </button>
        ) : (
          onReintentar &&
          causa !== 'permiso' && (
            <button type="button" className="btn" onClick={onReintentar}>
              Reintentar
            </button>
          )
        )}
      </div>
    </div>
  );
}
