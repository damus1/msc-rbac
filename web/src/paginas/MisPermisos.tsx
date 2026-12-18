import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, PermisoEfectivo } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';
import { TablaPermisos } from '../componentes/TablaPermisos';

// Pantalla 8 · Mis permisos (HU14, RF-14, T-21). Solo lectura: no hay botones para modificar (CP-15).
// Incluye el cambio de contraseña con sesión iniciada (HU18).
export function MisPermisos() {
  const [lista, setLista] = useState<PermisoEfectivo[] | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargar = useCallback(() => {
    setErrorCarga(null);
    setLista(null);
    api.misPermisos().then(setLista).catch(setErrorCarga);
  }, []);

  useEffect(cargar, [cargar]);

  return (
    <>
      <header>
        <h1>Mis permisos</h1>
        <p className="mut">Solo lectura. Si necesita un cambio, pídalo a TI con un ticket.</p>
      </header>
      <section className="tarjeta" aria-label="Permisos">
        {errorCarga ? (
          <ErrorDeCarga que="sus permisos" error={errorCarga} onReintentar={cargar} />
        ) : lista === null ? (
          <p className="mut">Cargando sus permisos…</p>
        ) : (
          <TablaPermisos permisos={lista} vacio="No tiene permisos asignados." />
        )}
      </section>
      <CambiarContrasena />
    </>
  );
}

function CambiarContrasena() {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (nueva !== repetir) return setAviso({ tipo: 'error', texto: 'Las contraseñas nuevas no coinciden.' });
    try {
      await api.cambiarContrasena(actual, nueva);
      setActual('');
      setNueva('');
      setRepetir('');
      setAviso(avisoOk('Su contraseña fue cambiada. Las sesiones abiertas en otros equipos se cerraron.'));
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  return (
    <section className="tarjeta">
      <h2>Cambiar contraseña</h2>
      <form className="formulario" onSubmit={guardar} noValidate>
        <label>
          Contraseña actual
          <input
            type="password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <label>
          Contraseña nueva
          <input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" />
        </label>
        <label>
          Repetir contraseña nueva
          <input
            type="password"
            value={repetir}
            onChange={(e) => setRepetir(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <p className="mut nota">Al menos 12 caracteres, sin su nombre de usuario y no solo números.</p>
        <Aviso aviso={aviso} />
        <button className="btn">Cambiar contraseña</button>
      </form>
    </section>
  );
}
