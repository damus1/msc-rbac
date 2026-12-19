import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, Departamento, Perfil, PerfilDetalle, PermisoLegado } from '../api';
import { Aviso } from '../componentes/Aviso';
import { avisoDeError, avisoOk, EstadoAviso } from '../componentes/avisos';
import { ErrorDeCarga } from '../componentes/ErrorDeCarga';

// Pantalla 7 · Perfiles con plantillas versionadas (HU02, HU03; T-15). Un cambio crea una versión nueva y se aplica
// a todos los que tienen el perfil o solo a algunos; los demás siguen en su versión. Si otro admin guardó antes,
// la API responde 409 (ERR-05) y no guarda (T-17).
// HU07: crear un perfil nuevo (versión 1) y desactivarlo o activarlo. Nunca se borra (RI-08) y no se desactiva
// mientras alguien lo tenga asignado (CP-27).

const clave = (p: { idSistema: number; idPerfilLegado: number }) => `${p.idSistema}:${p.idPerfilLegado}`;

function alternar<T>(conjunto: Set<T>, valor: T) {
  const nuevo = new Set(conjunto);
  if (nuevo.has(valor)) nuevo.delete(valor);
  else nuevo.add(valor);
  return nuevo;
}

/** Casillas de permisos agrupadas por aplicación (las usan el editor y el perfil nuevo). */
function CasillasPermisos({
  catalogo,
  marcados,
  onCambio,
}: {
  catalogo: PermisoLegado[];
  marcados: Set<string>;
  onCambio: (m: Set<string>) => void;
}) {
  const sistemas = [...new Set(catalogo.map((c) => c.sistema))];
  return (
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
                  onChange={() => onCambio(alternar(marcados, clave(c)))}
                />
                {c.perfilLegado}
              </label>
            ))}
        </fieldset>
      ))}
    </div>
  );
}

export function Perfiles() {
  const [lista, setLista] = useState<Perfil[] | null>(null);
  const [elegido, setElegido] = useState<number | null>(null);
  const [creando, setCreando] = useState(false);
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
      {creando ? (
        <NuevoPerfil
          onCancelar={() => setCreando(false)}
          onCreado={(p) => {
            setCreando(false);
            setAviso(avisoOk(`Se creó el perfil ${p.nombre} (versión 1). Ya se puede asignar.`));
            setElegido(p.id);
            void cargar();
          }}
        />
      ) : (
        <div className="fila">
          <button
            className="btn"
            onClick={() => {
              setAviso(null);
              setElegido(null);
              setCreando(true);
            }}
          >
            Nuevo perfil
          </button>
        </div>
      )}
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
                  <th>Estado</th>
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
                      <span className={p.activo ? 'tag ok' : 'tag aviso'}>{p.activo ? 'Vigente' : 'Desactivado'}</span>
                    </td>
                    <td>
                      <button
                        className="btn sec"
                        onClick={() => {
                          setCreando(false);
                          setElegido(p.id);
                        }}
                        aria-label={`Editar ${p.nombre}`}
                      >
                        {p.activo ? 'Editar' : 'Ver'}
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
  const [motivoEstado, setMotivoEstado] = useState('');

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

  async function cambiarEstado(activo: boolean) {
    if (!perfil) return;
    try {
      const actualizado = await api.cambiarEstadoPerfil(id, activo, motivoEstado, perfil.marca);
      setPerfil(actualizado);
      setMotivoEstado('');
      setAviso(
        avisoOk(
          activo
            ? `El perfil ${actualizado.nombre} está vigente otra vez y se puede asignar.`
            : `El perfil ${actualizado.nombre} quedó desactivado: ya no se puede asignar. Su historia se conserva.`,
        ),
      );
      onGuardado();
    } catch (err) {
      setAviso(avisoDeError(err));
    }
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

  const recargar = () => {
    setAviso(null);
    setPerfil(null);
    void cargar();
  };

  if (!perfil.activo)
    return (
      <section className="tarjeta detalle" aria-label={`Editar ${perfil.nombre}`}>
        <h2>
          {perfil.nombre} <span className="mut">· desactivado (última versión v{perfil.version})</span>
        </h2>
        <Aviso aviso={aviso} onRecargar={recargar} />
        <p className="mut">
          Un perfil desactivado no se puede asignar ni modificar. Sus versiones y su historia en la bitácora se
          conservan.
        </p>
        <h3>Permisos de la última versión</h3>
        <ul>
          {perfil.permisos.map((p) => (
            <li key={clave(p)}>
              {p.sistema} / {p.perfilLegado}
            </li>
          ))}
        </ul>
        <div className="fila">
          <label className="crece">
            Motivo (opcional)
            <input value={motivoEstado} onChange={(e) => setMotivoEstado(e.target.value)} />
          </label>
          <button className="btn verde" onClick={() => void cambiarEstado(true)}>
            Activar perfil
          </button>
        </div>
      </section>
    );

  return (
    <section className="tarjeta detalle" aria-label={`Editar ${perfil.nombre}`}>
      <h2>
        {perfil.nombre} <span className="mut">· versión vigente v{perfil.version}</span>
      </h2>
      <Aviso aviso={aviso} onRecargar={recargar} />

      <h3>Permisos del perfil</h3>
      <CasillasPermisos catalogo={catalogo} marcados={marcados} onCambio={setMarcados} />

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

      <div className="zona-baja">
        <h3>Desactivar el perfil</h3>
        {perfil.asignados.length > 0 ? (
          <p className="mut">
            No se puede desactivar: {perfil.asignados.length} colaborador(es) lo tienen asignado. Quíteselo o asígneles
            otro perfil primero.
          </p>
        ) : (
          <div className="fila">
            <label className="crece">
              Motivo de la desactivación (obligatorio)
              <input
                value={motivoEstado}
                onChange={(e) => setMotivoEstado(e.target.value)}
                placeholder="Ej.: el cargo dejó de existir"
              />
            </label>
            <button className="btn peligro" onClick={() => void cambiarEstado(false)}>
              Desactivar perfil
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Formulario de perfil nuevo (HU07): nombre, departamento vigente, al menos un permiso y el motivo. */
function NuevoPerfil({ onCreado, onCancelar }: { onCreado: (p: PerfilDetalle) => void; onCancelar: () => void }) {
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [catalogo, setCatalogo] = useState<PermisoLegado[]>([]);
  const [errorCarga, setErrorCarga] = useState<unknown>(null);
  const [nombre, setNombre] = useState('');
  const [idDepartamento, setIdDepartamento] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);

  const cargar = useCallback(() => {
    setErrorCarga(null);
    Promise.all([api.listarDepartamentos(), api.catalogoPermisos()])
      .then(([d, c]) => {
        setDepartamentos(d.filter((x) => x.activo));
        setCatalogo(c);
      })
      .catch(setErrorCarga);
  }, []);

  useEffect(cargar, [cargar]);

  async function crear(e: FormEvent) {
    e.preventDefault();
    try {
      const creado = await api.crearPerfil({
        nombre,
        idDepartamento: Number(idDepartamento),
        permisos: catalogo
          .filter((c) => marcados.has(clave(c)))
          .map(({ idSistema, idPerfilLegado }) => ({ idSistema, idPerfilLegado })),
        motivo,
      });
      onCreado(creado);
    } catch (err) {
      setAviso(avisoDeError(err));
    }
  }

  return (
    <section className="tarjeta detalle" aria-label="Nuevo perfil">
      <h2>Nuevo perfil</h2>
      {errorCarga ? (
        <ErrorDeCarga que="los departamentos y permisos" error={errorCarga} onReintentar={cargar} />
      ) : (
        <form onSubmit={crear} noValidate>
          <Aviso aviso={aviso} />
          <div className="rejilla-formulario">
            <label>
              Nombre del perfil (obligatorio)
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Jefe de turno" />
            </label>
            <label>
              Departamento (obligatorio)
              <select value={idDepartamento} onChange={(e) => setIdDepartamento(e.target.value)}>
                <option value="">Elija…</option>
                {departamentos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nombre}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <h3>Permisos del perfil (al menos uno)</h3>
          <CasillasPermisos catalogo={catalogo} marcados={marcados} onCambio={setMarcados} />
          <div className="fila">
            <label className="crece">
              Motivo (obligatorio)
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej.: nuevo cargo aprobado por Operaciones"
              />
            </label>
            <button className="btn verde" type="submit">
              Crear perfil
            </button>
            <button className="btn sec" type="button" onClick={onCancelar}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
