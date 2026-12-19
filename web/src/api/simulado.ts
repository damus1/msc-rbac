import {
  Api,
  CampanaDetalle,
  Colaborador,
  CorreoSimulado,
  Departamento,
  ErrorApi,
  EventoBitacora,
  Excepcion,
  Perfil,
  PerfilDetalle,
  PermisoEfectivo,
  PermisoLegado,
  Sesion,
  Solicitud,
  TAMANO_BITACORA,
} from './tipos';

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
  estado: 'ACTIVO' | 'DESACTIVADO';
  clave?: string;
  /** Perfiles asignados con la versión que usa cada persona (un cambio puede aplicarse solo a algunos). */
  asignaciones: { idPerfil: number; version: number }[];
  marca: number;
}

// Catálogo del sistema heredado (database/legado/03_datos_semilla.sql): aplicación + perfil legado.
const catalogo: PermisoLegado[] = [
  { idSistema: 10, sistema: 'Security.NET', idPerfilLegado: 1, perfilLegado: 'ADMINISTRADOR' },
  { idSistema: 10, sistema: 'Security.NET', idPerfilLegado: 2, perfilLegado: 'CONSULTA' },
  { idSistema: 20, sistema: 'Operaciones Demo', idPerfilLegado: 3, perfilLegado: 'OPERADOR' },
  { idSistema: 30, sistema: 'Facturacion Demo', idPerfilLegado: 4, perfilLegado: 'FACTURADOR' },
];
const clave = (p: { idSistema: number; idPerfilLegado: number }) => `${p.idSistema}:${p.idPerfilLegado}`;
const delCatalogo = (k: string) => catalogo.find((c) => clave(c) === k)!;

interface PerfilInterno {
  id: number;
  nombre: string;
  departamento: string;
  activo: boolean;
  versiones: { version: number; permisos: string[] }[];
  marca: number;
}
const perfiles: PerfilInterno[] = [
  {
    id: 1,
    nombre: 'Administrador Security.NET',
    departamento: 'IT',
    activo: true,
    versiones: [{ version: 1, permisos: ['10:1'] }],
    marca: 1,
  },
  {
    id: 2,
    nombre: 'Consulta Security.NET',
    departamento: 'IT',
    activo: true,
    versiones: [{ version: 1, permisos: ['10:2'] }],
    marca: 1,
  },
  {
    id: 3,
    nombre: 'Operador de muelle',
    departamento: 'Operaciones',
    activo: true,
    versiones: [{ version: 1, permisos: ['20:3'] }],
    marca: 1,
  },
  {
    id: 4,
    nombre: 'Facturador',
    departamento: 'Finanzas',
    activo: true,
    versiones: [{ version: 1, permisos: ['30:4'] }],
    marca: 1,
  },
];
// Catálogo de departamentos (HU06). Datos semilla como en database/rbac/003_datos_semilla.sql.
const departamentos: Omit<Departamento, 'perfilesVigentes'>[] = [
  { id: 1, nombre: 'IT', activo: true },
  { id: 2, nombre: 'Operaciones', activo: true },
  { id: 3, nombre: 'Finanzas', activo: true },
];
const conPerfiles = (d: Omit<Departamento, 'perfilesVigentes'>): Departamento => ({
  ...d,
  perfilesVigentes: perfiles.filter((p) => p.activo && p.departamento === d.nombre).length,
});
const nombreLimpio = (nombre: string) => nombre.trim().split(/\s+/).filter(Boolean).join(' ');

// Campañas de recertificación (HU11): los accesos se fotografían al abrir la campaña.
type ItemInterno = CampanaDetalle['items'][number] & { idPerfil?: number; idExcepcion?: number };
interface CampanaInterna extends Omit<
  CampanaDetalle['campana'],
  'departamento' | 'total' | 'confirmados' | 'revocados'
> {
  items: ItemInterno[];
}
const campanas: CampanaInterna[] = [];
let siguienteItem = 1;
function nuevoItem(
  p: { usuario: string; nombre: string },
  origen: ItemInterno['origen'],
  descripcion: string,
  ref: { idPerfil?: number; idExcepcion?: number },
): ItemInterno {
  return {
    id: siguienteItem++,
    usuario: p.usuario,
    nombre: p.nombre,
    origen,
    descripcion,
    decision: null,
    motivo: null,
    decididaPor: null,
    decididaEn: null,
    ...ref,
  };
}
const resumenCampana = (c: CampanaInterna): CampanaDetalle['campana'] => ({
  id: c.id,
  idDepartamento: c.idDepartamento,
  departamento: departamentos.find((d) => d.id === c.idDepartamento)!.nombre,
  estado: c.estado,
  abiertaEn: c.abiertaEn,
  abiertaPor: c.abiertaPor,
  cerradaEn: c.cerradaEn,
  cerradaPor: c.cerradaPor,
  total: c.items.length,
  confirmados: c.items.filter((x) => x.decision === 'CONFIRMA').length,
  revocados: c.items.filter((x) => x.decision === 'REVOCA').length,
});
const detalleCampana = (c: CampanaInterna): CampanaDetalle => ({
  campana: resumenCampana(c),
  items: c.items.map((i) => ({
    id: i.id,
    usuario: i.usuario,
    nombre: i.nombre,
    origen: i.origen,
    descripcion: i.descripcion,
    decision: i.decision,
    motivo: i.motivo,
    decididaPor: i.decididaPor,
    decididaEn: i.decididaEn,
  })),
});

const ultima = (p: PerfilInterno) => p.versiones[p.versiones.length - 1];
const resumenPerfil = (p: PerfilInterno): Perfil => ({
  id: p.id,
  nombre: p.nombre,
  departamento: p.departamento,
  version: ultima(p).version,
  activo: p.activo,
});

const directorio = ['rsalas', 'ctorres', 'lrojas', 'mgarcia', 'jperez', 'nuevo01'];
const persona = (
  usuario: string,
  nombre: string,
  departamento: string,
  rol: Sesion['rol'],
  cuenta: Persona['cuenta'],
  idPerfiles: number[],
): Persona => ({
  usuario,
  nombre,
  departamento,
  rol,
  cuenta,
  estado: 'ACTIVO',
  asignaciones: idPerfiles.map((idPerfil) => ({ idPerfil, version: 1 })),
  marca: 1,
});
const personas: Persona[] = [
  persona('rsalas', 'Rodrigo Salas', 'IT', 'ADMINISTRADOR_TI', 'ACTIVA', [1]),
  persona('ctorres', 'Camila Torres', 'IT', 'ADMINISTRADOR_TI', 'ACTIVA', [1]),
  persona('lrojas', 'Luis Rojas', 'Operaciones', 'COLABORADOR', 'ACTIVA', [3]),
  persona('mgarcia', 'María García', 'Finanzas', 'COLABORADOR', 'ACTIVA', [4, 3]),
  persona('jperez', 'Juan Pérez', 'Operaciones', 'COLABORADOR', 'ACTIVA', [2, 3]),
  persona('nuevo01', 'Nuevo Ingreso', 'Operaciones', 'COLABORADOR', null, []),
];
const excepciones: (Excepcion & { clavePermiso: string })[] = [];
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
  if (sesion.rol !== 'ADMINISTRADOR_TI') {
    registrar('ACCESO_DENEGADO', sesion.usuario, { justificacion: 'Su rol no permite esta acción' });
    throw new ErrorApi('ERR-09', 'No tiene permiso para realizar esta acción.', 403);
  }
  return sesion;
};
const exigirSesion = () => {
  if (!sesion) throw new ErrorApi('HTTP-401', 'Su sesión terminó. Ingrese nuevamente.', 401);
  return sesion;
};
const conflicto = () =>
  new ErrorApi('ERR-05', 'Otro administrador modificó este registro. Recargue antes de continuar.', 409);
const faltanCampos = () => new ErrorApi('ERR-03', 'Complete los campos obligatorios marcados.');
const hoy = () => new Date().toISOString().slice(0, 10);
const sumarDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

// Bitácora simulada: solo se agregan eventos, nunca se modifican ni se borran (como la tabla ledger real).
const bitacora: EventoBitacora[] = [];
function registrar(
  tipo: string,
  usuario: string | null,
  datos: { justificacion?: string; ticket?: string; detalle?: Record<string, unknown>; operador?: string } = {},
) {
  const p = usuario ? buscar(usuario) : undefined;
  bitacora.push({
    id: bitacora.length + 1,
    idOperacion: crypto.randomUUID(),
    fechaUtc: new Date().toISOString(),
    tipo,
    operador: datos.operador ?? sesion?.usuario ?? null,
    usuario: p?.usuario ?? usuario,
    nombreColaborador: p?.nombre ?? null,
    ticket: datos.ticket ?? null,
    justificacion: datos.justificacion ?? null,
    detalle: datos.detalle ?? {},
    anulaA: null,
    adjuntos: [],
  });
}
for (const p of personas.filter((x) => x.cuenta === 'ACTIVA'))
  registrar('CARGA_INICIAL', p.usuario, {
    operador: 'SEED_RBAC',
    justificacion: 'Migración inicial desde el sistema legado',
  });

/** Permisos efectivos = perfiles (en la versión de cada persona) + concesiones − retiros vigentes (MotorPermisos). */
function permisosDe(p: Persona): PermisoEfectivo[] {
  if (p.estado !== 'ACTIVO') return []; // CP-06: un colaborador desactivado no tiene permisos
  const lista = new Map<string, PermisoEfectivo>();
  for (const a of p.asignaciones) {
    const perfil = perfiles.find((x) => x.id === a.idPerfil)!;
    const version = perfil.versiones.find((v) => v.version === a.version)!;
    for (const k of version.permisos) {
      if (lista.has(k)) continue;
      const c = delCatalogo(k);
      lista.set(k, {
        sistema: c.sistema,
        perfil: c.perfilLegado,
        origen: 'PERFIL',
        detalle: `${perfil.nombre} v${a.version}`,
        vence: null,
      });
    }
  }
  const vigentes = excepciones.filter((e) => e.usuario === p.usuario && e.estado === 'APROBADA' && e.termina >= hoy());
  for (const e of vigentes.filter((x) => x.tipo === 'CONCESION')) {
    const c = delCatalogo(e.clavePermiso);
    lista.set(e.clavePermiso, {
      sistema: c.sistema,
      perfil: c.perfilLegado,
      origen: 'EXCEPCION',
      detalle: `Concesión · ticket ${e.ticket}`,
      vence: e.termina,
    });
  }
  for (const e of vigentes.filter((x) => x.tipo === 'RETIRO')) lista.delete(e.clavePermiso);
  return [...lista.values()];
}

function colaboradorDe(p: Persona): Colaborador {
  return {
    usuario: p.usuario,
    nombre: p.nombre,
    departamento: p.departamento,
    estado: p.estado,
    tieneCuenta: p.cuenta === 'ACTIVA',
    perfiles: p.asignaciones.map((a) => ({
      idPerfil: a.idPerfil,
      nombre: perfiles.find((x) => x.id === a.idPerfil)!.nombre,
      version: a.version,
    })),
    permisos: permisosDe(p),
    excepciones: excepciones.filter((e) => e.usuario === p.usuario).map(sinClave),
    marca: String(p.marca),
  };
}
const sinClave = (e: Excepcion & { clavePermiso?: string }): Excepcion => {
  const copia = { ...e, adjuntos: [...e.adjuntos] };
  delete copia.clavePermiso;
  return copia;
};

function personaActiva(usuario: string) {
  const p = buscar(usuario);
  if (!p) throw new ErrorApi('ERR-01', 'No encontramos ese colaborador.', 404);
  if (p.estado !== 'ACTIVO') throw new ErrorApi('ERR-02', 'El colaborador está desactivado.');
  return p;
}

function perfilDetalle(p: PerfilInterno): PerfilDetalle {
  return {
    ...resumenPerfil(p),
    permisos: ultima(p).permisos.map(delCatalogo),
    asignados: personas
      .filter((x) => x.estado === 'ACTIVO')
      .flatMap((x) =>
        x.asignaciones
          .filter((a) => a.idPerfil === p.id)
          .map((a) => ({ usuario: x.usuario, nombre: x.nombre, version: a.version })),
      ),
    marca: String(p.marca),
  };
}

// Solo para las pruebas automáticas: simula que OTRO administrador (en otro servidor) cambió un registro,
// para probar el rechazo controlado 409 / ERR-05 (T-17, T-20) sin tener dos servidores.
if (typeof window !== 'undefined')
  Object.assign(window, {
    __mscSimulado: {
      cambioExternoColaborador: (usuario: string) => buscar(usuario)!.marca++,
      cambioExternoPerfil: (id: number) => perfiles.find((x) => x.id === id)!.marca++,
    },
  });

const TIPOS_ADJUNTO = ['pdf', 'doc', 'docx', 'msg', 'jpg', 'jpeg', 'png'];
const CINCO_MB = 5 * 1024 * 1024;

export const apiSimulada: Api = {
  async ingresar(usuario, contrasena) {
    await espera();
    const p = buscar(usuario);
    const clave = usuario.trim().toLowerCase();
    if ((intentos[clave] ?? 0) >= 5)
      throw new ErrorApi('ERR-14', 'La cuenta está bloqueada por 15 minutos por intentos fallidos.', 423);
    const correcta =
      p?.cuenta === 'ACTIVA' && p.estado === 'ACTIVO' && (contrasena === CONTRASENA_PRUEBA || contrasena === p.clave);
    if (!p || !correcta) {
      intentos[clave] = (intentos[clave] ?? 0) + 1;
      if (p?.cuenta === 'ACTIVA')
        registrar('LOGIN_FALLIDO', p.usuario, {
          operador: p.usuario,
          detalle: { intento: intentos[clave], bloqueada: intentos[clave] >= 5 },
        });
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
      throw new ErrorApi('ERR-01', 'No encontramos una identidad corporativa activa con ese usuario.');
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
    if (!s || s.estado !== 'PENDIENTE') throw conflicto();
    const perfil = perfiles.find((p) => p.id === idPerfil);
    if (!perfil?.activo) throw new ErrorApi('ERR-06', 'El elemento no está vigente.');
    if (sesion!.usuario === s.usuario)
      throw new ErrorApi('ERR-04', 'No puede aprobar una solicitud creada por usted.', 403);
    s.estado = 'APROBADA';
    const p = buscar(s.usuario)!;
    p.cuenta = 'PENDIENTE_ACTIVACION';
    p.asignaciones.push({ idPerfil, version: ultima(perfiles.find((x) => x.id === idPerfil)!).version });
    p.marca++;
    registrar('ACCESO_APROBADO', p.usuario, {
      justificacion: 'Solicitud de acceso aprobada',
      detalle: { idSolicitud: id, idPerfil, version: ultima(perfil).version },
    });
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
    // Como la API real: todos, también los desactivados (las pantallas que asignan muestran solo los vigentes).
    return perfiles.map(resumenPerfil);
  },

  async misPermisos() {
    await espera();
    return permisosDe(buscar(exigirSesion().usuario)!);
  },

  async sesionActual() {
    await espera(100);
    return { ...exigirSesion() };
  },

  async cambiarContrasena(actual, nueva) {
    await espera();
    const p = buscar(exigirSesion().usuario)!;
    if (!actual || !nueva) throw faltanCampos();
    if (actual !== CONTRASENA_PRUEBA && actual !== p.clave)
      throw new ErrorApi('ERR-13', 'La contraseña actual no es correcta.');
    if (nueva.length < 12 || nueva.toLowerCase().includes(p.usuario) || /^\d+$/.test(nueva) || nueva === actual)
      throw new ErrorApi('ERR-16', 'Use al menos 12 caracteres y evite contraseñas comunes o su nombre de usuario.');
    p.clave = nueva;
  },

  // ---------- Hito 2 ----------

  async catalogoPermisos() {
    await espera(100);
    exigirAdmin();
    return catalogo.map((c) => ({ ...c }));
  },

  async obtenerPerfil(id) {
    await espera();
    exigirAdmin();
    const p = perfiles.find((x) => x.id === id);
    if (!p) throw new ErrorApi('ERR-06', 'El elemento no está vigente.', 404);
    return perfilDetalle(p);
  },

  async guardarVersionPerfil(id, cambio) {
    await espera();
    exigirAdmin();
    const p = perfiles.find((x) => x.id === id);
    if (!p?.activo) throw new ErrorApi('ERR-06', 'El elemento no está vigente.');
    if (cambio.marca !== String(p.marca)) throw conflicto(); // T-17: otro admin guardó antes
    if (!cambio.motivo.trim() || cambio.permisos.length === 0) throw faltanCampos();
    if (cambio.aplicarA === 'ALGUNOS' && cambio.usuarios.length === 0) throw faltanCampos();
    const nueva = { version: ultima(p).version + 1, permisos: cambio.permisos.map(clave) };
    p.versiones.push(nueva);
    p.marca++;
    registrar('PERFIL_VERSIONADO', null, {
      justificacion: cambio.motivo.trim(),
      detalle: { idPerfil: id, version: nueva.version, aplicarA: cambio.aplicarA },
    });
    for (const x of personas) {
      for (const a of x.asignaciones) {
        if (a.idPerfil !== id) continue;
        if (cambio.aplicarA === 'TODOS' || cambio.usuarios.includes(x.usuario)) {
          a.version = nueva.version;
          x.marca++;
        }
      }
    }
    return perfilDetalle(p);
  },

  async listarColaboradores(texto) {
    await espera(200);
    exigirAdmin();
    const t = texto.trim().toLowerCase();
    return personas
      .filter((p) => p.cuenta !== null || p.asignaciones.length > 0)
      .filter(
        (p) =>
          !t || p.usuario.includes(t) || p.nombre.toLowerCase().includes(t) || p.departamento.toLowerCase().includes(t),
      )
      .map((p) => {
        const c = colaboradorDe(p);
        return { ...c, perfiles: c.perfiles.map((x) => `${x.nombre} v${x.version}`) };
      });
  },

  async obtenerColaborador(usuario) {
    await espera();
    exigirAdmin();
    const p = buscar(usuario);
    if (!p) throw new ErrorApi('ERR-01', 'No encontramos ese colaborador.', 404);
    return colaboradorDe(p);
  },

  async asignarPerfil(usuario, idPerfil, marca) {
    await espera();
    exigirAdmin();
    const p = personaActiva(usuario);
    if (marca !== String(p.marca)) throw conflicto();
    const perfil = perfiles.find((x) => x.id === idPerfil);
    if (!perfil?.activo) throw new ErrorApi('ERR-06', 'El elemento no está vigente.');
    if (p.asignaciones.some((a) => a.idPerfil === idPerfil))
      throw new ErrorApi('ERR-06', 'El colaborador ya tiene ese perfil.');
    p.asignaciones.push({ idPerfil, version: ultima(perfil).version });
    p.marca++;
    registrar('PERFIL_ASIGNADO', p.usuario, { detalle: { idPerfil, version: ultima(perfil).version } });
  },

  async quitarPerfil(usuario, idPerfil, marca) {
    await espera();
    exigirAdmin();
    const p = personaActiva(usuario);
    if (marca !== String(p.marca)) throw conflicto();
    p.asignaciones = p.asignaciones.filter((a) => a.idPerfil !== idPerfil);
    p.marca++;
    registrar('PERFIL_QUITADO', p.usuario, { detalle: { idPerfil } });
  },

  async darDeBaja(usuario, motivo, marca) {
    await espera();
    const yo = exigirAdmin();
    const p = personaActiva(usuario);
    if (marca !== String(p.marca)) throw conflicto();
    if (!motivo.trim()) throw faltanCampos();
    if (p.usuario === yo.usuario) throw new ErrorApi('ERR-09', 'No tiene permiso para realizar esta acción.', 403);
    p.estado = 'DESACTIVADO'; // baja inmediata: sin permisos efectivos desde ya (y se borra su copia en Redis)
    p.marca++;
    registrar('BAJA_MANUAL', p.usuario, { justificacion: motivo.trim(), detalle: { origen: 'MANUAL' } });
  },

  async compararColaboradores(a, b) {
    await espera();
    exigirAdmin();
    if (a.trim().toLowerCase() === b.trim().toLowerCase())
      throw new ErrorApi('ERR-07', 'Seleccione dos colaboradores distintos.');
    const pa = buscar(a);
    const pb = buscar(b);
    if (!pa || !pb) throw new ErrorApi('ERR-01', 'No encontramos uno de los colaboradores.', 404);
    return { a: colaboradorDe(pa), b: colaboradorDe(pb) };
  },

  async clonarPerfiles(origen, destino, motivo, ticket, elegidos) {
    await espera();
    exigirAdmin();
    if (origen.trim().toLowerCase() === destino.trim().toLowerCase())
      throw new ErrorApi('ERR-07', 'Seleccione dos colaboradores distintos.');
    if (!motivo.trim() || !ticket.trim()) throw faltanCampos();
    if (elegidos.length === 0) throw new ErrorApi('ERR-03', 'Elija al menos un perfil para copiar.');
    const o = personaActiva(origen);
    const d = personaActiva(destino);
    // Se copian los perfiles (en su versión vigente), nunca las excepciones (HU07).
    for (const a of o.asignaciones.filter((x) => elegidos.includes(x.idPerfil)))
      if (!d.asignaciones.some((x) => x.idPerfil === a.idPerfil)) d.asignaciones.push({ ...a });
    d.marca++;
    registrar('PERFILES_CLONADOS', d.usuario, {
      justificacion: motivo.trim(),
      ticket: ticket.trim(),
      detalle: { origen: o.usuario, perfiles: elegidos },
    });
  },

  async listarExcepciones(estado) {
    await espera();
    exigirAdmin();
    for (const e of excepciones) if (e.estado === 'APROBADA' && e.termina < hoy()) e.estado = 'VENCIDA';
    return excepciones.filter((e) => estado === 'TODAS' || e.estado === estado).map(sinClave);
  },

  async solicitarExcepcion(d) {
    await espera();
    const yo = exigirAdmin();
    const p = personaActiva(d.usuario);
    if (!d.motivo.trim() || !d.ticket.trim() || !d.termina) throw faltanCampos();
    if (d.termina <= hoy() || d.termina > sumarDias(180))
      throw new ErrorApi('ERR-11', 'La fecha de término debe estar dentro de 180 días.');
    for (const a of d.adjuntos) {
      const ext = a.name.split('.').pop()?.toLowerCase() ?? '';
      if (!TIPOS_ADJUNTO.includes(ext) || a.size > CINCO_MB)
        throw new ErrorApi('ERR-10', `El archivo ${a.name} supera el tamaño o el formato permitido.`);
    }
    const c = catalogo.find((x) => x.idSistema === d.idSistema && x.idPerfilLegado === d.idPerfilLegado);
    if (!c) throw new ErrorApi('ERR-06', 'El elemento no está vigente.');
    excepciones.push({
      id: excepciones.length + 1,
      usuario: p.usuario,
      nombreColaborador: p.nombre,
      tipo: d.tipo,
      sistema: c.sistema,
      perfilLegado: c.perfilLegado,
      clavePermiso: clave(c),
      termina: d.termina,
      motivo: d.motivo.trim(),
      ticket: d.ticket.trim(),
      solicitadaPor: yo.usuario,
      estado: 'PENDIENTE',
      adjuntos: d.adjuntos.map((a) => ({
        nombre: a.name,
        tipo: a.name.split('.').pop()!.toLowerCase(),
        bytes: a.size,
      })),
    });
    registrar('EXCEPCION_SOLICITADA', p.usuario, {
      justificacion: d.motivo.trim(),
      ticket: d.ticket.trim(),
      detalle: { idExcepcion: excepciones.length, tipo: d.tipo },
    });
  },

  async aprobarExcepcion(id) {
    await espera();
    const yo = exigirAdmin();
    const e = excepciones.find((x) => x.id === id);
    if (!e || e.estado !== 'PENDIENTE') throw conflicto();
    if (e.solicitadaPor === yo.usuario) {
      registrar('INTENTO_AUTOAPROBACION', e.usuario, {
        justificacion: 'Intentó resolver una excepción que él mismo pidió',
        detalle: { idExcepcion: id },
      });
      throw new ErrorApi('ERR-04', 'No puede aprobar una solicitud creada por usted.', 403);
    }
    e.estado = 'APROBADA';
    buscar(e.usuario)!.marca++;
    registrar('EXCEPCION_APROBADA', e.usuario, { detalle: { idExcepcion: id } });
  },

  async rechazarExcepcion(id, motivo) {
    await espera();
    const yo = exigirAdmin();
    const e = excepciones.find((x) => x.id === id);
    if (!e || e.estado !== 'PENDIENTE') throw conflicto();
    if (!motivo.trim()) throw faltanCampos();
    if (e.solicitadaPor === yo.usuario)
      throw new ErrorApi('ERR-04', 'No puede aprobar una solicitud creada por usted.', 403);
    e.estado = 'RECHAZADA';
    registrar('EXCEPCION_RECHAZADA', e.usuario, { justificacion: motivo.trim(), detalle: { idExcepcion: id } });
  },

  async crearPerfil(d) {
    await espera();
    exigirAdmin();
    const nombre = nombreLimpio(d.nombre);
    if (!nombre || nombre.length > 100 || d.permisos.length === 0 || !d.motivo.trim())
      throw new ErrorApi(
        'ERR-03',
        'Complete los campos obligatorios marcados: nombre, departamento, al menos un permiso y el motivo.',
      );
    const dep = departamentos.find((x) => x.id === d.idDepartamento && x.activo);
    if (!dep) throw new ErrorApi('ERR-06', 'El departamento no existe o está desactivado.');
    if (perfiles.some((x) => x.departamento === dep.nombre && x.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new ErrorApi('ERR-06', 'Ya existe un perfil con ese nombre en el departamento.', 409);
    const claves = d.permisos.map(clave);
    if (claves.some((k) => !catalogo.some((c) => clave(c) === k)))
      throw new ErrorApi('ERR-03', 'Uno de los permisos elegidos no existe en el catálogo.');
    const nuevo: PerfilInterno = {
      id: Math.max(...perfiles.map((x) => x.id)) + 1,
      nombre,
      departamento: dep.nombre,
      activo: true,
      versiones: [{ version: 1, permisos: [...new Set(claves)] }],
      marca: 1,
    };
    perfiles.push(nuevo);
    registrar('PERFIL_CREADO', null, {
      justificacion: d.motivo.trim(),
      detalle: { idPerfil: nuevo.id, nombre, idDepartamento: dep.id, version: 1 },
    });
    return perfilDetalle(nuevo);
  },

  async cambiarEstadoPerfil(id, activo, motivo, marca) {
    await espera();
    exigirAdmin();
    const p = perfiles.find((x) => x.id === id);
    if (!p) throw new ErrorApi('ERR-06', 'El perfil no existe.', 404);
    if (!activo && !motivo.trim()) throw faltanCampos();
    if (!activo && personas.some((x) => x.estado === 'ACTIVO' && x.asignaciones.some((a) => a.idPerfil === id)))
      throw new ErrorApi(
        'ERR-06',
        'El perfil tiene colaboradores asignados. Quíteselo o asígneles otro perfil antes de desactivarlo.',
        409,
      );
    if (activo && !departamentos.some((d) => d.nombre === p.departamento && d.activo))
      throw new ErrorApi('ERR-06', 'El departamento del perfil está desactivado. Actívelo primero.');
    if (marca !== String(p.marca)) throw conflicto();
    p.activo = activo;
    p.marca++;
    registrar(activo ? 'PERFIL_ACTIVADO' : 'PERFIL_DESACTIVADO', null, {
      justificacion: motivo.trim() || undefined,
      detalle: { idPerfil: id, version: ultima(p).version },
    });
    return perfilDetalle(p);
  },

  async listarDepartamentos() {
    await espera(150);
    exigirAdmin();
    return [...departamentos]
      .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre))
      .map(conPerfiles);
  },

  async crearDepartamento(nombreEscrito) {
    await espera();
    exigirAdmin();
    const nombre = nombreLimpio(nombreEscrito);
    if (!nombre || nombre.length > 100)
      throw new ErrorApi('ERR-03', 'Escriba el nombre del departamento (hasta 100 caracteres).');
    if (departamentos.some((d) => d.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new ErrorApi('ERR-06', 'Ya existe un departamento con ese nombre.', 409);
    const nuevo = { id: Math.max(...departamentos.map((d) => d.id)) + 1, nombre, activo: true };
    departamentos.push(nuevo);
    registrar('DEPARTAMENTO_CREADO', null, { detalle: { idDepartamento: nuevo.id, nombre } });
    return conPerfiles(nuevo);
  },

  async renombrarDepartamento(id, nombreEscrito) {
    await espera();
    exigirAdmin();
    const nombre = nombreLimpio(nombreEscrito);
    if (!nombre || nombre.length > 100)
      throw new ErrorApi('ERR-03', 'Escriba el nombre del departamento (hasta 100 caracteres).');
    const d = departamentos.find((x) => x.id === id);
    if (!d) throw new ErrorApi('ERR-06', 'El departamento no existe.', 404);
    if (departamentos.some((x) => x.id !== id && x.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new ErrorApi('ERR-06', 'Ya existe un departamento con ese nombre.', 409);
    const anterior = d.nombre;
    for (const p of perfiles) if (p.departamento === anterior) p.departamento = nombre;
    d.nombre = nombre;
    registrar('DEPARTAMENTO_RENOMBRADO', null, { detalle: { idDepartamento: id, anterior, nombre } });
  },

  async cambiarEstadoDepartamento(id, activo, motivo) {
    await espera();
    exigirAdmin();
    const d = departamentos.find((x) => x.id === id);
    if (!d) throw new ErrorApi('ERR-06', 'El departamento no existe.', 404);
    if (!activo && !motivo.trim()) throw faltanCampos();
    if (!activo && conPerfiles(d).perfilesVigentes > 0)
      throw new ErrorApi(
        'ERR-06',
        'El departamento tiene perfiles vigentes. Desactive o mueva esos perfiles antes de desactivarlo.',
        409,
      );
    d.activo = activo;
    registrar(activo ? 'DEPARTAMENTO_ACTIVADO' : 'DEPARTAMENTO_DESACTIVADO', null, {
      justificacion: motivo.trim() || undefined,
      detalle: { idDepartamento: id },
    });
  },

  async listarCampanas() {
    await espera(150);
    exigirAdmin();
    return [...campanas]
      .sort((a, b) => (a.estado === b.estado ? b.id - a.id : a.estado === 'ABIERTA' ? -1 : 1))
      .map((c) => resumenCampana(c));
  },

  async obtenerCampana(id) {
    await espera();
    exigirAdmin();
    const c = campanas.find((x) => x.id === id);
    if (!c) throw new ErrorApi('ERR-06', 'La campaña no existe.', 404);
    return detalleCampana(c);
  },

  async abrirCampana(idDepartamento) {
    await espera();
    const yo = exigirAdmin();
    const dep = departamentos.find((d) => d.id === idDepartamento && d.activo);
    if (!dep) throw new ErrorApi('ERR-06', 'El departamento no existe o está desactivado.');
    if (campanas.some((c) => c.idDepartamento === idDepartamento && c.estado === 'ABIERTA'))
      throw new ErrorApi('ERR-06', 'Ese departamento ya tiene una campaña abierta. Ciérrela antes de abrir otra.', 409);
    const items: ItemInterno[] = [];
    for (const p of personas.filter((x) => x.estado === 'ACTIVO' && x.departamento === dep.nombre)) {
      for (const a of p.asignaciones)
        items.push(
          nuevoItem(p, 'PERFIL', `Perfil ${perfiles.find((x) => x.id === a.idPerfil)!.nombre} v${a.version}`, {
            idPerfil: a.idPerfil,
          }),
        );
      for (const e of excepciones.filter(
        (x) => x.usuario === p.usuario && x.tipo === 'CONCESION' && x.estado === 'APROBADA' && x.termina >= hoy(),
      ))
        items.push(
          nuevoItem(p, 'EXCEPCION', `Excepción ${e.sistema} / ${e.perfilLegado} hasta ${e.termina}`, {
            idExcepcion: e.id,
          }),
        );
    }
    if (items.length === 0)
      throw new ErrorApi('ERR-06', 'Las personas activas de ese departamento no tienen accesos vigentes que revisar.');
    const c: CampanaInterna = {
      id: campanas.length + 1,
      idDepartamento,
      estado: 'ABIERTA',
      abiertaEn: new Date().toISOString(),
      abiertaPor: yo.usuario,
      cerradaEn: null,
      cerradaPor: null,
      items,
    };
    campanas.push(c);
    registrar('RECERTIFICACION_ABIERTA', null, { detalle: { idCampana: c.id, idDepartamento, accesos: items.length } });
    return detalleCampana(c);
  },

  async decidirAcceso(idCampana, idItem, decision, motivo) {
    await espera();
    const yo = exigirAdmin();
    const c = campanas.find((x) => x.id === idCampana);
    const it = c?.items.find((x) => x.id === idItem);
    if (!c || !it) throw new ErrorApi('ERR-06', 'La campaña o el acceso no existen.', 404);
    if (decision === 'REVOCA' && !motivo.trim())
      throw new ErrorApi('ERR-03', 'Elija confirmar o revocar. Para revocar, escriba el motivo.');
    if (c.estado !== 'ABIERTA')
      throw new ErrorApi('ERR-05', 'La campaña ya está cerrada: es de solo lectura. Recargue para ver su estado.', 409);
    if (it.decision)
      throw new ErrorApi('ERR-05', 'Otro administrador ya revisó ese acceso. Recargue para ver su decisión.', 409);
    it.decision = decision;
    it.motivo = motivo.trim() || null;
    it.decididaPor = yo.usuario;
    it.decididaEn = new Date().toISOString();
    const p = buscar(it.usuario)!;
    if (decision === 'REVOCA') {
      if (it.idPerfil) p.asignaciones = p.asignaciones.filter((a) => a.idPerfil !== it.idPerfil);
      const e = excepciones.find((x) => x.id === it.idExcepcion && x.estado === 'APROBADA');
      if (e) e.estado = 'REVOCADA';
      p.marca++;
    }
    registrar(decision === 'REVOCA' ? 'ACCESO_REVOCADO' : 'ACCESO_CONFIRMADO', p.usuario, {
      justificacion: it.motivo ?? undefined,
      detalle: { idCampana, idItem, origen: it.origen, acceso: it.descripcion },
    });
  },

  async cerrarCampana(id) {
    await espera();
    const yo = exigirAdmin();
    const c = campanas.find((x) => x.id === id);
    if (!c) throw new ErrorApi('ERR-06', 'La campaña no existe.', 404);
    if (c.estado !== 'ABIERTA')
      throw new ErrorApi('ERR-05', 'La campaña ya está cerrada: es de solo lectura. Recargue para ver su estado.', 409);
    if (c.items.some((x) => !x.decision))
      throw new ErrorApi(
        'ERR-03',
        'Quedan accesos sin revisar. Confirme o revoque cada uno antes de cerrar la campaña.',
      );
    c.estado = 'CERRADA';
    c.cerradaEn = new Date().toISOString();
    c.cerradaPor = yo.usuario;
    const r = resumenCampana(c);
    registrar('RECERTIFICACION_CERRADA', null, {
      detalle: { idCampana: id, confirmados: r.confirmados, revocados: r.revocados },
    });
  },

  async consultarBitacora(f) {
    await espera();
    exigirAdmin();
    if (f.desde && f.hasta && f.hasta < f.desde)
      throw new ErrorApi('ERR-03', 'La fecha hasta no puede ser anterior a la fecha desde.');
    const usuario = f.usuario.trim().toLowerCase();
    const ticket = f.ticket.trim();
    const dia = (iso: string) => iso.slice(0, 10);
    const lista = bitacora
      .filter((e) => !usuario || e.usuario === usuario)
      .filter((e) => !f.tipo || e.tipo === f.tipo)
      .filter((e) => !ticket || e.ticket === ticket)
      .filter((e) => !f.desde || dia(e.fechaUtc) >= f.desde)
      .filter((e) => !f.hasta || dia(e.fechaUtc) <= f.hasta)
      .slice()
      .reverse();
    const pagina = Math.max(1, f.pagina);
    return {
      total: lista.length,
      pagina,
      tamano: TAMANO_BITACORA,
      eventos: lista.slice((pagina - 1) * TAMANO_BITACORA, pagina * TAMANO_BITACORA),
    };
  },

  urlAdjunto: () => '#',

  buzonSimulado: () => buzon,
};
