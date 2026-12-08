import { FormEvent, useState } from 'react';
import { api } from '../api';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

// Pantalla 2 · Solicitar acceso (HU15, RF-15). Solo personas que están en el directorio (ERR-01).
export function SolicitarAcceso({ onVolver }: { onVolver: () => void }) {
  const [usuario, setUsuario] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!usuario.trim()) return setError('Escriba su usuario del directorio de la empresa.');
    setCargando(true);
    setError('');
    try {
      await api.solicitarAcceso(usuario);
      setListo(true);
    } catch (err) {
      setError(textoDeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="pantalla-centrada">
      <form className="tarjeta formulario" onSubmit={enviar} noValidate>
        <h1>Solicitar acceso</h1>
        <p className="mut">
          Use el mismo usuario con que inicia sesión en su computador. TI revisará su solicitud y le enviará un enlace
          por correo.
        </p>
        {listo ? (
          <Mensaje tipo="ok" texto="Solicitud enviada. Recibirá un correo cuando TI la apruebe." />
        ) : (
          <>
            <label>
              Usuario del directorio
              <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoFocus />
            </label>
            {error && <Mensaje tipo="error" texto={error} />}
            <button className="btn" disabled={cargando}>
              {cargando ? 'Enviando…' : 'Enviar solicitud'}
            </button>
          </>
        )}
        <button type="button" className="link" onClick={onVolver}>
          ← Volver al ingreso
        </button>
      </form>
    </div>
  );
}
