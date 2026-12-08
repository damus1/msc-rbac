import { useEffect, useState } from 'react';
import { api, PermisoEfectivo } from '../api';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

// Pantalla 8 · Mis permisos (HU14, RF-14). Solo lectura: no hay botones para modificar (CP-15).
export function MisPermisos() {
  const [lista, setLista] = useState<PermisoEfectivo[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .misPermisos()
      .then(setLista)
      .catch((err) => {
        setLista([]);
        setError(textoDeError(err));
      });
  }, []);

  return (
    <>
      <header>
        <h1>Mis permisos</h1>
        <p className="mut">Solo lectura. Si necesita un cambio, pídalo a TI con un ticket.</p>
      </header>
      {error && <Mensaje tipo="error" texto={error} />}
      <section className="tarjeta">
        {lista === null ? (
          <p className="mut">Cargando sus permisos…</p>
        ) : lista.length === 0 ? (
          <p className="mut">No tiene permisos asignados.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Aplicación</th>
                  <th>Perfil</th>
                  <th>Origen</th>
                  <th>Vence</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.sistema + p.perfil}>
                    <td>{p.sistema}</td>
                    <td>{p.perfil}</td>
                    <td>
                      <span className={p.origen === 'EXCEPCION' ? 'tag aviso' : 'tag info'}>{p.origen}</span>{' '}
                      <span className="mut">{p.detalle}</span>
                    </td>
                    <td>{p.vence ? new Date(p.vence).toLocaleDateString('es-CL') : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
