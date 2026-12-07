import { useState } from 'react';
import { api, Sesion, usandoSimulada } from './api';
import { Marco, Vista } from './componentes/Marco';
import { ActivarCuenta } from './paginas/ActivarCuenta';
import { Ingreso } from './paginas/Ingreso';
import { MisPermisos } from './paginas/MisPermisos';
import { SolicitarAcceso } from './paginas/SolicitarAcceso';
import { Solicitudes } from './paginas/Solicitudes';

type Publica = 'ingreso' | 'solicitar' | 'activar';

// El enlace del correo llega como /#activar=<token>
const tokenDelEnlace = () => {
  const m = location.hash.match(/^#activar=(.+)$/);
  return m ? decodeURIComponent(m[1]) : '';
};

export default function App() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [publica, setPublica] = useState<Publica>(tokenDelEnlace() ? 'activar' : 'ingreso');
  const [vista, setVista] = useState<Vista>('mis-permisos');

  const aviso = usandoSimulada && <div className="banda-prueba">Modo de prueba: datos simulados en el navegador (sin API).</div>;

  if (!sesion) {
    return (
      <>
        {aviso}
        {publica === 'ingreso' && (
          <Ingreso
            onIngreso={(s) => {
              setSesion(s);
              setVista(s.rol === 'ADMINISTRADOR_TI' ? 'solicitudes' : 'mis-permisos');
            }}
            onSolicitar={() => setPublica('solicitar')}
            onActivar={() => setPublica('activar')}
          />
        )}
        {publica === 'solicitar' && <SolicitarAcceso onVolver={() => setPublica('ingreso')} />}
        {publica === 'activar' && <ActivarCuenta tokenInicial={tokenDelEnlace()} onVolver={() => { history.replaceState(null, '', ' '); setPublica('ingreso'); }} />}
      </>
    );
  }

  return (
    <>
      {aviso}
      <Marco
        sesion={sesion}
        vista={vista}
        onVista={setVista}
        onSalir={async () => {
          await api.salir();
          setSesion(null);
          setPublica('ingreso');
        }}
      >
        {vista === 'solicitudes' && <Solicitudes />}
        {vista === 'mis-permisos' && <MisPermisos />}
      </Marco>
    </>
  );
}
