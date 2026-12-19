import {
  Api,
  CampanaDetalle,
  CampanaResumen,
  Colaborador,
  ColaboradorResumen,
  Comparacion,
  Departamento,
  ErrorApi,
  Excepcion,
  FiltroBitacora,
  PaginaBitacora,
  TAMANO_BITACORA,
  Perfil,
  PerfilDetalle,
  PermisoEfectivo,
  PermisoLegado,
  Sesion,
  Solicitud,
} from './tipos';
import { avisarSesionTerminada } from '../componentes/sesion';

// Cliente real: llama a la API .NET. La sesión viaja en una cookie segura (credentials: 'include').
async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const formulario = cuerpo instanceof FormData;
  const respuesta = await fetch(ruta, {
    method: metodo,
    credentials: 'include',
    headers: cuerpo && !formulario ? { 'Content-Type': 'application/json' } : undefined,
    body: cuerpo ? (formulario ? cuerpo : JSON.stringify(cuerpo)) : undefined,
  });

  if (!respuesta.ok) {
    let codigo = `HTTP-${respuesta.status}`;
    let mensaje = 'No se pudo completar la operación. Intente nuevamente.';
    try {
      const error = await respuesta.json();
      codigo = error.codigo ?? codigo;
      mensaje = error.mensaje ?? mensaje;
    } catch {
      /* respuesta sin cuerpo JSON: se usa el mensaje genérico (SEC-05) */
    }
    // Un 401 sin código de negocio es una sesión vencida. Si la API mandó su código (por ejemplo ERR-13 al
    // ingresar con una contraseña equivocada), se respeta su mensaje.
    if (respuesta.status === 401 && codigo === 'HTTP-401') {
      mensaje = 'Su sesión terminó. Ingrese nuevamente.';
      // Toda la aplicación vuelve al ingreso (App lo ignora si todavía no había sesión, al abrir el portal).
      if (ruta !== '/api/auth/sesion') avisarSesionTerminada();
    }
    if (respuesta.status === 404 && codigo === 'HTTP-404')
      mensaje = 'Esta función todavía no está disponible en el servidor.';
    throw new ErrorApi(codigo, mensaje, respuesta.status);
  }

  return respuesta.status === 204 || respuesta.status === 202 ? (undefined as T) : ((await respuesta.json()) as T);
}

const u = encodeURIComponent;

/** Arma la consulta de la bitácora sin los filtros vacíos. */
function consultaBitacora(f: FiltroBitacora) {
  const q = new URLSearchParams({ pagina: String(f.pagina), tamano: String(TAMANO_BITACORA) });
  if (f.usuario.trim()) q.set('usuario', f.usuario.trim());
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.desde) q.set('desde', f.desde);
  if (f.hasta) q.set('hasta', f.hasta);
  if (f.ticket.trim()) q.set('ticket', f.ticket.trim());
  return q.toString();
}

export const apiReal: Api = {
  ingresar: (usuario, contrasena) => pedir<Sesion>('POST', '/api/auth/ingresar', { usuario, contrasena }),
  salir: () => pedir<void>('POST', '/api/auth/salir'),
  sesionActual: () => pedir<Sesion>('GET', '/api/auth/sesion'),
  cambiarContrasena: (actual, nueva) => pedir<void>('POST', '/api/cuentas/cambiar-contrasena', { actual, nueva }),
  solicitarAcceso: (usuario) => pedir<void>('POST', '/api/solicitudes-acceso', { usuario }),
  activarCuenta: (token, contrasena) => pedir<void>('POST', '/api/cuentas/activar', { token, contrasena }),
  reenviarActivacion: (usuario) => pedir<void>('POST', '/api/cuentas/reenviar-activacion', { usuario }),
  recuperarContrasena: (usuario) => pedir<void>('POST', '/api/cuentas/recuperar', { usuario }),
  restablecerContrasena: (token, contrasena) => pedir<void>('POST', '/api/cuentas/restablecer', { token, contrasena }),
  listarSolicitudes: () => pedir<Solicitud[]>('GET', '/api/solicitudes-acceso?estado=PENDIENTE'),
  aprobarSolicitud: (id, idPerfil) => pedir<void>('POST', `/api/solicitudes-acceso/${id}/aprobar`, { idPerfil }),
  rechazarSolicitud: (id) => pedir<void>('POST', `/api/solicitudes-acceso/${id}/rechazar`),
  listarPerfiles: () => pedir<Perfil[]>('GET', '/api/perfiles'),
  misPermisos: () => pedir<PermisoEfectivo[]>('GET', '/api/mis-permisos'),

  // Hito 2 (docs/CONTRATO-API-H2.md)
  catalogoPermisos: () => pedir<PermisoLegado[]>('GET', '/api/catalogo-permisos'),
  obtenerPerfil: (id) => pedir<PerfilDetalle>('GET', `/api/perfiles/${id}`),
  guardarVersionPerfil: (id, cambio) => pedir<PerfilDetalle>('POST', `/api/perfiles/${id}/versiones`, cambio),
  listarColaboradores: (texto) => pedir<ColaboradorResumen[]>('GET', `/api/colaboradores?buscar=${u(texto)}`),
  obtenerColaborador: (usuario) => pedir<Colaborador>('GET', `/api/colaboradores/${u(usuario)}`),
  asignarPerfil: (usuario, idPerfil, marca) =>
    pedir<void>('POST', `/api/colaboradores/${u(usuario)}/perfiles`, { idPerfil, marca }),
  quitarPerfil: (usuario, idPerfil, marca) =>
    pedir<void>('DELETE', `/api/colaboradores/${u(usuario)}/perfiles/${idPerfil}?marca=${u(marca)}`),
  darDeBaja: (usuario, motivo, marca) =>
    pedir<void>('POST', `/api/colaboradores/${u(usuario)}/baja`, { motivo, marca }),
  compararColaboradores: (a, b) => pedir<Comparacion>('GET', `/api/colaboradores/comparar?a=${u(a)}&b=${u(b)}`),
  clonarPerfiles: (origen, destino, motivo, ticket, perfiles) =>
    pedir<void>('POST', `/api/colaboradores/${u(destino)}/clonar`, { origen, motivo, ticket, perfiles }),
  listarExcepciones: (estado) => pedir<Excepcion[]>('GET', `/api/excepciones?estado=${estado}`),
  solicitarExcepcion: (datos) => {
    const f = new FormData();
    f.append('usuario', datos.usuario);
    f.append('tipo', datos.tipo);
    f.append('idSistema', String(datos.idSistema));
    f.append('idPerfilLegado', String(datos.idPerfilLegado));
    f.append('termina', datos.termina);
    f.append('motivo', datos.motivo);
    f.append('ticket', datos.ticket);
    datos.adjuntos.forEach((a) => f.append('adjuntos', a, a.name));
    return pedir<void>('POST', '/api/excepciones', f);
  },
  aprobarExcepcion: (id) => pedir<void>('POST', `/api/excepciones/${id}/aprobar`),
  rechazarExcepcion: (id, motivo) => pedir<void>('POST', `/api/excepciones/${id}/rechazar`, { motivo }),
  crearPerfil: (datos) => pedir<PerfilDetalle>('POST', '/api/perfiles', datos),
  cambiarEstadoPerfil: (id, activo, motivo, marca) =>
    pedir<PerfilDetalle>('POST', `/api/perfiles/${id}/estado`, { activo, motivo, marca }),
  listarDepartamentos: () => pedir<Departamento[]>('GET', '/api/departamentos'),
  crearDepartamento: (nombre) => pedir<Departamento>('POST', '/api/departamentos', { nombre }),
  renombrarDepartamento: (id, nombre) => pedir<void>('POST', `/api/departamentos/${id}/nombre`, { nombre }),
  cambiarEstadoDepartamento: (id, activo, motivo) =>
    pedir<void>('POST', `/api/departamentos/${id}/estado`, { activo, motivo }),
  listarCampanas: () => pedir<CampanaResumen[]>('GET', '/api/recertificaciones'),
  obtenerCampana: (id) => pedir<CampanaDetalle>('GET', `/api/recertificaciones/${id}`),
  abrirCampana: (idDepartamento) => pedir<CampanaDetalle>('POST', '/api/recertificaciones', { idDepartamento }),
  decidirAcceso: (idCampana, idItem, decision, motivo) =>
    pedir<void>('POST', `/api/recertificaciones/${idCampana}/accesos/${idItem}`, { decision, motivo }),
  cerrarCampana: (id) => pedir<void>('POST', `/api/recertificaciones/${id}/cerrar`),
  consultarBitacora: (f) => pedir<PaginaBitacora>('GET', `/api/bitacora?${consultaBitacora(f)}`),
  urlAdjunto: (id) => `/api/bitacora/adjuntos/${id}`,
};
