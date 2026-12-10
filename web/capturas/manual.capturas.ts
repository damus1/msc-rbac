import { expect, Locator, Page, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  abrirEnlace,
  abrirPortal,
  CLAVE_NUEVA,
  CLAVE_PRUEBA,
  cerrarSesion,
  enlaceDelBuzon,
  ingresar,
} from '../e2e/ayudas';

// Capturas que faltaban en el manual de usuario. Cada imagen va a docs/manual/ y la posición de lo que se marca
// con un número queda en docs/manual/marcadores.json (el manual dibuja los números a partir de ese archivo).

const CARPETA = fileURLToPath(new URL('../../docs/manual/', import.meta.url));
const MARCADORES = join(CARPETA, 'marcadores.json');
mkdirSync(CARPETA, { recursive: true });

type Marca = { etiqueta: string; x: number; y: number; ancho: number; alto: number };
const menu = (page: Page, texto: string) => page.getByRole('navigation').getByRole('button', { name: texto });

/** Guarda la captura de una zona de la pantalla y la posición de cada elemento marcado, relativa a la imagen. */
async function capturar(zona: Locator, archivo: string, marcas: [string, Locator][]) {
  await zona.scrollIntoViewIfNeeded();
  const origen = (await zona.boundingBox())!;
  const lista: Marca[] = [];
  for (const [etiqueta, elemento] of marcas) {
    const b = (await elemento.boundingBox())!;
    lista.push({
      etiqueta,
      x: Math.round(b.x - origen.x),
      y: Math.round(b.y - origen.y),
      ancho: Math.round(b.width),
      alto: Math.round(b.height),
    });
  }
  await zona.screenshot({ path: join(CARPETA, archivo) });
  const todas = existsSync(MARCADORES) ? JSON.parse(readFileSync(MARCADORES, 'utf8')) : {};
  todas[archivo] = lista;
  writeFileSync(MARCADORES, JSON.stringify(todas, null, 2) + '\n');
}

test.beforeEach(async ({ page }) => {
  await abrirPortal(page);
});

test('Olvidé mi contraseña y crear una contraseña nueva', async ({ page }) => {
  await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
  const formulario = page.locator('form.formulario');
  await formulario.getByLabel('Usuario').fill('lrojas');
  await capturar(formulario, '10-olvide-contrasena.png', [
    ['2', formulario.getByLabel('Usuario')],
    ['2', formulario.getByRole('button', { name: 'Enviar enlace' })],
  ]);
  await formulario.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByText('Si el usuario corresponde a una cuenta del portal')).toBeVisible();

  // El enlace llega por correo; en el portal simulado se lee del buzón de prueba (no se captura).
  await abrirEnlace(page, await enlaceDelBuzon(page, 'lrojas'));
  await expect(page.getByRole('heading', { name: 'Crear una contraseña nueva' })).toBeVisible();
  await page.getByLabel('Nueva contraseña').fill(CLAVE_NUEVA);
  await page.getByLabel('Repetir contraseña').fill(CLAVE_NUEVA);
  const nueva = page.locator('form.formulario');
  await capturar(nueva, '11-contrasena-nueva.png', [
    ['4', page.getByLabel('Nueva contraseña')],
    ['4', page.getByLabel('Repetir contraseña')],
    ['4', page.getByRole('button', { name: 'Crear contraseña' })],
  ]);
});

test('Confirmación de la baja', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver mgarcia' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de mgarcia' });
  await detalle.getByRole('button', { name: 'Dar de baja a mgarcia' }).click();
  const motivo = detalle.getByLabel('Motivo de la baja (obligatorio)');
  await motivo.fill('Término de contrato; el aviso de RR. HH. no llegó a tiempo');
  await capturar(detalle.locator('.zona-baja'), '12-confirmar-baja.png', [
    ['3', motivo],
    ['4', detalle.getByRole('button', { name: 'Confirmar baja' })],
  ]);
});

test('Aprobar o rechazar una excepción (segundo administrador)', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Excepciones').click();
  await page.getByLabel('Colaborador').selectOption('lrojas');
  await page
    .getByRole('combobox', { name: 'Permiso', exact: true })
    .selectOption({ label: 'Facturacion Demo / FACTURADOR' });
  await page.getByLabel('Plazo').selectOption('30');
  await page.getByLabel('Ticket').fill('TI-2001');
  await page.getByLabel('Motivo').fill('Reemplazo en facturación por vacaciones');
  await page
    .getByLabel(/Respaldo/)
    .setInputFiles([
      { name: 'aprobacion-jefatura.msg', mimeType: 'application/vnd.ms-outlook', buffer: Buffer.from('correo') },
    ]);
  await page.getByRole('button', { name: 'Enviar para aprobación' }).click();
  await expect(page.getByRole('status')).toContainText('Otro administrador debe aprobarla');

  await cerrarSesion(page);
  await ingresar(page, 'ctorres', CLAVE_PRUEBA);
  await menu(page, 'Excepciones').click();
  const fila = page.getByRole('row', { name: /Luis Rojas/ });
  await expect(fila.getByRole('button', { name: 'Aprobar' })).toBeVisible();
  await capturar(fila.locator('xpath=ancestor::table[1]'), '13-aprobar-excepcion.png', [
    ['3', fila.getByRole('button', { name: 'Aprobar' })],
    ['3', fila.getByRole('button', { name: 'Rechazar…' })],
  ]);
});
