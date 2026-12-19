import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ColaboradorResumen, Comparacion, PermisoEfectivo } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';

// Pantalla 6 · Comparar y clonar (HU07, T-18). Compara los permisos de dos personas y copia los perfiles de la
// referencia al destino. Nunca copia excepciones. Exige motivo y ticket (ERR-03); no permite la misma persona (ERR-07).
// HU08: el operador elige cuáles perfiles de la referencia se copian (por defecto, todos).
export function Comparar() {
  const [personas, setPersonas] = useState<ColaboradorResumen[]>([]);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [resultado, setResultado] = useState<Comparacion | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ticket, setTicket] = useState('');
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);

  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargarPersonas = useCallback(() => {
    setErrorCarga(null);
    api
      .listarColaboradores('')
      .then((l) => setPersonas(l.filter((p) => p.estado === 'ACTIVO')))
      .catch(setErrorCarga);
  }, []);

  useEffect(cargarPersonas, [cargarPersonas]);

  const mismaPersona = a !== '' && a === b;

  async function comparar(e?: FormEvent) {
    e?.preventDefault();
    try {
      const r = await api.compararColaboradores(a, b);
      setResultado(r);
      setElegidos(new Set(r.a.perfiles.map((p) => p.idPerfil)));
      setAviso(null);
    } catch (err) {
      setResultado(null);
      setAviso(avisoDeError(err));
    }
  }

  async function clonar() {
    try {
      await api.clonarPerfiles(a, b, motivo, ticket, [...elegidos]);
      setAviso(avisoOk(`Se copiaron los perfiles de ${a} a ${b}. Las excepciones no se copian.`));
      setMotivo('');
      setTicket('');
      await comparar();
      setAviso(avisoOk(`Se copiaron los perfiles de ${a} a ${b}. Las excepciones no se copian.`));
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  const clave = (p: PermisoEfectivo) => `${p.sistema}/${p.perfil}`;
  const enA = new Set(resultado?.a.permisos.map(clave));
  const enB = new Set(resultado?.b.permisos.map(clave));
  const todas = [...new Set([...enA, ...enB])].sort();

  return (
    <>
      <header>
        <h1>Comparar y clonar</h1>
        <p className="mut">
          Compare a una persona de referencia con otra, y copie los perfiles de la referencia (por ejemplo, para alguien
          que asume el mismo cargo).
        </p>
      </header>
      <Aviso aviso={aviso} />
      {errorCarga && (
        <section className="tarjeta">
          <ErrorDeCarga
            que="la lista de colaboradores para comparar"
            error={errorCarga}
            onReintentar={cargarPersonas}
          />
        </section>
      )}
      <section className="tarjeta" hidden={!!errorCarga}>
        <form className="fila" onSubmit={comparar}>
          <label className="crece">
            Referencia
            <select value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">Elija…</option>
              {personas.map((p) => (
                <option key={p.usuario} value={p.usuario}>
                  {p.nombre} ({p.usuario})
                </option>
              ))}
            </select>
          </label>
          <label className="crece">
            Destino
            <select value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">Elija…</option>
              {personas.map((p) => (
                <option key={p.usuario} value={p.usuario}>
                  {p.nombre} ({p.usuario})
                </option>
              ))}
            </select>
          </label>
          <button className="btn" disabled={!a || !b || mismaPersona}>
            Comparar
          </button>
        </form>
        {mismaPersona && <p className="mut nota">ERR-07: seleccione dos colaboradores distintos.</p>}
      </section>

      {resultado && (
        <section className="tarjeta" aria-label="Resultado de la comparación">
          <h2>Permisos</h2>
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Aplicación / perfil</th>
                  <th>{resultado.a.nombre} (referencia)</th>
                  <th>{resultado.b.nombre} (destino)</th>
                </tr>
              </thead>
              <tbody>
                {todas.map((k) => (
                  <tr key={k} className={enA.has(k) !== enB.has(k) ? 'diferencia' : undefined}>
                    <td>{k}</td>
                    <td>{enA.has(k) ? '✓' : '—'}</td>
                    <td>{enB.has(k) ? '✓' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mut">
            Perfiles de la referencia:{' '}
            {resultado.a.perfiles.map((p) => `${p.nombre} v${p.version}`).join(', ') || 'ninguno'}.
          </p>

          <h3>Clonar perfiles en {resultado.b.nombre}</h3>
          {resultado.a.perfiles.length === 0 ? (
            <p className="mut">La referencia no tiene perfiles que copiar.</p>
          ) : (
            <fieldset className="lista-casillas">
              <legend>Perfiles que se copian (las excepciones nunca se copian)</legend>
              {resultado.a.perfiles.map((p) => {
                const yaLoTiene = resultado.b.perfiles.some((x) => x.idPerfil === p.idPerfil);
                return (
                  <label key={p.idPerfil} className="casilla">
                    <input
                      type="checkbox"
                      checked={elegidos.has(p.idPerfil)}
                      onChange={() => {
                        const nuevo = new Set(elegidos);
                        if (nuevo.has(p.idPerfil)) nuevo.delete(p.idPerfil);
                        else nuevo.add(p.idPerfil);
                        setElegidos(nuevo);
                      }}
                    />
                    {p.nombre} v{p.version}
                    {yaLoTiene && <span className="mut"> · el destino ya lo tiene</span>}
                  </label>
                );
              })}
            </fieldset>
          )}
          <div className="fila">
            <label className="crece">
              Motivo (obligatorio)
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej.: asume el cargo de jefe de turno"
              />
            </label>
            <label>
              Ticket (obligatorio)
              <input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="Ej.: TI-1234" />
            </label>
            <button className="btn verde" onClick={clonar} disabled={elegidos.size === 0}>
              Clonar perfiles
            </button>
          </div>
        </section>
      )}
    </>
  );
}
