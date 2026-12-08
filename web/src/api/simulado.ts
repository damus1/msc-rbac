import { Api, CorreoSimulado, ErrorApi, Perfil, PermisoEfectivo, Sesion, Solicitud } from './tipos';

// API simulada en el navegador, con los datos de prueba del informe EVA 2.
// Aplica las mismas reglas que la API real, para poder diseñar las pantallas antes de que exista el backend.

const CONTRASENA_PRUEBA = 'Puerto.Seguro.2026';
const espera = (ms = 350) => new Promise((r) => setTimeout(r, ms));

interface Persona {
  usuario: string;
  nombre: string;
  departamento: string;
  rol: Sesion['rol'];
  cuenta: 'ACTIVA' | 'PENDIENTE_ACTIVACION' | null;
  clave?: string;
  perfiles: number[];
}

const perfiles: Perfil[] = [
  { id: 1, nombre: 'Administrador Security.NET', departamento: 'IT', version: 1, activo: true },
  { id: 2, nombre: 'Consulta Security.NET', departamento: 'IT', version: 1, activo: true },
  { id: 3, nombre: 'Operador de muelle', departamento: 'Operaciones', version: 1, activo: true },
  { id: 4, nombre: 'Facturador', departamento: 'Finanzas', version: 2, activo: true },
];
const permisosPorPerfil: Record<number, [string, string][]> = {
  1: [['Security.NET', 'ADMINISTRADOR']],
  2: [['Security.NET', 'CONSULTA']],
  3: [['Operaciones Portuarias', 'OPERADOR']],
  4: [
    ['Facturación', 'FACTURADOR'],
    ['Facturación', 'EMISOR'],
  ],
};
const directorio = ['rsalas', 'ctorres', 'lrojas', 'mgarcia', 'jperez', 'nuevo01'];
const personas: Persona[] = [
  {
    usuario: 'rsalas',
    nombre: 'Rodrigo Salas',
    departamento: 'IT',
    rol: 'ADMINISTRADOR_TI',
    cuenta: 'ACTIVA',
    perfiles: [1],
  },
  {
    usuario: 'ctorres',
    nombre: 'Camila Torres',
    departamento: 'IT',
    rol: 'ADMINISTRADOR_TI',
    cuenta: 'ACTIVA',
    perfiles: [1],
  },
  {
    usuario: 'lrojas',
    nombre: 'Luis Rojas',
    departamento: 'Operaciones',
    rol: 'COLABORADOR',
    cuenta: 'ACTIVA',
    perfiles: [3],
  },
  {
    usuario: 'mgarcia',
    nombre: 'María García',
    departamento: 'Finanzas',
    rol: 'COLABORADOR',
    cuenta: 'ACTIVA',
    perfiles: [4, 3],
  },
  {
    usuario: 'jperez',
    nombre: 'Juan Pérez',
    departamento: 'Operaciones',
    rol: 'COLABORADOR',
    cuenta: 'ACTIVA',
    perfiles: [2, 3],
  },
  {
    usuario: 'nuevo01',
    nombre: 'Nuevo Ingreso',
    departamento: 'Operaciones',
    rol: 'COLABORADOR',
    cuenta: null,
    perfiles: [],
  },
];
const solicitudes: Solicitud[] = [];
const intentos: Record<string, number> = {};
const enlaces: { token: string; usuario: string; tipo: CorreoSimulado['tipo']; usado: boolean; expira: number }[] = [];
const buzon: CorreoSimulado[] = [];
let sesion: Sesion | null = null;

const QUINCE_MINUTOS = 15 * 60 * 1000;
const RESPUESTA_GENERICA = 350; // misma espera exista o no el usuario (no enumeración)

/** Crea un enlace de un solo uso, invalida los anteriores del mismo tipo y lo deja en el buzón de prueba. */
function enviarEnlace(usuario: string, tipo: CorreoSimulado['tipo']) {
  enlaces.filter((e) => e.usuario === usuario && e.tipo === tipo).forEach((e) => (e.usado = true));
  const token = Math.random().toString(36).slice(2, 10);
  enlaces.push({ token, usuario, tipo, usado: false, expira: Date.now() + QUINCE_MINUTOS });
  const asunto =
    tipo === 'activar' ? 'Active su cuenta del portal de accesos' : 'Cree una nueva contraseña del portal de accesos';
  buzon.unshift({ para: usuario, asunto, token, tipo });
}

/** Valida el enlace y la contraseña (ERR-15, ERR-16) y deja la contraseña nueva. */
function usarEnlace(token: string, tipo: CorreoSimulado['tipo'], contrasena: string) {
  const e = enlaces.find((x) => x.token === token && x.tipo === tipo);
  if (!e || e.usado || e.expira < Date.now())
    throw new ErrorApi('ERR-15', 'El enlace ya fue usado o venció. Pida uno nuevo.');
  const debil = contrasena.length < 12 || contrasena.toLowerCase().includes(e.usuario) || /^\d+$/.test(contrasena);
  if (debil)
    throw new ErrorApi(
      'ERR-16',
      'La contraseña es débil: use al menos 12 caracteres, sin su usuario y no solo números.',
    );
  e.usado = true;
  const p = buscar(e.usuario)!;
  p.cuenta = 'ACTIVA';
  p.clave = contrasena;
  intentos[e.usuario] = 0; // recuperar la contraseña también desbloquea la cuenta
}

const buscar = (u: string) => personas.find((p) => p.usuario === u.trim().toLowerCase());
const exigirAdmin = () => {
  if (!sesion) throw new ErrorApi('HTTP-401', 'Su sesión terminó. Ingrese nuevamente.', 401);
  if (sesion.rol !== 'ADMINISTRADOR_TI')
    throw new ErrorApi('ERR-04', 'No tiene permiso para realizar esta acción.', 403);
};

export const apiSimulada: Api = {
  async ingresar(usuario, contrasena) {
    await espera();
    const p = buscar(usuario);
    const clave = usuario.trim().toLowerCase();
    if ((intentos[clave] ?? 0) >= 5)
      throw new ErrorApi('ERR-14', 'La cuenta está bloqueada por 15 minutos por intentos fallidos.', 423);
    const correcta = p?.cuenta === 'ACTIVA' && (contrasena === CONTRASENA_PRUEBA || contrasena === p.clave);
    if (!p || !correcta) {
      intentos[clave] = (intentos[clave] ?? 0) + 1;
      throw new ErrorApi('ERR-13', 'Usuario o contraseña incorrectos.', 401); // mismo mensaje siempre (no enumeración)
    }
    intentos[clave] = 0;
    sesion = { usuario: p.usuario, nombre: p.nombre, rol: p.rol };
    return sesion;
  },

  async salir() {
    sesion = null;
  },

  async solicitarAcceso(usuario) {
    await espera();
    const u = usuario.trim().toLowerCase();
    if (!directorio.includes(u))
      throw new ErrorApi('ERR-01', 'No encontramos ese usuario en el directorio de la empresa.');
    const p = buscar(u)!;
    if (p.cuenta) throw new ErrorApi('ERR-02', 'Ese usuario ya tiene una cuenta en el portal.');
    if (solicitudes.some((s) => s.usuario === u && s.estado === 'PENDIENTE'))
      throw new ErrorApi('ERR-02', 'Ya existe una solicitud pendiente para este usuario.');
    solicitudes.push({
      id: solicitudes.length + 1,
      usuario: u,
      nombre: p.nombre,
      departamento: p.departamento,
      creadaEn: new Date().toISOString(),
      estado: 'PENDIENTE',
    });
  },

  async activarCuenta(token, contrasena) {
    await espera();
    usarEnlace(token, 'activar', contrasena);
  },

  async reenviarActivacion(usuario) {
    await espera(RESPUESTA_GENERICA);
    const p = buscar(usuario);
    if (p?.cuenta === 'PENDIENTE_ACTIVACION') enviarEnlace(p.usuario, 'activar');
    // Si no existe o ya está activa, responde igual: no se revela qué usuarios hay.
  },

  async recuperarContrasena(usuario) {
    await espera(RESPUESTA_GENERICA);
    const p = buscar(usuario);
    if (p?.cuenta === 'ACTIVA') enviarEnlace(p.usuario, 'restablecer');
  },

  async restablecerContrasena(token, contrasena) {
    await espera();
    usarEnlace(token, 'restablecer', contrasena);
  },

  async listarSolicitudes() {
    await espera();
    exigirAdmin();
    return solicitudes.filter((s) => s.estado === 'PENDIENTE').map((s) => ({ ...s }));
  },

  async aprobarSolicitud(id, idPerfil) {
    await espera();
    exigirAdmin();
    const s = solicitudes.find((x) => x.id === id);
    if (!s || s.estado !== 'PENDIENTE') throw new ErrorApi('ERR-05', 'La solicitud cambió. Recargue la lista.', 409);
    const perfil = perfiles.find((p) => p.id === idPerfil);
    if (!perfil?.activo) throw new ErrorApi('ERR-06', 'El perfil elegido está desactivado.');
    s.estado = 'APROBADA';
    const p = buscar(s.usuario)!;
    p.cuenta = 'PENDIENTE_ACTIVACION';
    p.perfiles.push(idPerfil);
    enviarEnlace(p.usuario, 'activar');
  },

  async rechazarSolicitud(id) {
    await espera();
    exigirAdmin();
    const s = solicitudes.find((x) => x.id === id);
    if (s) s.estado = 'RECHAZADA';
  },

  async listarPerfiles() {
    await espera(150);
    return perfiles.filter((p) => p.activo);
  },

  async misPermisos() {
    await espera();
    if (!sesion) throw new ErrorApi('HTTP-401', 'Su sesión terminó. Ingrese nuevamente.', 401);
    const p = buscar(sesion.usuario)!;
    const lista: PermisoEfectivo[] = [];
    for (const id of p.perfiles) {
      const perfil = perfiles.find((x) => x.id === id)!;
      for (const [sistema, nombre] of permisosPorPerfil[id]) {
        if (!lista.some((l) => l.sistema === sistema && l.perfil === nombre))
          lista.push({
            sistema,
            perfil: nombre,
            origen: 'PERFIL',
            detalle: `${perfil.nombre} v${perfil.version}`,
            vence: null,
          });
      }
    }
    return lista;
  },

  buzonSimulado: () => buzon,
};
