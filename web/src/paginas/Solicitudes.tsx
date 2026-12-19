import { useEffect, useState } from 'react';
import { api, Perfil, Solicitud, usandoSimulada } from '../api';
import { BuzonPrueba } from '../componentes/BuzonPrueba';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';
import { Mensaje } from '../componentes/Mensaje';
import { textoDeError } from '../componentes/textoDeError';

// Pantalla 4 · Aprobación de solicitudes (HU16, RF-15). Al aprobar se asigna un perfil inicial y se envía el enlace.
export function Solicitudes() {
  const [lista, setLista] = useState<Solicitud[] | null>(null);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [elegido, setElegido] = useState<Record<number, number>>({});
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  async function cargar() {
    setErrorCarga(null);
    try {
      const [s, p] = await Promise.all([api.listarSolicitudes(), api.listarPerfiles()]);
      setLista(s);
      setPerfiles(p.filter((x) => x.activo)); // solo los perfiles vigentes se pueden asignar (ERR-06)
    } catch (err) {
      setLista(null);
      setErrorCarga(err);
    }
  }
  useEffect(() => {
    void cargar();
  }, []);

  async function aprobar(s: Solicitud) {
    const idPerfil = elegido[s.id] ?? perfiles[0]?.id;
    try {
      await api.aprobarSolicitud(s.id, idPerfil);
      setAviso({
        tipo: 'ok',
        texto: `Aprobada. ${s.usuario} recibirá un enlace para crear su contraseña (vence en 15 minutos).`,
      });
      await cargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: textoDeError(err) });
    }
  }

  async function rechazar(s: Solicitud) {
    try {
      await api.rechazarSolicitud(s.id);
      setAviso({ tipo: 'ok', texto: `Solicitud de ${s.usuario} rechazada.` });
      await cargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: textoDeError(err) });
    }
  }

  return (
    <>
      <header>
        <h1>Solicitudes de acceso</h1>
        <p className="mut">
          Revise quién pidió acceso, elija su perfil inicial y apruebe. Nadie puede aprobar una solicitud que creó.
        </p>
      </header>
      {aviso && <Mensaje tipo={aviso.tipo} texto={aviso.texto} />}
      <section className="tarjeta">
        {errorCarga ? (
          <ErrorDeCarga que="las solicitudes de acceso" error={errorCarga} onReintentar={() => void cargar()} />
        ) : lista === null ? (
          <p className="mut">Cargando solicitudes…</p>
        ) : lista.length === 0 ? (
          <p className="mut">
            No hay solicitudes pendientes.
            {usandoSimulada && ' Pruebe pedir acceso con nuevo01 desde la pantalla de ingreso.'}
          </p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Colaborador</th>
                  <th>Departamento</th>
                  <th>Fecha</th>
                  <th>Perfil inicial</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.nombre} <span className="mut">({s.usuario})</span>
                    </td>
                    <td>{s.departamento}</td>
                    <td>{new Date(s.creadaEn).toLocaleDateString('es-CL')}</td>
                    <td>
                      <select
                        aria-label={`Perfil inicial para ${s.usuario}`}
                        value={elegido[s.id] ?? perfiles[0]?.id}
                        onChange={(e) => setElegido({ ...elegido, [s.id]: Number(e.target.value) })}
                      >
                        {perfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nombre} (v{p.version})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="acciones">
                      <button className="btn verde" onClick={() => aprobar(s)}>
                        Aprobar
                      </button>
                      <button className="btn sec" onClick={() => rechazar(s)}>
                        Rechazar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <BuzonPrueba />
    </>
  );
}
