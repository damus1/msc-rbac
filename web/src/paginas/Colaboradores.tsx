import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, Colaborador, ColaboradorResumen, Perfil } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';
import { fecha } from '../componentes/formato';
import { TablaPermisos } from '../componentes/TablaPermisos';

// Pantalla 5 · Colaboradores (HU05, HU06, HU08; T-16). Buscar, ver permisos efectivos, asignar o quitar
// perfiles y dar de baja. Cada cambio envía la "marca" leída: si otro admin cambió al colaborador entre
// medio, la API responde 409 (ERR-05) y no guarda nada (T-17).
export function Colaboradores() {
  const [texto, setTexto] = useState('');
  const [lista, setLista] = useState<ColaboradorResumen[] | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const buscar = useCallback(async (t: string) => {
    setErrorCarga(null);
    try {
      setLista(await api.listarColaboradores(t));
    } catch (err) {
      setLista(null);
      setErrorCarga(err);
    }
  }, []);

  useEffect(() => {
    void buscar('');
  }, [buscar]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    void buscar(texto);
  }

  return (
    <>
      <header>
        <h1>Colaboradores</h1>
        <p className="mut">Busque a una persona para ver sus permisos, asignarle perfiles o darla de baja.</p>
      </header>
      <Aviso aviso={aviso} />
      <section className="tarjeta">
        <form className="fila" onSubmit={enviar} role="search">
          <label className="crece">
            Buscar por usuario, nombre o departamento
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Ej.: lrojas, García, Finanzas"
            />
          </label>
          <button className="btn">Buscar</button>
        </form>
        {errorCarga ? (
          <ErrorDeCarga que="la lista de colaboradores" error={errorCarga} onReintentar={() => void buscar(texto)} />
        ) : lista === null ? (
          <p className="mut">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="mut">No hay colaboradores que coincidan.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Departamento</th>
                  <th>Estado</th>
                  <th>Perfiles</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.usuario} className={c.usuario === elegido ? 'seleccionada' : undefined}>
                    <td>
                      {c.nombre} <span className="mut">({c.usuario})</span>
                    </td>
                    <td>{c.departamento}</td>
                    <td>
                      <span className={c.estado === 'ACTIVO' ? 'tag ok' : 'tag peligro'}>{c.estado}</span>
                    </td>
                    <td>{c.perfiles.join(', ') || <span className="mut">Sin perfiles</span>}</td>
                    <td>
                      <button className="btn sec" onClick={() => setElegido(c.usuario)} aria-label={`Ver ${c.usuario}`}>
                        Ver
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {elegido && <Detalle key={elegido} usuario={elegido} onCambio={() => void buscar(texto)} />}
    </>
  );
}

function Detalle({ usuario, onCambio }: { usuario: string; onCambio: () => void }) {
  const [c, setC] = useState<Colaborador | null>(null);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [nuevoPerfil, setNuevoPerfil] = useState<number | ''>('');
  const [motivoBaja, setMotivoBaja] = useState('');
  const [confirmarBaja, setConfirmarBaja] = useState(false);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const [col, per] = await Promise.all([api.obtenerColaborador(usuario), api.listarPerfiles()]);
      setC(col);
      setPerfiles(per);
      setNuevoPerfil('');
    } catch (err) {
      setErrorCarga(err);
    }
  }, [usuario]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function accion(hacer: () => Promise<void>, exito: string) {
    try {
      await hacer();
      setAviso(avisoOk(exito));
      await cargar();
      onCambio();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  async function recargar() {
    setAviso(null);
    setC(null); // se muestra "Cargando…" hasta tener los datos frescos, para no editar sobre datos viejos
    await cargar();
  }

  if (!c)
    return (
      <section className="tarjeta">
        <Aviso aviso={aviso} />
        {errorCarga ? (
          <ErrorDeCarga que={`la ficha de ${usuario}`} error={errorCarga} onReintentar={() => void recargar()} />
        ) : (
          <p className="mut">Cargando…</p>
        )}
      </section>
    );

  const activo = c.estado === 'ACTIVO';
  const disponibles = perfiles.filter((p) => !c.perfiles.some((a) => a.idPerfil === p.id));

  return (
    <section className="tarjeta detalle" aria-label={`Detalle de ${c.usuario}`}>
      <div className="fila entre">
        <div>
          <h2>
            {c.nombre} <span className="mut">({c.usuario})</span>
          </h2>
          <p className="mut">
            {c.departamento} · <span className={activo ? 'tag ok' : 'tag peligro'}>{c.estado}</span> ·{' '}
            {c.tieneCuenta ? 'con cuenta en el portal' : 'sin cuenta en el portal'}
          </p>
        </div>
      </div>
      <Aviso aviso={aviso} onRecargar={recargar} />

      <h3>Perfiles asignados</h3>
      {c.perfiles.length === 0 ? (
        <p className="mut">Sin perfiles.</p>
      ) : (
        <ul className="lista-perfiles">
          {c.perfiles.map((p) => (
            <li key={p.idPerfil}>
              <span>
                {p.nombre} <span className="mut">v{p.version}</span>
              </span>
              {activo && (
                <button
                  className="btn sec"
                  onClick={() =>
                    accion(() => api.quitarPerfil(c.usuario, p.idPerfil, c.marca), `Se quitó ${p.nombre}.`)
                  }
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {activo && (
        <div className="fila">
          <label className="crece">
            Asignar perfil
            <select value={nuevoPerfil} onChange={(e) => setNuevoPerfil(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Elija un perfil…</option>
              {disponibles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} (v{p.version}) · {p.departamento}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn"
            disabled={nuevoPerfil === ''}
            onClick={() =>
              nuevoPerfil !== '' &&
              accion(
                () => api.asignarPerfil(c.usuario, nuevoPerfil, c.marca),
                'Perfil asignado. Los permisos ya están vigentes.',
              )
            }
          >
            Asignar
          </button>
        </div>
      )}

      <h3>Permisos efectivos</h3>
      <TablaPermisos
        permisos={c.permisos}
        vacio={activo ? 'No tiene permisos.' : 'Colaborador desactivado: no tiene permisos efectivos.'}
      />

      {c.excepciones.length > 0 && (
        <>
          <h3>Excepciones</h3>
          <ul className="lista-perfiles">
            {c.excepciones.map((e) => (
              <li key={e.id}>
                <span>
                  {e.tipo === 'CONCESION' ? 'Concesión' : 'Retiro'} de {e.sistema} / {e.perfilLegado} hasta{' '}
                  {fecha(e.termina)} <span className="mut">· ticket {e.ticket}</span>
                </span>
                <span className="tag info">{e.estado}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {activo && (
        <div className="zona-baja">
          <h3>Dar de baja</h3>
          <p className="mut">
            Quita todos los permisos de inmediato. Lo normal es que la baja llegue sola desde el directorio (AD); úsela
            si el aviso de RR. HH. no llegó a tiempo.
          </p>
          {!confirmarBaja ? (
            <button className="btn peligro" onClick={() => setConfirmarBaja(true)}>
              Dar de baja a {c.usuario}
            </button>
          ) : (
            <div className="fila">
              <label className="crece">
                Motivo de la baja (obligatorio)
                <input
                  value={motivoBaja}
                  onChange={(e) => setMotivoBaja(e.target.value)}
                  placeholder="Ej.: desvinculación informada por RR. HH."
                />
              </label>
              <button
                className="btn peligro"
                onClick={() =>
                  accion(() => api.darDeBaja(c.usuario, motivoBaja, c.marca), `${c.usuario} fue dado de baja.`)
                }
              >
                Confirmar baja
              </button>
              <button className="btn sec" onClick={() => setConfirmarBaja(false)}>
                Cancelar
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
