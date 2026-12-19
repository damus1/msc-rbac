import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, EventoBitacora, FiltroBitacora, PaginaBitacora } from '../api';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';
import { tamano } from '../componentes/formato';

// Pantalla · Bitácora de auditoría (HU04, RF-06). Consulta de solo lectura de rbac.evento_auditoria, una tabla
// ledger que no admite cambios ni borrados: es la fuente de verdad de quién cambió qué, cuándo y por qué.
// Filtros: colaborador, tipo de evento, rango de fechas y ticket (GET /api/bitacora).

/** Nombre legible de cada tipo de evento que escribe el sistema. */
const TIPOS: Record<string, { texto: string; clase: string }> = {
  ACCESO_APROBADO: { texto: 'Acceso aprobado', clase: 'ok' },
  ALTA_POR_DIRECTORIO: { texto: 'Alta por el directorio', clase: 'ok' },
  CUENTA_ACTIVADA: { texto: 'Cuenta activada', clase: 'ok' },
  PERFIL_ASIGNADO: { texto: 'Perfil asignado', clase: 'ok' },
  PERFILES_CLONADOS: { texto: 'Perfiles clonados', clase: 'ok' },
  PERFIL_VERSIONADO: { texto: 'Perfil con versión nueva', clase: 'info' },
  PERFIL_QUITADO: { texto: 'Perfil quitado', clase: 'aviso' },
  PERFIL_CREADO: { texto: 'Perfil creado', clase: 'ok' },
  PERFIL_DESACTIVADO: { texto: 'Perfil desactivado', clase: 'aviso' },
  PERFIL_ACTIVADO: { texto: 'Perfil activado', clase: 'ok' },
  DEPARTAMENTO_CREADO: { texto: 'Departamento creado', clase: 'ok' },
  DEPARTAMENTO_RENOMBRADO: { texto: 'Departamento renombrado', clase: 'info' },
  DEPARTAMENTO_DESACTIVADO: { texto: 'Departamento desactivado', clase: 'aviso' },
  DEPARTAMENTO_ACTIVADO: { texto: 'Departamento activado', clase: 'ok' },
  RECERTIFICACION_ABIERTA: { texto: 'Recertificación abierta', clase: 'info' },
  ACCESO_CONFIRMADO: { texto: 'Acceso confirmado', clase: 'ok' },
  ACCESO_REVOCADO: { texto: 'Acceso revocado', clase: 'peligro' },
  RECERTIFICACION_CERRADA: { texto: 'Recertificación cerrada', clase: 'info' },
  EXCEPCION_SOLICITADA: { texto: 'Excepción solicitada', clase: 'info' },
  EXCEPCION_APROBADA: { texto: 'Excepción aprobada', clase: 'ok' },
  EXCEPCION_RECHAZADA: { texto: 'Excepción rechazada', clase: 'aviso' },
  INTENTO_AUTOAPROBACION: { texto: 'Intento de autoaprobación', clase: 'peligro' },
  BAJA_MANUAL: { texto: 'Baja manual', clase: 'peligro' },
  BAJA_POR_DIRECTORIO: { texto: 'Baja por el directorio', clase: 'peligro' },
  CONTRASENA_CAMBIADA: { texto: 'Contraseña cambiada', clase: 'info' },
  CONTRASENA_RESTABLECIDA: { texto: 'Contraseña restablecida', clase: 'info' },
  CARGA_INICIAL: { texto: 'Carga inicial', clase: 'info' },
  LOGIN_FALLIDO: { texto: 'Ingreso fallido', clase: 'aviso' },
  ACCESO_DENEGADO: { texto: 'Acceso denegado', clase: 'peligro' },
};

/** Nombre legible de los datos del detalle de un evento. */
const DATOS: Record<string, string> = {
  idPerfil: 'Perfil (id)',
  idDepartamento: 'Departamento (id)',
  nombre: 'Nombre',
  anterior: 'Nombre anterior',
  idCampana: 'Campaña (id)',
  idItem: 'Acceso revisado (id)',
  acceso: 'Acceso',
  accesos: 'Accesos a revisar',
  confirmados: 'Confirmados',
  revocados: 'Revocados',
  perfiles: 'Perfiles elegidos',
  intento: 'Intento fallido n.º',
  bloqueada: 'Cuenta bloqueada',
  metodo: 'Método',
  ruta: 'Ruta',
  version: 'Versión',
  aplicarA: 'Se aplicó a',
  idExcepcion: 'Excepción (id)',
  tipo: 'Tipo',
  origen: 'Origen',
  idSolicitud: 'Solicitud (id)',
  solicitadaPor: 'Pedida por',
  fechaDirectorio: 'Fecha informada por el directorio',
  perfilesCerrados: 'Perfiles cerrados',
  excepcionesRevocadas: 'Excepciones revocadas',
  permisosQuitados: 'Permisos quitados',
};

const VACIO: FiltroBitacora = { usuario: '', tipo: '', desde: '', hasta: '', ticket: '', pagina: 1 };

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'medium' });

const valorLegible = (v: unknown) =>
  v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);

export function Bitacora() {
  // `editando` es lo que está escrito en el formulario; `filtro` es lo que se consultó.
  const [editando, setEditando] = useState<FiltroBitacora>(VACIO);
  const [filtro, setFiltro] = useState<FiltroBitacora>(VACIO);
  const [pagina, setPagina] = useState<PaginaBitacora | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [errorFechas, setErrorFechas] = useState('');

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    setPagina(null);
    try {
      setPagina(await api.consultarBitacora(filtro));
    } catch (err) {
      setErrorCarga(err);
    }
  }, [filtro]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function buscar(e: FormEvent) {
    e.preventDefault();
    if (editando.desde && editando.hasta && editando.hasta < editando.desde) {
      setErrorFechas('ERR-03: La fecha "hasta" no puede ser anterior a la fecha "desde".');
      return;
    }
    setErrorFechas('');
    setAbierto(null);
    setFiltro({ ...editando, pagina: 1 });
  }

  function limpiar() {
    setErrorFechas('');
    setAbierto(null);
    setEditando(VACIO);
    setFiltro(VACIO);
  }

  const irA = (n: number) => {
    setAbierto(null);
    setFiltro({ ...filtro, pagina: n });
  };

  const cambiar = (campo: keyof FiltroBitacora) => (e: { target: { value: string } }) =>
    setEditando({ ...editando, [campo]: e.target.value });

  const totalPaginas = pagina ? Math.max(1, Math.ceil(pagina.total / pagina.tamano)) : 1;
  const primero = pagina && pagina.total > 0 ? (pagina.pagina - 1) * pagina.tamano + 1 : 0;
  const ultimo = pagina ? Math.min(pagina.total, pagina.pagina * pagina.tamano) : 0;

  return (
    <>
      <header>
        <h1>Bitácora de auditoría</h1>
        <p className="mut">
          Cada cambio de accesos queda registrado: quién lo hizo, cuándo, a quién y por qué. Nadie puede modificar ni
          borrar estos registros.
        </p>
      </header>

      <section className="tarjeta" aria-label="Filtros de la bitácora">
        <form className="rejilla-formulario" onSubmit={buscar} noValidate>
          <label>
            Colaborador (usuario)
            <input value={editando.usuario} onChange={cambiar('usuario')} placeholder="Ej.: lrojas" />
          </label>
          <label>
            Tipo de evento
            <select value={editando.tipo} onChange={cambiar('tipo')}>
              <option value="">Todos</option>
              {Object.entries(TIPOS).map(([codigo, t]) => (
                <option key={codigo} value={codigo}>
                  {t.texto}
                </option>
              ))}
            </select>
          </label>
          <label>
            Desde
            <input type="date" value={editando.desde} onChange={cambiar('desde')} />
          </label>
          <label>
            Hasta
            <input type="date" value={editando.hasta} onChange={cambiar('hasta')} />
          </label>
          <label>
            Ticket
            <input value={editando.ticket} onChange={cambiar('ticket')} placeholder="Ej.: INC-1042" />
          </label>
          <div className="fila">
            <button className="btn" type="submit">
              Buscar
            </button>
            <button className="btn sec" type="button" onClick={limpiar}>
              Limpiar filtros
            </button>
          </div>
        </form>
        {errorFechas && (
          <p className="msg msg-error" role="alert">
            {errorFechas}
          </p>
        )}
      </section>

      <section className="tarjeta" aria-label="Eventos de la bitácora">
        {errorCarga ? (
          <ErrorDeCarga que="la bitácora" error={errorCarga} onReintentar={() => void cargar()} />
        ) : pagina === null ? (
          <p className="mut">Cargando…</p>
        ) : pagina.total === 0 ? (
          <p className="mut">No hay eventos que cumplan estos filtros.</p>
        ) : (
          <>
            <div className="fila entre">
              <p className="mut">
                Eventos {primero} a {ultimo} de {pagina.total}, del más nuevo al más antiguo.
              </p>
              <Paginador actual={pagina.pagina} total={totalPaginas} onIr={irA} />
            </div>
            <div className="tabla-scroll">
              <table className="tabla-bitacora">
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Evento</th>
                    <th>Colaborador</th>
                    <th>Hecho por</th>
                    <th>Motivo y ticket</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pagina.eventos.map((e) => (
                    <Fila
                      key={e.id}
                      evento={e}
                      abierto={abierto === e.id}
                      onAlternar={() => setAbierto(abierto === e.id ? null : e.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="fila entre">
              <span />
              <Paginador actual={pagina.pagina} total={totalPaginas} onIr={irA} />
            </div>
          </>
        )}
      </section>
    </>
  );
}

function Fila({
  evento: e,
  abierto,
  onAlternar,
}: {
  evento: EventoBitacora;
  abierto: boolean;
  onAlternar: () => void;
}) {
  const tipo = TIPOS[e.tipo];
  const datos = Object.entries(e.detalle ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return (
    <>
      <tr className={abierto ? 'seleccionada' : undefined}>
        <td>{fechaHora(e.fechaUtc)}</td>
        <td>
          <span className={`tag ${tipo?.clase ?? 'info'}`}>{tipo?.texto ?? e.tipo}</span>
        </td>
        <td>
          {e.usuario ? (
            <>
              {e.nombreColaborador ?? e.usuario} <span className="mut">({e.usuario})</span>
            </>
          ) : (
            <span className="mut">—</span>
          )}
        </td>
        <td>{e.operador ?? <span className="mut">—</span>}</td>
        <td>
          {e.justificacion ?? <span className="mut">Sin motivo</span>}
          {e.ticket && <span className="mut"> · ticket {e.ticket}</span>}
          {e.adjuntos.length > 0 && <div className="mut">📎 {e.adjuntos.length} adjunto(s)</div>}
        </td>
        <td className="acciones">
          <button className="btn sec" type="button" aria-expanded={abierto} onClick={onAlternar}>
            {abierto ? 'Ocultar' : 'Ver detalle'}
          </button>
        </td>
      </tr>
      {abierto && (
        <tr>
          <td colSpan={6}>
            <dl className="detalle-evento">
              <dt>Código del evento</dt>
              <dd>
                <code>{e.tipo}</code> · n.º {e.id}
              </dd>
              <dt>Operación</dt>
              <dd>
                <code>{e.idOperacion}</code>
              </dd>
              {datos.map(([clave, valor]) => (
                <Dato key={clave} nombre={DATOS[clave] ?? clave} valor={valorLegible(valor)} />
              ))}
              {e.anulaA !== null && <Dato nombre="Anula al evento" valor={`n.º ${e.anulaA}`} />}
              {e.adjuntos.length > 0 && (
                <>
                  <dt>Adjuntos</dt>
                  <dd>
                    {e.adjuntos.map((a) => (
                      <div key={a.id}>
                        <a className="link" href={api.urlAdjunto(a.id)} download={a.nombre}>
                          {a.nombre}
                        </a>{' '}
                        <span className="mut">({tamano(a.bytes)})</span>
                      </div>
                    ))}
                  </dd>
                </>
              )}
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <>
      <dt>{nombre}</dt>
      <dd>{valor}</dd>
    </>
  );
}

function Paginador({ actual, total, onIr }: { actual: number; total: number; onIr: (n: number) => void }) {
  if (total <= 1) return null;
  return (
    <nav className="fila" aria-label="Páginas de la bitácora">
      <button className="btn sec" type="button" disabled={actual <= 1} onClick={() => onIr(actual - 1)}>
        Anterior
      </button>
      <span className="mut">
        Página {actual} de {total}
      </span>
      <button className="btn sec" type="button" disabled={actual >= total} onClick={() => onIr(actual + 1)}>
        Siguiente
      </button>
    </nav>
  );
}
