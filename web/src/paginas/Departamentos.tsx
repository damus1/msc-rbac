import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, Departamento } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';

// Pantalla · Departamentos (HU06, RF-07). Catálogo propio para organizar los perfiles sin depender de Microsoft
// Graph. Nombre único; nunca se borra un departamento (RI-08): se desactiva, y solo si no tiene perfiles vigentes.
// Cada cambio queda en la bitácora.
export function Departamentos() {
  const [lista, setLista] = useState<Departamento[] | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [editando, setEditando] = useState<{ id: number; nombre: string } | null>(null);
  const [desactivando, setDesactivando] = useState<{ id: number; motivo: string } | null>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setLista(await api.listarDepartamentos());
    } catch (err) {
      setLista(null);
      setErrorCarga(err);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function hacer(accion: () => Promise<unknown>, exito: string) {
    try {
      await accion();
      setAviso(avisoOk(exito));
      setEditando(null);
      setDesactivando(null);
      await cargar();
      return true;
    } catch (err) {
      setAviso(avisoDeError(err));
      return false;
    }
  }

  async function crear(e: FormEvent) {
    e.preventDefault();
    const nombre = nuevo.trim();
    if (await hacer(() => api.crearDepartamento(nombre), `Se creó el departamento ${nombre}.`)) setNuevo('');
  }

  return (
    <>
      <header>
        <h1>Departamentos</h1>
        <p className="mut">
          Organizan los perfiles. Un departamento no se borra: se desactiva, y solo cuando ya no tiene perfiles
          vigentes.
        </p>
      </header>
      <Aviso aviso={aviso} />

      <section className="tarjeta" aria-label="Nuevo departamento">
        <form className="fila" onSubmit={crear} noValidate>
          <label className="crece">
            Nombre del departamento nuevo
            <input value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Ej.: Logística" />
          </label>
          <button className="btn" type="submit">
            Crear departamento
          </button>
        </form>
      </section>

      <section className="tarjeta" aria-label="Lista de departamentos">
        {errorCarga ? (
          <ErrorDeCarga que="los departamentos" error={errorCarga} onReintentar={() => void cargar()} />
        ) : lista === null ? (
          <p className="mut">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="mut">Todavía no hay departamentos.</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Departamento</th>
                  <th>Perfiles vigentes</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((d) => (
                  <tr key={d.id}>
                    <td>
                      {editando?.id === d.id ? (
                        <input
                          aria-label={`Nombre nuevo de ${d.nombre}`}
                          value={editando.nombre}
                          onChange={(e) => setEditando({ id: d.id, nombre: e.target.value })}
                        />
                      ) : (
                        d.nombre
                      )}
                    </td>
                    <td>{d.perfilesVigentes}</td>
                    <td>
                      <span className={d.activo ? 'tag ok' : 'tag aviso'}>{d.activo ? 'Activo' : 'Desactivado'}</span>
                    </td>
                    <td className="acciones">
                      {editando?.id === d.id ? (
                        <>
                          <button
                            className="btn verde"
                            onClick={() =>
                              void hacer(
                                () => api.renombrarDepartamento(d.id, editando.nombre),
                                `El departamento ahora se llama ${editando.nombre.trim()}.`,
                              )
                            }
                          >
                            Guardar nombre
                          </button>
                          <button className="btn sec" onClick={() => setEditando(null)}>
                            Cancelar
                          </button>
                        </>
                      ) : desactivando?.id === d.id ? (
                        <>
                          <input
                            aria-label={`Motivo para desactivar ${d.nombre}`}
                            placeholder="Motivo (obligatorio)"
                            value={desactivando.motivo}
                            onChange={(e) => setDesactivando({ id: d.id, motivo: e.target.value })}
                          />
                          <button
                            className="btn peligro"
                            onClick={() =>
                              void hacer(
                                () => api.cambiarEstadoDepartamento(d.id, false, desactivando.motivo),
                                `El departamento ${d.nombre} quedó desactivado.`,
                              )
                            }
                          >
                            Confirmar
                          </button>
                          <button className="btn sec" onClick={() => setDesactivando(null)}>
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="btn sec"
                            aria-label={`Cambiar el nombre de ${d.nombre}`}
                            onClick={() => {
                              setDesactivando(null);
                              setEditando({ id: d.id, nombre: d.nombre });
                            }}
                          >
                            Cambiar nombre
                          </button>
                          {d.activo ? (
                            d.perfilesVigentes > 0 ? (
                              <span className="mut">Tiene perfiles vigentes: no se puede desactivar.</span>
                            ) : (
                              <button
                                className="btn sec"
                                aria-label={`Desactivar ${d.nombre}`}
                                onClick={() => {
                                  setEditando(null);
                                  setDesactivando({ id: d.id, motivo: '' });
                                }}
                              >
                                Desactivar
                              </button>
                            )
                          ) : (
                            <button
                              className="btn sec"
                              aria-label={`Activar ${d.nombre}`}
                              onClick={() =>
                                void hacer(
                                  () => api.cambiarEstadoDepartamento(d.id, true, ''),
                                  `El departamento ${d.nombre} está activo otra vez.`,
                                )
                              }
                            >
                              Activar
                            </button>
                          )}
                        </>
                      )}
                    </td>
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
