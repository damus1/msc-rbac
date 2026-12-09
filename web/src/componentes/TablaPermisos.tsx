import { PermisoEfectivo } from '../api';
import { fecha } from './formato';

/** Tabla de solo lectura de permisos efectivos, con su origen (perfil, excepción o migrado) y vencimiento. */
export function TablaPermisos({ permisos, vacio }: { permisos: PermisoEfectivo[]; vacio: string }) {
  if (permisos.length === 0) return <p className="mut">{vacio}</p>;
  return (
    <div className="tabla-scroll">
      <table>
        <thead>
          <tr>
            <th>Aplicación</th>
            <th>Perfil</th>
            <th>Origen</th>
            <th>Vence</th>
          </tr>
        </thead>
        <tbody>
          {permisos.map((p) => (
            <tr key={p.sistema + p.perfil}>
              <td>{p.sistema}</td>
              <td>{p.perfil}</td>
              <td>
                <span className={p.origen === 'EXCEPCION' ? 'tag aviso' : 'tag info'}>{p.origen}</span>{' '}
                <span className="mut">{p.detalle}</span>
              </td>
              <td>{p.vence ? fecha(p.vence) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
