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

/** Agrega o reemplaza las marcas de una imagen en docs/manual/marcadores.json. */
function guardarMarcas(archivo: string, lista: Marca[]) {
  const todas = existsSync(MARCADORES) ? JSON.parse(readFileSync(MARCADORES, 'utf8')) : {};
  todas[archivo] = lista;
  writeFileSync(MARCADORES, JSON.stringify(todas, null, 2) + '\n');
}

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
  guardarMarcas(archivo, lista);
}

/** Caja de un elemento en coordenadas de la página completa (no de la parte visible). */
async function cajaEnPagina(page: Page, elemento: Locator) {
  await elemento.scrollIntoViewIfNeeded();
  const b = (await elemento.boundingBox())!;
  const d = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  return { x: b.x + d.x, y: b.y + d.y, ancho: b.width, alto: b.height };
}

/**
 * Captura un recorte de la página completa: desde arriba de `desde` (o desde el borde superior) hasta abajo de
 * `hasta`, y desde el borde izquierdo de `izquierda` (o con el menú lateral). Sirve para las figuras que muestran
 * el menú y el contenido juntos.
 */
async function capturarRecorte(
  page: Page,
  archivo: string,
  zona: { desde?: Locator; hasta: Locator; izquierda?: Locator },
  marcas: [string, Locator][],
) {
  const margen = 16;
  const ancho = page.viewportSize()!.width;
  const x0 = zona.izquierda ? Math.max(0, Math.round((await cajaEnPagina(page, zona.izquierda)).x - margen)) : 0;
  const y0 = zona.desde ? Math.max(0, Math.round((await cajaEnPagina(page, zona.desde)).y - margen)) : 0;
  const fin = await cajaEnPagina(page, zona.hasta);
  const y1 = Math.round(fin.y + fin.alto + margen);
  const lista: Marca[] = [];
  for (const [etiqueta, elemento] of marcas) {
    const b = await cajaEnPagina(page, elemento);
    lista.push({
      etiqueta,
      x: Math.round(b.x - x0),
      y: Math.round(b.y - y0),
      ancho: Math.round(b.ancho),
      alto: Math.round(b.alto),
    });
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: join(CARPETA, archivo),
    fullPage: true,
    clip: { x: x0, y: y0, width: ancho - x0, height: y1 - y0 },
  });
  guardarMarcas(archivo, lista);
}

/** Marca un elemento solo si está en pantalla (por ejemplo, Quitar cuando la persona tiene perfiles). */
async function siExiste(etiqueta: string, elemento: Locator): Promise<[string, Locator][]> {
  return (await elemento.count()) > 0 ? [[etiqueta, elemento.first()]] : [];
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

// ---------------------------------------------------------------------------------------------------------------
// Hito 2: pantallas del Administrador TI y de Mis permisos, tomadas del portal desplegado (datos reales).
// Solo llenan formularios para la foto: NO presionan Asignar, Clonar, Guardar ni Enviar, así que no cambian nada.
// Para tomar solo estas (sin las que leen el buzón), desde web/:
//   npx playwright test --config playwright.capturas.config.ts -g "Hito 2"
// Antes, quitar los datos de la prueba de carga (tests/carga/borrar-datos-sinteticos.sql): si no, las listas
// muestran 1.000 colaboradores y 34 aplicaciones sintéticas.
// ---------------------------------------------------------------------------------------------------------------
test.describe('Hito 2', () => {
  test('Colaboradores: lista, ficha y baja', async ({ page }) => {
    await ingresar(page, 'rsalas', CLAVE_PRUEBA);
    await menu(page, 'Colaboradores').click();
    const buscar = page.getByRole('search');
    await buscar.getByRole('textbox').fill('garcia');
    await buscar.getByRole('button', { name: 'Buscar' }).click();
    const ver = page.getByRole('button', { name: 'Ver mgarcia' });
    await expect(ver).toBeVisible();
    await capturarRecorte(page, '05a-colaboradores-lista.png', { hasta: page.locator('section.tarjeta').first() }, [
      ['1', menu(page, 'Colaboradores')],
      ['2', buscar],
      ['3', ver],
    ]);

    await ver.click();
    const detalle = page.getByRole('region', { name: 'Detalle de mgarcia' });
    await expect(detalle.getByRole('heading', { name: 'Permisos efectivos' })).toBeVisible();
    const asignar = detalle.getByLabel('Asignar perfil');
    await asignar.selectOption({ index: 1 });
    await capturarRecorte(
      page,
      '05b-colaborador-detalle.png',
      { desde: detalle, hasta: detalle.locator('table').first(), izquierda: detalle },
      [
        ...(await siExiste('4', detalle.locator('ul.lista-perfiles'))),
        ...(await siExiste('A', detalle.getByRole('button', { name: 'Quitar' }))),
        ['5', asignar],
        ['6', detalle.getByRole('button', { name: 'Asignar', exact: true })],
        ['7', detalle.locator('table').first()],
      ],
    );
    await capturar(detalle.locator('.zona-baja'), '05c-baja.png', [
      ['2', detalle.getByRole('button', { name: 'Dar de baja a mgarcia' })],
    ]);
  });

  test('Comparar y clonar', async ({ page }) => {
    await ingresar(page, 'rsalas', CLAVE_PRUEBA);
    await menu(page, 'Comparar y clonar').click();
    await page.getByLabel('Referencia').selectOption('lrojas');
    await page.getByLabel('Destino').selectOption('mgarcia');
    await page.getByRole('button', { name: 'Comparar', exact: true }).click();
    const resultado = page.getByRole('region', { name: 'Resultado de la comparación' });
    await expect(resultado).toBeVisible();
    await resultado.getByLabel('Motivo (obligatorio)').fill('Asume el turno de Luis Rojas en el muelle');
    await resultado.getByLabel('Ticket (obligatorio)').fill('TI-2002');
    await capturarRecorte(page, '06-comparar.png', { hasta: resultado }, [
      ['1', menu(page, 'Comparar y clonar')],
      ['2', page.getByLabel('Referencia')],
      ['2', page.getByLabel('Destino')],
      ['3', page.getByRole('button', { name: 'Comparar', exact: true })],
      ...(await siExiste('4', resultado.locator('tr.diferencia'))),
      ['5', resultado.getByLabel('Motivo (obligatorio)')],
      ['5', resultado.getByLabel('Ticket (obligatorio)')],
      ['6', resultado.getByRole('button', { name: 'Clonar perfiles' })],
    ]);
  });

  test('Perfiles: versión nueva', async ({ page }) => {
    await ingresar(page, 'rsalas', CLAVE_PRUEBA);
    await menu(page, 'Perfiles').click();
    const editar = page.getByRole('button', { name: 'Editar Operador de muelle' });
    await editar.click();
    const detalle = page.getByRole('region', { name: 'Editar Operador de muelle' });
    await detalle.getByLabel('Solo a algunos').check();
    await detalle.getByLabel('Motivo del cambio (obligatorio)').fill('El cargo ahora también consulta Security.NET');
    await capturarRecorte(page, '07-perfiles.png', { hasta: detalle }, [
      ['1', menu(page, 'Perfiles')],
      ['2', editar],
      ['3', detalle.locator('.rejilla-permisos')],
      ['4', detalle.getByLabel('Solo a algunos')],
      ...(await siExiste('4', detalle.locator('fieldset.lista-casillas'))),
      ['5', detalle.getByLabel('Motivo del cambio (obligatorio)')],
      ['6', detalle.getByRole('button', { name: 'Guardar versión nueva' })],
    ]);
  });

  test('Excepciones: pedir y lista', async ({ page }) => {
    await ingresar(page, 'rsalas', CLAVE_PRUEBA);
    await menu(page, 'Excepciones').click();
    const pedir = page.locator('section.tarjeta', { has: page.getByRole('heading', { name: 'Pedir una excepción' }) });
    await pedir.getByRole('combobox', { name: 'Colaborador', exact: true }).selectOption('lrojas');
    await pedir
      .getByRole('combobox', { name: 'Permiso', exact: true })
      .selectOption({ label: 'Facturacion Demo / FACTURADOR' });
    await pedir.getByRole('combobox', { name: 'Plazo', exact: true }).selectOption('30');
    await pedir.getByRole('textbox', { name: 'Ticket', exact: true }).fill('TI-2001');
    await pedir.getByRole('textbox', { name: 'Motivo', exact: true }).fill('Reemplazo en facturación por vacaciones');
    await pedir
      .getByLabel(/Respaldo/)
      .setInputFiles([
        { name: 'aprobacion-jefatura.msg', mimeType: 'application/vnd.ms-outlook', buffer: Buffer.from('correo') },
      ]);
    await capturarRecorte(page, '08a-excepcion-pedir.png', { hasta: pedir }, [
      ['1', menu(page, 'Excepciones')],
      ['2', pedir.getByRole('combobox', { name: 'Colaborador', exact: true })],
      ['2', pedir.getByRole('combobox', { name: 'Tipo', exact: true })],
      ['2', pedir.getByRole('combobox', { name: 'Permiso', exact: true })],
      ['3', pedir.getByRole('combobox', { name: 'Plazo', exact: true })],
      ['3', pedir.getByRole('textbox', { name: 'Fecha de término', exact: true })],
      ['4', pedir.getByRole('textbox', { name: 'Ticket', exact: true })],
      ['4', pedir.getByRole('textbox', { name: 'Motivo', exact: true })],
      ['5', pedir.getByLabel(/Respaldo/)],
      ['6', pedir.getByRole('button', { name: 'Enviar para aprobación' })],
    ]);

    const lista = page.getByRole('region', { name: 'Lista de excepciones' });
    await capturar(lista, '08b-excepcion-lista.png', [
      ['1', lista.getByLabel('Mostrar')],
      ...(await siExiste('A', lista.locator('td.acciones'))),
    ]);
  });

  test('Mis permisos y cambiar contraseña', async ({ page }) => {
    await ingresar(page, 'lrojas', CLAVE_PRUEBA);
    await menu(page, 'Mis permisos').click();
    const permisos = page.getByRole('region', { name: 'Permisos' });
    await expect(permisos.locator('table')).toBeVisible();
    await capturarRecorte(page, '09a-mis-permisos.png', { hasta: permisos }, [
      ['1', menu(page, 'Mis permisos')],
      ['2', permisos],
    ]);

    const titulo = page.getByRole('heading', { name: 'Cambiar contraseña' });
    const cambiar = page.locator('section.tarjeta', { has: titulo });
    await cambiar.getByLabel('Contraseña actual').fill('Contraseña.Actual.1');
    await cambiar.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE_NUEVA);
    await cambiar.getByLabel('Repetir contraseña nueva').fill(CLAVE_NUEVA);
    await capturar(cambiar, '09b-cambiar-contrasena.png', [
      ['1', cambiar.getByLabel('Contraseña actual')],
      ['2', cambiar.getByLabel('Contraseña nueva', { exact: true })],
      ['2', cambiar.getByLabel('Repetir contraseña nueva')],
      ['3', cambiar.getByRole('button', { name: 'Cambiar contraseña' })],
    ]);
  });
});
