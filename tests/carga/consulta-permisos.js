// Prueba de carga de la consulta de permisos de las aplicaciones (T-25, RNF-01).
// Diseño: informe EVA 2, sección 10.5 (escenarios RD-01 a RD-04).
//
//   k6 run -e URL=http://10.80.0.10 -e CLAVE_APP=... tests/carga/consulta-permisos.js
//
// Variables (-e NOMBRE=valor):
//   URL          Dirección de la puerta de entrada (nginx). Por defecto http://localhost.
//   ESCENARIO    RD-01 (por defecto), RD-02, RD-03 o RD-04. Cambia los umbrales de aceptación.
//   APLICACION   Código de la aplicación que consulta (dc_sistema). Por defecto 10 (Security.NET).
//   CLAVE_APP    Clave de esa aplicación (rbac.aplicacion.clave_hash guarda su hash). Nunca en el repositorio.
//   DURACION     Duración de cada escalón. Por defecto 5m (informe); para un ensayo rápido, 30s.
//   ADMIN, CLAVE_ADMIN  Solo RD-04: cuenta de administrador que hace 1 cambio de permisos por segundo.
//
// Escalones: 1 minuto de calentamiento y luego 150, 300 y 600 consumidores concurrentes.
// Cada consumidor consulta los permisos de un colaborador sintético (sint0001..sint1000) y espera
// 1 a 3 segundos. El 80 % de las consultas va a los 300 colaboradores "activos en hora punta".
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const URL = __ENV.URL || 'http://localhost';
const ESCENARIO = (__ENV.ESCENARIO || 'RD-01').toUpperCase();
const APLICACION = __ENV.APLICACION || '10';
const CLAVE_APP = __ENV.CLAVE_APP || '';
const DURACION = __ENV.DURACION || '5m';

// Criterios de aceptación del informe (tabla de la sección 10.5).
const CRITERIOS = {
  'RD-01': { p95: 20, errores: 0.001, aciertosCache: 0.95 }, // caché caliente
  'RD-02': { p95: 100, errores: 0.001 }, // sin caché (la API con Permisos__UsarCache=false)
  'RD-03': { p95: 100, errores: 0 }, // Redis detenido durante la carga
  'RD-04': { p95: 24, errores: 0.001, aciertosCache: 0.9 }, // RD-01 con a lo más 20 % de degradación
};
const criterio = CRITERIOS[ESCENARIO];
if (!criterio) throw new Error(`ESCENARIO desconocido: ${ESCENARIO}. Use RD-01, RD-02, RD-03 o RD-04.`);

const aciertosCache = new Rate('aciertos_cache');
const bytesDocumento = new Trend('bytes_documento');
const desfasesCache = new Counter('desfases_cache');

const escalon = (vus, inicio) => ({
  executor: 'constant-vus',
  exec: 'consultar',
  vus,
  duration: DURACION,
  startTime: inicio,
  tags: { escalon: String(vus) },
});
const minutos = (texto) => {
  const n = parseFloat(texto);
  return texto.endsWith('s') ? n / 60 : n;
};
const d = minutos(DURACION);

const escenarios = {
  calentamiento: {
    executor: 'constant-vus',
    exec: 'consultar',
    vus: 50,
    duration: '1m',
    tags: { escalon: 'calentamiento' },
  },
  escalon_150: escalon(150, '1m'),
  escalon_300: escalon(300, `${1 + d}m`),
  escalon_600: escalon(600, `${1 + 2 * d}m`),
};
if (ESCENARIO === 'RD-04') {
  // Un cambio de permisos por segundo mientras dura la carga. CP-41: justo después de cada cambio, la consulta
  // de las aplicaciones (Redis) debe devolver lo mismo que ve el administrador (SQL); si no, es un desfase.
  escenarios.cambios = {
    executor: 'constant-arrival-rate',
    exec: 'cambiarPermisos',
    rate: 1,
    timeUnit: '1s',
    duration: `${1 + 3 * d}m`,
    preAllocatedVUs: 5,
  };
}

const umbrales = {
  // El criterio se mide en el escalón de 600 consumidores.
  'http_req_duration{escalon:600,tipo:consulta}': [`p(95)<${criterio.p95}`],
  'http_req_failed{tipo:consulta}': [`rate<=${criterio.errores}`],
};
if (criterio.aciertosCache) umbrales['aciertos_cache{escalon:600}'] = [`rate>=${criterio.aciertosCache}`];
if (ESCENARIO === 'RD-04') umbrales.desfases_cache = ['count==0'];

export const options = {
  scenarios: escenarios,
  thresholds: umbrales,
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
};

// 80 % de las consultas a sint0001..sint0300; 20 % a sint0301..sint1000.
function colaborador() {
  const n = Math.random() < 0.8 ? 1 + Math.floor(Math.random() * 300) : 301 + Math.floor(Math.random() * 700);
  return `sint${String(n).padStart(4, '0')}`;
}

const encabezados = { 'X-Aplicacion': APLICACION, 'X-Clave-Aplicacion': CLAVE_APP };

export function consultar() {
  const usuario = colaborador();
  const r = http.get(`${URL}/api/aplicaciones/permisos/${usuario}`, {
    headers: encabezados,
    tags: { tipo: 'consulta', name: 'GET /api/aplicaciones/permisos/{usuario}' },
  });
  check(r, {
    'responde 200': (x) => x.status === 200,
    'trae la lista de permisos': (x) => x.status === 200 && Array.isArray(x.json('permisos')),
  });
  if (r.status === 200) {
    aciertosCache.add(r.headers['X-Cache'] === 'HIT');
    bytesDocumento.add(r.body.length);
  }
  sleep(1 + Math.random() * 2);
}

// ---------- RD-04: un cambio de permisos por segundo ----------
const clave = (p) => `${p.sistema}/${p.perfil}`;

// RD-04: se ingresa UNA sola vez, al comenzar. Si falla, la prueba se detiene de inmediato: reintentar cada segundo
// con una contraseña equivocada bloquearía la cuenta (5 intentos fallidos = 15 minutos bloqueada, ERR-14).
export function setup() {
  if (ESCENARIO !== 'RD-04') return {};
  const r = http.post(
    `${URL}/api/auth/ingresar`,
    JSON.stringify({ usuario: __ENV.ADMIN, contrasena: __ENV.CLAVE_ADMIN }),
    { headers: { 'Content-Type': 'application/json' }, tags: { tipo: 'cambio' } },
  );
  // La cookie lleva el atributo Secure; se lee directo del encabezado Set-Cookie para no depender de él.
  const encabezado = [].concat(r.headers['Set-Cookie'] || []).join('\n');
  const encontrada = /msc_sesion=([^;\s]+)/.exec(encabezado);
  if (r.status !== 200 || !encontrada) {
    const motivo =
      r.status === 401
        ? 'usuario o contraseña incorrectos (ERR-13)'
        : r.status === 423
          ? 'la cuenta está bloqueada 15 minutos por intentos fallidos (ERR-14)'
          : `respuesta HTTP ${r.status}`;
    exec.test.abort(`RD-04: no se pudo ingresar como ${__ENV.ADMIN}: ${motivo}.`);
  }
  return { cookie: encontrada[1] };
}

export function cambiarPermisos(datos) {
  const opciones = {
    headers: { Cookie: `msc_sesion=${datos.cookie}`, 'Content-Type': 'application/json' },
    tags: { tipo: 'cambio' },
  };
  const usuario = colaborador();
  const antes = http.get(`${URL}/api/colaboradores/${usuario}`, opciones);
  if (antes.status !== 200) return;
  const actual = antes.json();
  const perfil = actual.perfiles[0];
  const cambio = perfil
    ? http.del(
        `${URL}/api/colaboradores/${usuario}/perfiles/${perfil.idPerfil}?marca=${encodeURIComponent(actual.marca)}`,
        null,
        opciones,
      )
    : http.post(
        `${URL}/api/colaboradores/${usuario}/perfiles`,
        JSON.stringify({ idPerfil: 3, marca: actual.marca }),
        opciones,
      );
  if (cambio.status !== 204) return;

  // Lo que ve el administrador (SQL Server) contra lo que reciben las aplicaciones (Redis), justo después del cambio.
  const sql = http.get(`${URL}/api/colaboradores/${usuario}`, opciones).json('permisos').map(clave).sort();
  const app = http.get(`${URL}/api/aplicaciones/permisos/${usuario}`, {
    headers: encabezados,
    tags: { tipo: 'verificacion' },
  });
  const cache = app.status === 200 ? app.json('permisos').map(clave).sort() : null;
  const iguales = cache !== null && JSON.stringify(sql) === JSON.stringify(cache);
  check(null, { 'CP-41: la consulta de las aplicaciones refleja el cambio al instante': () => iguales });
  if (!iguales) desfasesCache.add(1);
}

// Resumen en español al terminar.
export function handleSummary(datos) {
  const m = datos.metrics;
  const valor = (nombre, est) => (m[nombre] && m[nombre].values[est] !== undefined ? m[nombre].values[est] : null);
  const p95 = valor('http_req_duration{escalon:600,tipo:consulta}', 'p(95)');
  const errores = valor('http_req_failed{tipo:consulta}', 'rate');
  const cache = valor('aciertos_cache{escalon:600}', 'rate');
  const fila = (t, v, ok) => `| ${t} | ${v} | ${ok === null ? '—' : ok ? 'Cumple' : 'NO cumple'} |`;
  const texto = [
    `# Resultado de la prueba de carga · ${ESCENARIO}`,
    '',
    `Fecha: ${new Date().toISOString()} · URL: ${URL} · Duración por escalón: ${DURACION}`,
    '',
    '| Medida (escalón de 600) | Valor | Criterio |',
    '|---|---|---|',
    fila(
      `P95 (meta < ${criterio.p95} ms)`,
      p95 === null ? 'sin datos' : `${p95.toFixed(1)} ms`,
      p95 === null ? null : p95 < criterio.p95,
    ),
    fila(
      `Tasa de error (meta ≤ ${criterio.errores * 100} %)`,
      errores === null ? 'sin datos' : `${(errores * 100).toFixed(3)} %`,
      errores === null ? null : errores <= criterio.errores,
    ),
    criterio.aciertosCache
      ? fila(
          `Aciertos de caché (meta ≥ ${criterio.aciertosCache * 100} %)`,
          cache === null ? 'sin datos' : `${(cache * 100).toFixed(1)} %`,
          cache === null ? null : cache >= criterio.aciertosCache,
        )
      : '',
    fila('Consultas por segundo (total)', (valor('http_reqs', 'rate') || 0).toFixed(1), null),
    fila(
      'P50 / P99 (todas las consultas)',
      `${(valor('http_req_duration', 'med') || 0).toFixed(1)} / ${(valor('http_req_duration', 'p(99)') || 0).toFixed(1)} ms`,
      null,
    ),
    fila('Tamaño del documento JSON (promedio)', `${Math.round(valor('bytes_documento', 'avg') || 0)} bytes`, null),
    ESCENARIO === 'RD-04'
      ? fila(
          'Desfases SQL/Redis después de un cambio (CP-41)',
          valor('desfases_cache', 'count') || 0,
          (valor('desfases_cache', 'count') || 0) === 0,
        )
      : '',
    '',
  ].filter((l) => l !== '');
  const base = `tests/carga/resultados/${ESCENARIO}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
  return {
    stdout: texto.join('\n') + '\n',
    [`${base}.md`]: texto.join('\n') + '\n',
    [`${base}.json`]: JSON.stringify(datos, null, 2),
  };
}
