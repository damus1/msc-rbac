import { Api, ErrorApi, Perfil, PermisoEfectivo, Sesion, Solicitud } from './tipos';

// Cliente real: llama a la API .NET. La sesión viaja en una cookie segura (credentials: 'include').
async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const respuesta = await fetch(ruta, {
    method: metodo,
    credentials: 'include',
    headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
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
    if (respuesta.status === 401) mensaje = 'Su sesión terminó. Ingrese nuevamente.';
    throw new ErrorApi(codigo, mensaje, respuesta.status);
  }

  return respuesta.status === 204 ? (undefined as T) : ((await respuesta.json()) as T);
}

export const apiReal: Api = {
  ingresar: (usuario, contrasena) => pedir<Sesion>('POST', '/api/auth/ingresar', { usuario, contrasena }),
  salir: () => pedir<void>('POST', '/api/auth/salir'),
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
};
