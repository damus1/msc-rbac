import { expect, Page, test } from '@playwright/test';

/** true cuando las pruebas corren contra un portal desplegado (PORTAL_URL), conectado a la API real. */
export const API_REAL = !!process.env.PORTAL_URL;

/**
 * Salta la prueba contra la API real si todavía falta lo que necesita, y deja el motivo en el informe.
 * En modo simulado siempre corre.
 */
export function necesitaEnApiReal(falta: string) {
  test.skip(API_REAL, `Con la API real todavía falta: ${falta}`);
}

export const CLAVE_PRUEBA = 'Puerto.Seguro.2026';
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

/** Lee el enlace más reciente del buzón de prueba para un usuario (solo modo simulado). */
export async function enlaceDelBuzon(page: Page, usuario: string): Promise<string> {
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
