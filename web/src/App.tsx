import { useEffect, useState } from 'react';
import { api, Sesion, usandoSimulada } from './api';
import { Marco, Vista } from './componentes/Marco';
import { alTerminarSesion } from './componentes/sesion';
import { ActivarCuenta } from './paginas/ActivarCuenta';
import { Bitacora } from './paginas/Bitacora';
import { Colaboradores } from './paginas/Colaboradores';
import { Comparar } from './paginas/Comparar';
import { Departamentos } from './paginas/Departamentos';
import { Excepciones } from './paginas/Excepciones';
import { Ingreso } from './paginas/Ingreso';
import { MisPermisos } from './paginas/MisPermisos';
import { PedirEnlace } from './paginas/PedirEnlace';
import { Recertificacion } from './paginas/Recertificacion';
import { Perfiles } from './paginas/Perfiles';
import { SolicitarAcceso } from './paginas/SolicitarAcceso';
import { Solicitudes } from './paginas/Solicitudes';

type Publica = 'ingreso' | 'solicitar' | 'activar' | 'restablecer' | 'recuperar' | 'reenviar';

// Los correos traen el token en el fragmento: /#activar=<token> o /#restablecer=<token>
function leerEnlace(): { modo: 'activar' | 'restablecer'; token: string } | null {
  const m = location.hash.match(/^#(activar|restablecer)=(.+)$/);
  return m ? { modo: m[1] as 'activar' | 'restablecer', token: decodeURIComponent(m[2]) } : null;
}

export default function App() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [enlace, setEnlace] = useState(leerEnlace);
  const [publica, setPublica] = useState<Publica>(enlace?.modo ?? 'ingreso');
  const [vista, setVista] = useState<Vista>('mis-permisos');

  const [revisando, setRevisando] = useState(!enlace);
  // Aviso que se muestra sobre el ingreso cuando la sesión terminó mientras se usaba el portal.
  const [sesionTerminada, setSesionTerminada] = useState(false);

  // Si la API responde que la sesión terminó (venció, o la cerró una baja o un cambio de contraseña), el portal vuelve
  // al ingreso con un mensaje claro, en vez de dejar la pantalla con datos a medias.
  useEffect(
    () =>
      alTerminarSesion(() => {
        setSesion((actual) => {
          if (actual) {
            setSesionTerminada(true);
            setPublica('ingreso');
          }
          return null;
        });
      }),
    [],
  );

  // Al recargar la página se recupera la sesión vigente (cookie), si la hay (GET /api/auth/sesion).
  useEffect(() => {
    if (!revisando) return;
    api
      .sesionActual()
      .then((s) => {
        setSesion(s);
        setVista(s.rol === 'ADMINISTRADOR_TI' ? 'solicitudes' : 'mis-permisos');
      })
      .catch(() => undefined)
      .finally(() => setRevisando(false));
  }, [revisando]);

  // Si se abre un enlace con el portal ya cargado (por ejemplo, desde el buzón de prueba).
  useEffect(() => {
    const alCambiar = () => {
      const e = leerEnlace();
      if (!e) return;
      setEnlace(e);
      setSesion(null);
      setPublica(e.modo);
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const volverAlIngreso = () => {
    history.replaceState(null, '', location.pathname);
    setEnlace(null);
    setPublica('ingreso');
  };

  const aviso = usandoSimulada && (
    <div className="banda-prueba">Modo de prueba: datos simulados en el navegador (sin API).</div>
  );

  if (revisando) return null;

  if (!sesion) {
    return (
      <>
        {aviso}
        {publica === 'ingreso' && (
          <Ingreso
            avisoInicial={sesionTerminada ? 'Su sesión terminó. Ingrese nuevamente para continuar.' : ''}
            onIngreso={(s) => {
              setSesionTerminada(false);
              setSesion(s);
              setVista(s.rol === 'ADMINISTRADOR_TI' ? 'solicitudes' : 'mis-permisos');
            }}
            onSolicitar={() => setPublica('solicitar')}
            onActivar={() => setPublica('activar')}
            onOlvido={() => setPublica('recuperar')}
            onReenviar={() => setPublica('reenviar')}
          />
        )}
        {publica === 'solicitar' && <SolicitarAcceso onVolver={volverAlIngreso} />}
        {(publica === 'activar' || publica === 'restablecer') && (
          <ActivarCuenta
            key={`${publica}-${enlace?.token ?? ''}`}
            modo={publica}
            tokenInicial={enlace?.modo === publica ? enlace.token : ''}
            onVolver={volverAlIngreso}
            onPedirOtro={() => setPublica(publica === 'activar' ? 'reenviar' : 'recuperar')}
          />
        )}
        {(publica === 'recuperar' || publica === 'reenviar') && (
          <PedirEnlace key={publica} motivo={publica} onVolver={volverAlIngreso} />
        )}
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
          // Aunque la API rechace la salida (por ejemplo, la sesión ya fue cerrada en el servidor por una baja o por
          // un cambio de contraseña), el portal vuelve siempre a la pantalla de ingreso.
          try {
            await api.salir();
          } catch {
            // La sesión ya no existe en el servidor: no hay nada más que cerrar.
          } finally {
            setSesion(null);
            setPublica('ingreso');
          }
        }}
      >
        {vista === 'solicitudes' && <Solicitudes />}
        {vista === 'colaboradores' && <Colaboradores />}
        {vista === 'comparar' && <Comparar />}
        {vista === 'perfiles' && <Perfiles />}
        {vista === 'departamentos' && <Departamentos />}
        {vista === 'excepciones' && <Excepciones sesion={sesion} />}
        {vista === 'recertificacion' && <Recertificacion />}
        {vista === 'bitacora' && <Bitacora />}
        {vista === 'mis-permisos' && <MisPermisos />}
      </Marco>
    </>
  );
}
