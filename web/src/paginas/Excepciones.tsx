import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api, ColaboradorResumen, EstadoExcepcion, Excepcion, PermisoLegado, Sesion, TipoExcepcion } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';
import { enDias, fecha, tamano } from '../componentes/formato';

// Pantalla 9 · Excepciones (HU09, HU10; T-19). Concesión (dar un permiso extra) o retiro (quitar uno del perfil),
// siempre con fecha de término (máx. 180 días, ERR-11), motivo, ticket y respaldo. La aprueba un admin distinto
// del que la pidió (ERR-04). Según la entrevista con el profesor: plazos estándar en un desplegable o una fecha
// personalizada con calendario, y adjuntos de cualquier tipo habitual (correo de Outlook, PDF, Word o imagen).

const PLAZOS = [
  { dias: 7, texto: '7 días' },
  { dias: 30, texto: '30 días' },
  { dias: 90, texto: '90 días' },
  { dias: 180, texto: '180 días (máximo)' },
];
const EXTENSIONES = ['.msg', '.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ARCHIVOS = 5;

export function Excepciones({ sesion }: { sesion: Sesion }) {
  const [filtro, setFiltro] = useState<EstadoExcepcion | 'TODAS'>('PENDIENTE');
  const [lista, setLista] = useState<Excepcion[] | null>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [rechazando, setRechazando] = useState<number | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');

  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setLista(await api.listarExcepciones(filtro));
    } catch (err) {
      setLista(null);
      setErrorCarga(err);
    }
  }, [filtro]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function decidir(hacer: () => Promise<void>, exito: string) {
    try {
      await hacer();
      setAviso(avisoOk(exito));
      setRechazando(null);
      setMotivoRechazo('');
      await cargar();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  return (
    <>
      <header>
        <h1>Excepciones</h1>
        <p className="mut">
          Permisos fuera del perfil, por un tiempo limitado. Las aprueba un administrador distinto del que las pide.
        </p>
      </header>
      <NuevaExcepcion
        onCreada={(texto) => {
          setAviso(avisoOk(texto));
          setFiltro('PENDIENTE');
          void cargar();
        }}
      />
      <Aviso aviso={aviso} onRecargar={() => void cargar()} />
      <section className="tarjeta" aria-label="Lista de excepciones">
        <div className="fila entre">
          <h2>Solicitudes de excepción</h2>
          <label>
            Mostrar
            <select value={filtro} onChange={(e) => setFiltro(e.target.value as EstadoExcepcion | 'TODAS')}>
              <option value="PENDIENTE">Pendientes de aprobar</option>
              <option value="APROBADA">Aprobadas (vigentes)</option>
              <option value="TODAS">Todas</option>
            </select>
          </label>
        </div>
        {errorCarga ? (
          <ErrorDeCarga que="las excepciones" error={errorCarga} onReintentar={() => void cargar()} />
        ) : lista === null ? (
          <p className="mut">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="mut">No hay excepciones en esta lista.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Excepción</th>
                  <th>Hasta</th>
                  <th>Motivo y respaldo</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((e) => {
                  const propia = e.solicitadaPor === sesion.usuario;
                  return (
                    <tr key={e.id}>
                      <td>
                        {e.nombreColaborador} <span className="mut">({e.usuario})</span>
                      </td>
                      <td>
                        <span className={e.tipo === 'CONCESION' ? 'tag ok' : 'tag peligro'}>
                          {e.tipo === 'CONCESION' ? 'Concesión' : 'Retiro'}
                        </span>{' '}
                        {e.sistema} / {e.perfilLegado}
                      </td>
                      <td>{fecha(e.termina)}</td>
                      <td>
                        {e.motivo} <span className="mut">· ticket {e.ticket}</span>
                        {e.adjuntos.length > 0 && (
                          <div className="mut">
                            📎 {e.adjuntos.map((a) => `${a.nombre} (${tamano(a.bytes)})`).join(', ')}
                          </div>
                        )}
                        <div className="mut">Pedida por {e.solicitadaPor}</div>
                      </td>
                      <td>
                        <span className="tag info">{e.estado}</span>
                      </td>
                      <td className="acciones">
                        {e.estado === 'PENDIENTE' &&
                          (propia ? (
                            <span className="mut">Pedida por usted: la aprueba otro administrador.</span>
                          ) : rechazando === e.id ? (
                            <div className="fila">
                              <input
                                aria-label="Motivo del rechazo"
                                value={motivoRechazo}
                                onChange={(ev) => setMotivoRechazo(ev.target.value)}
                                placeholder="Motivo del rechazo"
                              />
                              <button
                                className="btn peligro"
                                onClick={() =>
                                  decidir(() => api.rechazarExcepcion(e.id, motivoRechazo), 'Excepción rechazada.')
                                }
                              >
                                Rechazar
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                className="btn verde"
                                onClick={() =>
                                  decidir(
                                    () => api.aprobarExcepcion(e.id),
                                    `Excepción aprobada: vigente hasta el ${fecha(e.termina)}.`,
                                  )
                                }
                              >
                                Aprobar
                              </button>
                              <button className="btn sec" onClick={() => setRechazando(e.id)}>
                                Rechazar…
                              </button>
                            </>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function NuevaExcepcion({ onCreada }: { onCreada: (texto: string) => void }) {
  const [personas, setPersonas] = useState<ColaboradorResumen[]>([]);
  const [catalogo, setCatalogo] = useState<PermisoLegado[]>([]);
  const [usuario, setUsuario] = useState('');
  const [tipo, setTipo] = useState<TipoExcepcion>('CONCESION');
  const [permiso, setPermiso] = useState('');
  const [plazo, setPlazo] = useState<string>('30');
  const [fechaPropia, setFechaPropia] = useState('');
  const [motivo, setMotivo] = useState('');
  const [ticket, setTicket] = useState('');
  const [adjuntos, setAdjuntos] = useState<File[]>([]);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const selectorArchivos = useRef<HTMLInputElement>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargarListas = useCallback(() => {
    setErrorCarga(null);
    Promise.all([api.listarColaboradores(''), api.catalogoPermisos()])
      .then(([p, c]) => {
        setPersonas(p.filter((x) => x.estado === 'ACTIVO'));
        setCatalogo(c);
      })
      .catch(setErrorCarga);
  }, []);

  useEffect(cargarListas, [cargarListas]);

  const termina = plazo === 'PERSONALIZADO' ? fechaPropia : enDias(Number(plazo));

  function agregarArchivos(lista: FileList | null) {
    if (!lista) return;
    const nuevos = [...adjuntos];
    for (const f of Array.from(lista)) {
      const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
      if (!EXTENSIONES.includes(ext) || f.size > MAX_BYTES) {
        setAviso({ tipo: 'error', texto: `ERR-10: El archivo ${f.name} supera el tamaño o el formato permitido.` });
        continue;
      }
      if (nuevos.length >= MAX_ARCHIVOS) {
        setAviso({ tipo: 'error', texto: `Puede adjuntar hasta ${MAX_ARCHIVOS} archivos.` });
        break;
      }
      if (!nuevos.some((n) => n.name === f.name)) nuevos.push(f);
    }
    setAdjuntos(nuevos);
    if (selectorArchivos.current) selectorArchivos.current.value = '';
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const [idSistema, idPerfilLegado] = permiso.split(':').map(Number);
    try {
      await api.solicitarExcepcion({
        usuario,
        tipo,
        idSistema,
        idPerfilLegado,
        termina,
        motivo,
        ticket,
        adjuntos,
      });
      onCreada(`Excepción enviada para aprobación. Otro administrador debe aprobarla antes de que rija.`);
      setUsuario('');
      setPermiso('');
      setMotivo('');
      setTicket('');
      setAdjuntos([]);
      setAviso(null);
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  return (
    <section className="tarjeta">
      <h2>Pedir una excepción</h2>
      {errorCarga ? (
        <ErrorDeCarga
          que="los colaboradores y permisos del formulario"
          error={errorCarga}
          onReintentar={cargarListas}
        />
      ) : (
        <form className="rejilla-formulario" onSubmit={enviar} noValidate>
          <label>
            Colaborador
            <select value={usuario} onChange={(e) => setUsuario(e.target.value)}>
              <option value="">Elija…</option>
              {personas.map((p) => (
                <option key={p.usuario} value={p.usuario}>
                  {p.nombre} ({p.usuario})
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoExcepcion)}>
              <option value="CONCESION">Concesión: dar un permiso extra</option>
              <option value="RETIRO">Retiro: quitar un permiso del perfil</option>
            </select>
          </label>
          <label>
            Permiso
            <select value={permiso} onChange={(e) => setPermiso(e.target.value)}>
              <option value="">Elija…</option>
              {catalogo.map((c) => (
                <option key={`${c.idSistema}:${c.idPerfilLegado}`} value={`${c.idSistema}:${c.idPerfilLegado}`}>
                  {c.sistema} / {c.perfilLegado}
                </option>
              ))}
            </select>
          </label>
          <label>
            Plazo
            <select value={plazo} onChange={(e) => setPlazo(e.target.value)}>
              {PLAZOS.map((p) => (
                <option key={p.dias} value={p.dias}>
                  {p.texto}
                </option>
              ))}
              <option value="PERSONALIZADO">Personalizado (elegir fecha)</option>
            </select>
          </label>
          <label>
            Fecha de término
            {plazo === 'PERSONALIZADO' ? (
              <input
                type="date"
                min={enDias(1)}
                max={enDias(180)}
                value={fechaPropia}
                onChange={(e) => setFechaPropia(e.target.value)}
              />
            ) : (
              <input value={fecha(termina)} readOnly aria-readonly="true" className="solo-lectura" />
            )}
          </label>
          <label>
            Ticket
            <input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="Ej.: TI-1234" />
          </label>
          <label className="ancho">
            Motivo
            <input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej.: reemplazo en facturación durante vacaciones"
            />
          </label>
          <div className="ancho">
            <label>
              Respaldo (correo de Outlook .msg, PDF, Word o imagen; hasta {MAX_ARCHIVOS} archivos de 5 MB)
              <input
                ref={selectorArchivos}
                type="file"
                multiple
                accept={EXTENSIONES.join(',')}
                onChange={(e) => agregarArchivos(e.target.files)}
              />
            </label>
            {adjuntos.length > 0 && (
              <ul className="lista-perfiles">
                {adjuntos.map((a) => (
                  <li key={a.name}>
                    <span>
                      📎 {a.name} <span className="mut">({tamano(a.size)})</span>
                    </span>
                    <button
                      type="button"
                      className="btn sec"
                      onClick={() => setAdjuntos(adjuntos.filter((x) => x !== a))}
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ancho">
            <Aviso aviso={aviso} />
            <button className="btn">Enviar para aprobación</button>
          </div>
        </form>
      )}
    </section>
  );
}
