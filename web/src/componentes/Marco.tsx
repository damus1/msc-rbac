import { ReactNode } from 'react';
import { Sesion } from '../api';

export type Vista =
  | 'solicitudes'
  | 'colaboradores'
  | 'comparar'
  | 'perfiles'
  | 'departamentos'
  | 'recertificacion'
  | 'excepciones'
  | 'bitacora'
  | 'mis-permisos';

interface Props {
  sesion: Sesion;
  vista: Vista;
  onVista: (v: Vista) => void;
  onSalir: () => void;
  children: ReactNode;
}

const MENU: { vista: Vista; texto: string; soloAdmin: boolean }[] = [
  { vista: 'solicitudes', texto: 'Solicitudes de acceso', soloAdmin: true },
  { vista: 'colaboradores', texto: 'Colaboradores', soloAdmin: true },
  { vista: 'comparar', texto: 'Comparar y clonar', soloAdmin: true },
  { vista: 'perfiles', texto: 'Perfiles', soloAdmin: true },
  { vista: 'departamentos', texto: 'Departamentos', soloAdmin: true },
  { vista: 'excepciones', texto: 'Excepciones', soloAdmin: true },
  { vista: 'recertificacion', texto: 'Recertificación', soloAdmin: true },
  { vista: 'bitacora', texto: 'Bitácora', soloAdmin: true },
  { vista: 'mis-permisos', texto: 'Mis permisos', soloAdmin: false },
];

export function Marco({ sesion, vista, onVista, onSalir, children }: Props) {
  const esAdmin = sesion.rol === 'ADMINISTRADOR_TI';
  return (
    <div className="app">
      <aside className="lateral">
        <div className="marca">
          <Logo /> Control de Accesos
        </div>
        <nav className="menu" aria-label="Menú principal">
          {MENU.filter((m) => esAdmin || !m.soloAdmin).map((m) => (
            <button
              key={m.vista}
              aria-current={vista === m.vista ? 'page' : undefined}
              onClick={() => onVista(m.vista)}
            >
              {m.texto}
            </button>
          ))}
        </nav>
        <div className="yo">
          <strong>{sesion.nombre}</strong>
          <span>{esAdmin ? 'Administrador TI' : 'Colaborador'}</span>
          <button className="btn sec" onClick={onSalir}>
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main className="contenido">{children}</main>
    </div>
  );
}

export function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="17" cy="17" r="16" fill="#1f5fa8" />
      <path d="M6 21h22l-3 6H9z" fill="#fff" />
      <rect x="11" y="13" width="5" height="7" fill="#e0b23c" />
      <rect x="17" y="10" width="5" height="10" fill="#1d9e8f" />
    </svg>
  );
}
