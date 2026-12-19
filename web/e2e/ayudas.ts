import { expect, Page, request, test } from '@playwright/test';
import { enlaceDeMailpit } from './buzon-real';

/** true cuando las pruebas corren contra un portal desplegado (PORTAL_URL), conectado a la API real. */
export const API_REAL = !!process.env.PORTAL_URL;

/**
 * Salta la prueba contra un portal desplegado y deja el motivo en el informe. Se usa en las pruebas que cambian
 * datos conocidos (dar de baja, desactivar perfiles, revocar accesos): en los servidores dejarían los datos de
 * evaluación distintos de lo que describe el manual. En modo simulado siempre corren.
 */
export function necesitaEnApiReal(motivo: string) {
  test.skip(API_REAL, `Solo con la API simulada: ${motivo}`);
}

/**
 * Contraseña de las cuentas de prueba (rsalas, ctorres, lrojas, mgarcia, jperez).
 * En modo simulado es la de desarrollo (web/src/api/simulado.ts). Contra un portal desplegado se lee de la
 * variable PRUEBAS_CLAVE: la de los servidores no está en el repositorio (CLAVE_CUENTAS_PRUEBA en secretos.env).
 */
const CLAVE_DESARROLLO = 'Puerto.Seguro.2026';
function claveDeLosServidores(): string {
  const clave = process.env.PRUEBAS_CLAVE;
  if (!clave) throw new Error('Falta PRUEBAS_CLAVE (contraseña de las cuentas de prueba del servidor).');
  return clave;
}
export const CLAVE_PRUEBA = API_REAL ? claveDeLosServidores() : CLAVE_DESARROLLO;
export const CLAVE_NUEVA = 'Muelle.Norte.2026';

export async function abrirPortal(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
}

export async function ingresar(page: Page, usuario: string, clave: string) {
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

export async function cerrarSesion(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
}

/** Mensaje de error visible en pantalla (role=alert). */
export const alerta = (page: Page) => page.getByRole('alert');

/** Pide acceso desde la pantalla de ingreso. */
export async function solicitarAcceso(page: Page, usuario: string) {
  await page.getByRole('button', { name: '¿Primera vez? Solicitar acceso' }).click();
  await page.getByLabel('Usuario del directorio').fill(usuario);
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
}

/** rsalas ingresa y aprueba la solicitud del usuario con el perfil indicado. */
export async function aprobarComoAdmin(page: Page, usuario: string, perfil: string) {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await expect(page.getByRole('heading', { name: 'Solicitudes de acceso' })).toBeVisible();
  const lista = page.getByLabel(`Perfil inicial para ${usuario}`);
  const valor = await lista.locator('option', { hasText: perfil }).getAttribute('value');
  await lista.selectOption(valor!);
  await page
    .getByRole('row', { name: new RegExp(usuario) })
    .getByRole('button', { name: 'Aprobar' })
    .click();
  await expect(page.getByRole('status')).toContainText('Aprobada');
}

/**
 * Lee el enlace más reciente que le llegó al usuario: del buzón de prueba en modo simulado, o de Mailpit
 * en los servidores (API real).
 */
export async function enlaceDelBuzon(page: Page, usuario: string): Promise<string> {
  if (API_REAL) return enlaceDeMailpit(page, usuario);
  const correo = page.locator('.buzon p', { hasText: usuario }).first();
  await expect(correo).toBeVisible();
  const href = await correo.getByRole('link', { name: 'Abrir el enlace' }).getAttribute('href');
  return href!;
}

/** Abre un enlace del correo sin recargar la página (los datos simulados viven en memoria). */
export async function abrirEnlace(page: Page, href: string) {
  await page.evaluate((h) => (location.hash = h), href);
}

/** Crea la contraseña en la pantalla del enlace. */
export async function crearContrasena(page: Page, clave: string, repetir = clave) {
  await page.getByLabel('Nueva contraseña').fill(clave);
  await page.getByLabel('Repetir contraseña').fill(repetir);
  await page.getByRole('button', { name: 'Crear contraseña' }).click();
}

/**
 * Contra la API real los cambios de contraseña son de verdad: al final de una prueba se deja la cuenta de prueba
 * otra vez con CLAVE_PRUEBA, recuperándola por correo, para que las demás pruebas (y la próxima corrida) sigan funcionando.
 */
export async function devolverClaveDePrueba(page: Page, usuario: string) {
  if (!API_REAL) return;
  await abrirPortal(page);
  await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await abrirEnlace(page, await enlaceDelBuzon(page, usuario));
  await crearContrasena(page, CLAVE_PRUEBA);
  await expect(page.getByRole('status')).toContainText('Su contraseña fue cambiada');
  await esperarCierreDeSesiones(page);
}

/**
 * Al restablecer la contraseña se cierran las sesiones abiertas, y la cookie guarda la hora de inicio con precisión
 * de segundos: si se ingresa en el mismo segundo, la sesión nueva también cuenta como cerrada. Una persona nunca es
 * tan rápida; la prueba sí, así que espera un segundo antes de volver a ingresar.
 */
export async function esperarCierreDeSesiones(page: Page) {
  if (API_REAL) await page.waitForTimeout(1_100);
}

/**
 * Una persona que está en el directorio y todavía no tiene cuenta, para probar el flujo de acceso.
 * En modo simulado es nuevo01. Contra la API real se crea una distinta en cada prueba con el aviso simulado de AD
 * (POST /api/directorio-simulado/ingresos, como rsalas): así las pruebas se pueden repetir sin limpiar la base.
 */
export async function personaNueva(): Promise<string> {
  if (!API_REAL) return 'nuevo01';

  const usuario = `e2e${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
  const api = await request.newContext({ baseURL: process.env.PORTAL_URL });
  try {
    const sesion = await api.post('/api/auth/ingresar', { data: { usuario: 'rsalas', contrasena: CLAVE_PRUEBA } });
    expect(sesion.ok(), `rsalas no pudo ingresar (${sesion.status()})`).toBeTruthy();
    const alta = await api.post('/api/directorio-simulado/ingresos', {
      data: { usuario, nombre: `Prueba ${usuario}`, correo: `${usuario}@example.com`, departamento: 'Operaciones' },
    });
    expect(alta.status(), `El aviso simulado de AD respondió ${alta.status()}: ${await alta.text()}`).toBe(202);
  } finally {
    await api.dispose();
  }
  return usuario;
}
