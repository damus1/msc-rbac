import { FormEvent, useState } from 'react';
import { api, Sesion, usandoSimulada } from '../api';
import { Logo } from '../componentes/Marco';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

interface Props {
  /** Mensaje al llegar, por ejemplo cuando la sesión terminó mientras se usaba el portal. */
  avisoInicial?: string;
  onIngreso: (s: Sesion) => void;
  onSolicitar: () => void;
  onActivar: () => void;
  onOlvido: () => void;
  onReenviar: () => void;
}

// Pantalla 1 · Ingreso (HU13, RF-13). Mismo mensaje para usuario o contraseña incorrectos (no enumeración).
export function Ingreso({ avisoInicial = '', onIngreso, onSolicitar, onActivar, onOlvido, onReenviar }: Props) {
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState(avisoInicial);
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario.trim() || !contrasena) return setError('Escriba su usuario y su contraseña.');
    setCargando(true);
    setError('');
    try {
      onIngreso(await api.ingresar(usuario, contrasena));
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="pantalla-centrada">
      <form className="tarjeta formulario" onSubmit={enviar} noValidate>
        <div className="marca oscura">
          <Logo /> Portal de Accesos
        </div>
        <h1>Ingresar</h1>
        <label>
          Usuario
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoFocus />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <Mensaje tipo="error" texto={error} />}
        <button className="btn" disabled={cargando}>
          {cargando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <div className="enlaces">
          <button type="button" className="link" onClick={onOlvido}>
            Olvidé mi contraseña
          </button>
          <button type="button" className="link" onClick={onSolicitar}>
            ¿Primera vez? Solicitar acceso
          </button>
          <button type="button" className="link" onClick={onActivar}>
            Tengo un enlace para crear mi contraseña
          </button>
          <button type="button" className="link" onClick={onReenviar}>
            Mi enlace venció: pedir otro
          </button>
        </div>
        {usandoSimulada && (
          <p className="nota">
            Modo de prueba: use rsalas o lrojas con la contraseña <code>Puerto.Seguro.2026</code>.
          </p>
        )}
      </form>
    </div>
  );
}
