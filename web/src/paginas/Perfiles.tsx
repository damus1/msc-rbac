import { useCallback, useEffect, useState } from 'react';
import { api, Perfil, PerfilDetalle, PermisoLegado } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';

// Pantalla 7 · Perfiles con plantillas versionadas (HU02, HU03; T-15). Un cambio crea una versión nueva y se aplica
// a todos los que tienen el perfil o solo a algunos; los demás siguen en su versión. Si otro admin guardó antes,
// la API responde 409 (ERR-05) y no guarda (T-17).
export function Perfiles() {
  const [lista, setLista] = useState<Perfil[] | null>(null);
  const [elegido, setElegido] = useState<number | null>(null);
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setLista(await api.listarPerfiles());
    } catch (err) {
      setLista(null);
      setErrorCarga(err);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <>
      <header>
        <h1>Perfiles</h1>
        <p className="mut">
          Cada perfil es un paquete de permisos de varias aplicaciones. Los cambios quedan versionados.
        </p>
      </header>
      <Aviso aviso={aviso} />
      <section className="tarjeta">
        {errorCarga ? (
          <ErrorDeCarga que="los perfiles" error={errorCarga} onReintentar={() => void cargar()} />
        ) : lista === null ? (
          <p className="mut">Cargando…</p>
        ) : (
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Perfil</th>
                  <th>Departamento</th>
                  <th>Versión vigente</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className={p.id === elegido ? 'seleccionada' : undefined}>
                    <td>{p.nombre}</td>
                    <td>{p.departamento}</td>
                    <td>v{p.version}</td>
                    <td>
                      <button className="btn sec" onClick={() => setElegido(p.id)} aria-label={`Editar ${p.nombre}`}>
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {elegido !== null && <Editor key={elegido} id={elegido} onGuardado={() => void cargar()} />}
    </>
  );
}

function Editor({ id, onGuardado }: { id: number; onGuardado: () => void }) {
  const [perfil, setPerfil] = useState<PerfilDetalle | null>(null);
  const [catalogo, setCatalogo] = useState<PermisoLegado[]>([]);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [aplicarA, setAplicarA] = useState<'TODOS' | 'ALGUNOS'>('TODOS');
  const [usuarios, setUsuarios] = useState<Set<string>>(new Set());
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);

  const clave = (p: { idSistema: number; idPerfilLegado: number }) => `${p.idSistema}:${p.idPerfilLegado}`;

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const [p, c] = await Promise.all([api.obtenerPerfil(id), api.catalogoPermisos()]);
      setPerfil(p);
      setCatalogo(c);
      setMarcados(new Set(p.permisos.map(clave)));
      setUsuarios(new Set());
    } catch (err) {
      setErrorCarga(err);
    }
  }, [id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  function alternar<T>(conjunto: Set<T>, valor: T) {
    const nuevo = new Set(conjunto);
    if (nuevo.has(valor)) nuevo.delete(valor);
    else nuevo.add(valor);
    return nuevo;
  }

  async function guardar() {
    if (!perfil) return;
    try {
      const actualizado = await api.guardarVersionPerfil(id, {
        permisos: catalogo
          .filter((c) => marcados.has(clave(c)))
          .map(({ idSistema, idPerfilLegado }) => ({ idSistema, idPerfilLegado })),
        aplicarA,
        usuarios: [...usuarios],
        motivo,
        marca: perfil.marca,
      });
      setPerfil(actualizado);
      setUsuarios(new Set());
      setMotivo('');
      const quienes = aplicarA === 'TODOS' ? 'a todos los que tienen el perfil' : `solo a ${[...usuarios].join(', ')}`;
      setAviso(avisoOk(`Se creó la versión ${actualizado.version} y se aplicó ${quienes}.`));
      onGuardado();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  if (!perfil)
    return (
      <section className="tarjeta">
        <Aviso aviso={aviso} />
        {errorCarga ? (
          <ErrorDeCarga que="el perfil" error={errorCarga} onReintentar={() => void cargar()} />
        ) : (
          <p className="mut">Cargando…</p>
        )}
      </section>
    );

  const sistemas = [...new Set(catalogo.map((c) => c.sistema))];

  return (
    <section className="tarjeta detalle" aria-label={`Editar ${perfil.nombre}`}>
      <h2>
        {perfil.nombre} <span className="mut">· versión vigente v{perfil.version}</span>
      </h2>
      <Aviso
        aviso={aviso}
        onRecargar={() => {
          setAviso(null);
          setPerfil(null);
          void cargar();
        }}
      />

      <h3>Permisos del perfil</h3>
      <div className="rejilla-permisos">
        {sistemas.map((s) => (
          <fieldset key={s}>
            <legend>{s}</legend>
            {catalogo
              .filter((c) => c.sistema === s)
              .map((c) => (
                <label key={clave(c)} className="casilla">
                  <input
                    type="checkbox"
                    checked={marcados.has(clave(c))}
                    onChange={() => setMarcados(alternar(marcados, clave(c)))}
                  />
                  {c.perfilLegado}
                </label>
              ))}
          </fieldset>
        ))}
      </div>

      <h3>¿A quién se aplica la versión nueva?</h3>
      <div className="fila">
        <label className="casilla">
          <input type="radio" name="aplicar" checked={aplicarA === 'TODOS'} onChange={() => setAplicarA('TODOS')} />A
          todos los que tienen el perfil ({perfil.asignados.length})
        </label>
        <label className="casilla">
          <input type="radio" name="aplicar" checked={aplicarA === 'ALGUNOS'} onChange={() => setAplicarA('ALGUNOS')} />
          Solo a algunos
        </label>
      </div>
      {aplicarA === 'ALGUNOS' && (
        <fieldset className="lista-casillas">
          <legend>Elija a quiénes (los demás siguen en su versión actual)</legend>
          {perfil.asignados.length === 0 && <p className="mut">Nadie tiene este perfil.</p>}
          {perfil.asignados.map((a) => (
            <label key={a.usuario} className="casilla">
              <input
                type="checkbox"
                checked={usuarios.has(a.usuario)}
                onChange={() => setUsuarios(alternar(usuarios, a.usuario))}
              />
              {a.nombre} ({a.usuario}) <span className="mut">· hoy en v{a.version}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="fila">
        <label className="crece">
          Motivo del cambio (obligatorio)
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: el cargo ahora también factura"
          />
        </label>
        <button className="btn verde" onClick={guardar}>
          Guardar versión nueva
        </button>
      </div>
    </section>
  );
}
