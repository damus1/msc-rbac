import { FormEvent, useState } from 'react';
import { api } from '../api';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

interface Props {
  /** activar: primera contraseña (HU17). restablecer: contraseña nueva por olvido (HU18). */
  modo: 'activar' | 'restablecer';
  tokenInicial: string;
  onVolver: () => void;
  onPedirOtro: () => void;
}

// Pantalla 3 · Crear contraseña con el enlace de un solo uso (HU17, HU18, RF-16).
// ERR-15 enlace usado o vencido, ERR-16 contraseña débil.
export function ActivarCuenta({ modo, tokenInicial, onVolver, onPedirOtro }: Props) {
  const [token, setToken] = useState(tokenInicial);
  const [contrasena, setContrasena] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!token.trim()) return setError('Falta el código del enlace.');
    if (contrasena !== repetir) return setError('Las contraseñas no coinciden.');
    setError('');
    try {
      if (modo === 'activar') await api.activarCuenta(token.trim(), contrasena);
      else await api.restablecerContrasena(token.trim(), contrasena);
      setListo(true);
    } catch (err) {
      setError(textoDeError(err));
    }
  }

  return (
    <div className="pantalla-centrada">
      <form className="tarjeta formulario" onSubmit={enviar} noValidate>
        <h1>{modo === 'activar' ? 'Crear su contraseña' : 'Crear una contraseña nueva'}</h1>
        {listo ? (
          <Mensaje
            tipo="ok"
            texto={
              modo === 'activar'
                ? 'Su cuenta está activa. Ya puede ingresar al portal.'
                : 'Su contraseña fue cambiada. Ya puede ingresar al portal.'
            }
          />
        ) : (
          <>
            <p className="mut">
              Mínimo 12 caracteres. No puede contener su usuario ni ser solo números. Nadie de TI conocerá su
              contraseña.
            </p>
            <label>
              Código del enlace
              <input value={token} onChange={(e) => setToken(e.target.value)} />
            </label>
            <label>
              Nueva contraseña
              <input
                type="password"
                value={contrasena}
                onChange={(e) => setContrasena(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label>
              Repetir contraseña
              <input
                type="password"
                value={repetir}
                onChange={(e) => setRepetir(e.target.value)}
                autoComplete="new-password"
              />
            </label>
            {error && <Mensaje tipo="error" texto={error} />}
            {error.startsWith('ERR-15') && (
              <button type="button" className="link" onClick={onPedirOtro}>
                Pedir un enlace nuevo
              </button>
            )}
            <button className="btn">Crear contraseña</button>
          </>
        )}
        <button type="button" className="link" onClick={onVolver}>
          ← Volver al ingreso
        </button>
      </form>
    </div>
  );
}
