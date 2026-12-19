import { useCallback, useEffect, useState } from 'react';
import { api, CampanaDetalle, CampanaResumen, Departamento, ItemRecertificacion } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';

// Pantalla · Recertificación de accesos (HU11, RF-10). Una campaña revisa los accesos vigentes de un departamento:
// cada uno se confirma o se revoca (revocar exige motivo y rige al instante). Se cierra solo cuando todo está
// revisado, y la campaña cerrada queda como evidencia de solo lectura. Cada decisión queda en la bitácora.

const ORIGEN: Record<ItemRecertificacion['origen'], string> = {
  PERFIL: 'Perfil',
  EXCEPCION: 'Excepción',
  MIGRADO: 'Migrado del legado',
};

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

export function Recertificacion() {
  const [campanas, setCampanas] = useState<CampanaResumen[] | null>(null);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [idDepartamento, setIdDepartamento] = useState('');
  const [elegida, setElegida] = useState<number | null>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const [c, d] = await Promise.all([api.listarCampanas(), api.listarDepartamentos()]);
      setCampanas(c);
      setDepartamentos(d.filter((x) => x.activo));
    } catch (err) {
      setCampanas(null);
      setErrorCarga(err);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function abrir() {
    try {
      const nueva = await api.abrirCampana(Number(idDepartamento));
      setAviso(
        avisoOk(
          `Se abrió la campaña de ${nueva.campana.departamento} con ${nueva.campana.total} accesos para revisar.`,
        ),
      );
      setIdDepartamento('');
      setElegida(nueva.campana.id);
      await cargar();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  return (
    <>
      <header>
        <h1>Recertificación de accesos</h1>
        <p className="mut">
          Revise periódicamente los accesos de cada departamento: confirme los que siguen correspondiendo y revoque los
          que no. La campaña cerrada queda como evidencia.
        </p>
      </header>
      <Aviso aviso={aviso} />

      <section className="tarjeta" aria-label="Abrir campaña">
        <div className="fila">
          <label className="crece">
            Departamento a revisar
            <select value={idDepartamento} onChange={(e) => setIdDepartamento(e.target.value)}>
              <option value="">Elija…</option>
              {departamentos.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" disabled={!idDepartamento} onClick={() => void abrir()}>
            Abrir campaña
          </button>
        </div>
      </section>

      <section className="tarjeta" aria-label="Campañas">
        <h2>Campañas</h2>
        {errorCarga ? (
          <ErrorDeCarga que="las campañas" error={errorCarga} onReintentar={() => void cargar()} />
        ) : campanas === null ? (
          <p className="mut">Cargando…</p>
        ) : campanas.length === 0 ? (
          <p className="mut">Todavía no hay campañas. Abra la primera eligiendo un departamento.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Departamento</th>
                  <th>Abierta</th>
                  <th>Avance</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {campanas.map((c) => (
                  <tr key={c.id} className={c.id === elegida ? 'seleccionada' : undefined}>
                    <td>{c.departamento}</td>
                    <td>
                      {fechaHora(c.abiertaEn)} <span className="mut">por {c.abiertaPor ?? '—'}</span>
                    </td>
                    <td>
                      {c.confirmados + c.revocados} de {c.total} revisados
                      <span className="mut">
                        {' '}
                        · {c.confirmados} confirmados, {c.revocados} revocados
                      </span>
                    </td>
                    <td>
                      <span className={c.estado === 'ABIERTA' ? 'tag info' : 'tag ok'}>
                        {c.estado === 'ABIERTA' ? 'Abierta' : 'Cerrada'}
                      </span>
                    </td>
                    <td>
                      <button
                        className="btn sec"
                        aria-label={`Ver campaña de ${c.departamento} n.º ${c.id}`}
                        onClick={() => {
                          setAviso(null);
                          setElegida(c.id);
                        }}
                      >
                        {c.estado === 'ABIERTA' ? 'Revisar' : 'Ver'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {elegida !== null && <Campana key={elegida} id={elegida} onCambio={() => void cargar()} />}
    </>
  );
}

function Campana({ id, onCambio }: { id: number; onCambio: () => void }) {
  const [detalle, setDetalle] = useState<CampanaDetalle | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [revocando, setRevocando] = useState<{ id: number; motivo: string } | null>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setDetalle(await api.obtenerCampana(id));
    } catch (err) {
      setErrorCarga(err);
    }
  }, [id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function hacer(accion: () => Promise<void>, exito: string) {
    try {
      await accion();
      setAviso(avisoOk(exito));
      setRevocando(null);
      await cargar();
      onCambio();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  if (!detalle)
    return (
      <section className="tarjeta">
        {errorCarga ? (
          <ErrorDeCarga que="la campaña" error={errorCarga} onReintentar={() => void cargar()} />
        ) : (
          <p className="mut">Cargando…</p>
        )}
      </section>
    );

  const { campana: c, items } = detalle;
  const abierta = c.estado === 'ABIERTA';
  const pendientes = items.filter((i) => !i.decision).length;

  return (
    <section className="tarjeta detalle" aria-label={`Campaña de ${c.departamento}`}>
      <div className="fila entre">
        <h2>
          Campaña de {c.departamento} <span className="mut">· n.º {c.id}</span>
        </h2>
        {abierta ? (
          <button
            className="btn verde"
            disabled={pendientes > 0}
            onClick={() => void hacer(() => api.cerrarCampana(id), 'La campaña quedó cerrada como evidencia.')}
          >
            Cerrar campaña
          </button>
        ) : (
          <span className="tag ok">
            Cerrada el {fechaHora(c.cerradaEn!)} por {c.cerradaPor}
          </span>
        )}
      </div>
      <Aviso
        aviso={aviso}
        onRecargar={() => {
          setAviso(null);
          void cargar();
        }}
      />
      <p className="mut">
        {abierta
          ? pendientes > 0
            ? `Quedan ${pendientes} de ${items.length} accesos por revisar. La campaña se cierra cuando todos estén revisados.`
            : 'Todos los accesos están revisados: ya puede cerrar la campaña.'
          : 'Campaña cerrada: es de solo lectura y queda como evidencia de cada decisión.'}
      </p>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Colaborador</th>
              <th>Acceso</th>
              <th>Origen</th>
              <th>Decisión</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>
                  {i.nombre} <span className="mut">({i.usuario})</span>
                </td>
                <td>{i.descripcion}</td>
                <td>{ORIGEN[i.origen]}</td>
                <td className="acciones">
                  {i.decision ? (
                    <span>
                      <span className={i.decision === 'CONFIRMA' ? 'tag ok' : 'tag peligro'}>
                        {i.decision === 'CONFIRMA' ? 'Confirmado' : 'Revocado'}
                      </span>{' '}
                      <span className="mut">
                        {i.decididaPor}
                        {i.motivo ? ` · ${i.motivo}` : ''}
                      </span>
                    </span>
                  ) : !abierta ? (
                    <span className="mut">Sin revisar</span>
                  ) : revocando?.id === i.id ? (
                    <>
                      <input
                        aria-label={`Motivo para revocar ${i.descripcion} de ${i.usuario}`}
                        placeholder="Motivo (obligatorio)"
                        value={revocando.motivo}
                        onChange={(e) => setRevocando({ id: i.id, motivo: e.target.value })}
                      />
                      <button
                        className="btn peligro"
                        onClick={() =>
                          void hacer(
                            () => api.decidirAcceso(id, i.id, 'REVOCA', revocando.motivo),
                            `Se revocó ${i.descripcion} a ${i.usuario}. Rige desde ahora.`,
                          )
                        }
                      >
                        Confirmar revocación
                      </button>
                      <button className="btn sec" onClick={() => setRevocando(null)}>
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="btn sec"
                        aria-label={`Confirmar ${i.descripcion} de ${i.usuario}`}
                        onClick={() =>
                          void hacer(
                            () => api.decidirAcceso(id, i.id, 'CONFIRMA', ''),
                            `Se confirmó ${i.descripcion} a ${i.usuario}.`,
                          )
                        }
                      >
                        Confirmar
                      </button>
                      <button
                        className="btn sec"
                        aria-label={`Revocar ${i.descripcion} de ${i.usuario}`}
                        onClick={() => setRevocando({ id: i.id, motivo: '' })}
                      >
                        Revocar
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
