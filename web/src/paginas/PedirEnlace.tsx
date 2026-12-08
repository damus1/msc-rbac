import { FormEvent, useState } from 'react';
import { api } from '../api';
import { BuzonPrueba } from '../componentes/BuzonPrueba';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

type Motivo = 'recuperar' | 'reenviar';

const textos: Record<Motivo, { titulo: string; explicacion: string; boton: string }> = {
  recuperar: {
    titulo: 'Olvidé mi contraseña',
    explicacion:
      'Escriba su usuario. Le enviaremos un enlace para crear una contraseña nueva. El enlace sirve una sola vez y vence en 15 minutos. Si su cuenta estaba bloqueada por intentos fallidos, también queda desbloqueada.',
    boton: 'Enviar enlace',
  },
  reenviar: {
    titulo: 'Reenviar enlace de activación',
    explicacion:
      'Si TI ya aprobó su acceso pero el enlace para crear su contraseña venció o no le llegó, escriba su usuario y le enviaremos uno nuevo. El enlace anterior deja de servir.',
    boton: 'Reenviar enlace',
  },
};

// Pantallas "Olvidé mi contraseña" y "Reenviar enlace" (HU18, RF-16).
// La respuesta es siempre la misma, exista o no el usuario, para no revelar quién tiene cuenta (SEC-05).
export function PedirEnlace({ motivo, onVolver }: { motivo: Motivo; onVolver: () => void }) {
  const [usuario, setUsuario] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(false);
  const t = textos[motivo];

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario.trim()) return setError('Escriba su usuario.');
    setCargando(true);
    setError('');
    try {
      if (motivo === 'recuperar') await api.recuperarContrasena(usuario);
      else await api.reenviarActivacion(usuario);
      setListo(true);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="pantalla-centrada">
      <div className="columna">
        <form className="tarjeta formulario" onSubmit={enviar} noValidate>
          <h1>{t.titulo}</h1>
          <p className="mut">{t.explicacion}</p>
          {listo ? (
            <Mensaje
              tipo="ok"
              texto="Si el usuario corresponde a una cuenta del portal, recibirá un correo con el enlace en unos minutos. Revise también la carpeta de correo no deseado."
            />
          ) : (
            <>
              <label>
                Usuario
                <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoFocus />
              </label>
              {error && <Mensaje tipo="error" texto={error} />}
              <button className="btn" disabled={cargando}>
                {cargando ? 'Enviando…' : t.boton}
              </button>
            </>
          )}
          <button type="button" className="link" onClick={onVolver}>
            ← Volver al ingreso
          </button>
        </form>
        {listo && <BuzonPrueba para={usuario} />}
      </div>
    </div>
  );
}
