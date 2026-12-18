/**
 * Aviso de "sesión terminada" para toda la aplicación. Lo emite el cliente de la API cuando el servidor responde 401
 * sin código de negocio (la sesión venció o la cerró una baja o un cambio de contraseña), y lo escucha App, que vuelve
 * a la pantalla de ingreso con un mensaje, en vez de dejar cada pantalla con un error suelto.
 */
const EVENTO = 'msc-rbac:sesion-terminada';

export function avisarSesionTerminada() {
  window.dispatchEvent(new Event(EVENTO));
}

export function alTerminarSesion(accion: () => void): () => void {
  window.addEventListener(EVENTO, accion);
  return () => window.removeEventListener(EVENTO, accion);
}
