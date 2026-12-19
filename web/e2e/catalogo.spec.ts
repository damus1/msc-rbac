import { expect, Page, test } from '@playwright/test';
import { abrirPortal, alerta, CLAVE_PRUEBA, ingresar, necesitaEnApiReal } from './ayudas';

// Pruebas de los perfiles nuevos (HU07) y del catálogo de departamentos (HU06). Corren contra la API simulada.

const menu = (page: Page, texto: string) => page.getByRole('navigation').getByRole('button', { name: texto });
const exito = (page: Page) => page.getByRole('status');

test.beforeEach(async ({ page }) => {
  necesitaEnApiReal('las pruebas crean y desactivan perfiles y departamentos: se ejecutan con la API simulada');
  await abrirPortal(page);
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
});

test('HU07 · crear un perfil: exige permisos y motivo, queda en v1 y se puede asignar', async ({ page }) => {
  await menu(page, 'Perfiles').click();
  await page.getByRole('button', { name: 'Nuevo perfil' }).click();
  const nuevo = page.getByRole('region', { name: 'Nuevo perfil' });
  await nuevo.getByLabel('Nombre del perfil (obligatorio)').fill('Jefe de turno');
  await nuevo.getByLabel('Departamento (obligatorio)').selectOption({ label: 'Operaciones' });
  await nuevo.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(alerta(page)).toContainText('ERR-03');

  await nuevo.getByRole('group', { name: 'Operaciones Demo' }).getByLabel('OPERADOR').check();
  await nuevo.getByRole('group', { name: 'Facturacion Demo' }).getByLabel('FACTURADOR').check();
  await nuevo.getByLabel('Motivo (obligatorio)').fill('Cargo nuevo aprobado por Operaciones');
  await nuevo.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(exito(page)).toContainText('Se creó el perfil Jefe de turno');
  await expect(page.getByRole('row', { name: /Jefe de turno/ })).toContainText('v1');

  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver lrojas' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de lrojas' });
  await detalle.getByLabel('Asignar perfil').selectOption({ label: 'Jefe de turno (v1) · Operaciones' });
  await detalle.getByRole('button', { name: 'Asignar' }).click();
  await expect(detalle).toContainText('Jefe de turno v1');
});

test('HU07 · el nombre es único dentro del departamento (ERR-06)', async ({ page }) => {
  await menu(page, 'Perfiles').click();
  await page.getByRole('button', { name: 'Nuevo perfil' }).click();
  const nuevo = page.getByRole('region', { name: 'Nuevo perfil' });
  await nuevo.getByLabel('Nombre del perfil (obligatorio)').fill('Facturador');
  await nuevo.getByLabel('Departamento (obligatorio)').selectOption({ label: 'Finanzas' });
  await nuevo.getByRole('group', { name: 'Facturacion Demo' }).getByLabel('FACTURADOR').check();
  await nuevo.getByLabel('Motivo (obligatorio)').fill('Prueba de nombre repetido');
  await nuevo.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(alerta(page)).toContainText('ERR-06');
});

test('CP-27 · un perfil asignado no se desactiva; sin asignados se desactiva y deja de ofrecerse', async ({ page }) => {
  await menu(page, 'Perfiles').click();
  await page.getByRole('button', { name: 'Editar Operador de muelle' }).click();
  const operador = page.getByRole('region', { name: 'Editar Operador de muelle' });
  await expect(operador).toContainText('No se puede desactivar');
  await expect(operador.getByRole('button', { name: 'Desactivar perfil' })).toHaveCount(0);

  // jperez es el único con "Consulta Security.NET": se le quita primero (lo que pide la pantalla)
  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver jperez' }).click();
  const jperez = page.getByRole('region', { name: 'Detalle de jperez' });
  await jperez
    .getByRole('listitem')
    .filter({ hasText: 'Consulta Security.NET' })
    .getByRole('button', { name: 'Quitar' })
    .click();
  await expect(exito(page)).toContainText('Se quitó Consulta Security.NET');

  await menu(page, 'Perfiles').click();
  await page.getByRole('button', { name: 'Editar Consulta Security.NET' }).click();
  const consulta = page.getByRole('region', { name: 'Editar Consulta Security.NET' });
  await consulta.getByRole('button', { name: 'Desactivar perfil' }).click();
  await expect(alerta(page)).toContainText('ERR-03');
  await consulta.getByLabel('Motivo de la desactivación (obligatorio)').fill('El cargo dejó de existir');
  await consulta.getByRole('button', { name: 'Desactivar perfil' }).click();
  await expect(exito(page)).toContainText('quedó desactivado');
  await expect(page.getByRole('row', { name: /Consulta Security.NET/ })).toContainText('Desactivado');

  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver lrojas' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de lrojas' });
  await expect(detalle.getByLabel('Asignar perfil').getByRole('option', { name: /Consulta Security.NET/ })).toHaveCount(
    0,
  );

  await menu(page, 'Bitácora').click();
  await expect(page.getByRole('region', { name: 'Eventos de la bitácora' }).getByRole('row').nth(1)).toContainText(
    'Perfil desactivado',
  );
});

test('HU06 · crear, renombrar y desactivar un departamento; con perfiles vigentes no se desactiva', async ({
  page,
}) => {
  await menu(page, 'Departamentos').click();
  await page.getByLabel('Nombre del departamento nuevo').fill('Logística');
  await page.getByRole('button', { name: 'Crear departamento' }).click();
  await expect(exito(page)).toContainText('Se creó el departamento Logística');

  await page.getByLabel('Nombre del departamento nuevo').fill('logística');
  await page.getByRole('button', { name: 'Crear departamento' }).click();
  await expect(alerta(page)).toContainText('ERR-06');

  await page.getByRole('button', { name: 'Cambiar el nombre de Logística' }).click();
  await page.getByLabel('Nombre nuevo de Logística').fill('Logística y Bodegas');
  await page.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(exito(page)).toContainText('Logística y Bodegas');

  await page.getByRole('button', { name: 'Desactivar Logística y Bodegas' }).click();
  await page.getByLabel('Motivo para desactivar Logística y Bodegas').fill('Se fusionó con Operaciones');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('row', { name: /Logística y Bodegas/ })).toContainText('Desactivado');

  const operaciones = page.getByRole('row', { name: /Operaciones/ });
  await expect(operaciones).toContainText('no se puede desactivar');
  await expect(page.getByRole('button', { name: 'Desactivar Operaciones' })).toHaveCount(0);
});

test('HU08 · al clonar, el operador elige qué perfiles se copian', async ({ page }) => {
  await menu(page, 'Comparar y clonar').click();
  await page.getByLabel('Referencia').selectOption('jperez');
  await page.getByLabel('Destino').selectOption('lrojas');
  await page.getByRole('button', { name: 'Comparar', exact: true }).click();
  const resultado = page.getByRole('region', { name: 'Resultado de la comparación' });
  const elegir = resultado.getByRole('group', { name: /Perfiles que se copian/ });
  await expect(elegir.getByLabel(/Consulta Security.NET/)).toBeChecked();
  await expect(elegir).toContainText('el destino ya lo tiene');

  await elegir.getByLabel(/Consulta Security.NET/).uncheck();
  await elegir.getByLabel(/Operador de muelle/).uncheck();
  await expect(resultado.getByRole('button', { name: 'Clonar perfiles' })).toBeDisabled();

  await elegir.getByLabel(/Operador de muelle/).check();
  await resultado.getByLabel('Motivo (obligatorio)').fill('Mismo turno que jperez');
  await resultado.getByLabel('Ticket (obligatorio)').fill('TI-2001');
  await resultado.getByRole('button', { name: 'Clonar perfiles' }).click();
  await expect(exito(page)).toContainText('Se copiaron los perfiles');

  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver lrojas' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de lrojas' });
  await expect(detalle.getByRole('heading', { name: 'Permisos efectivos' })).toBeVisible();
  await expect(detalle.getByRole('listitem').filter({ hasText: 'Operador de muelle' })).toHaveCount(1);
  await expect(detalle.getByRole('listitem').filter({ hasText: 'Consulta Security.NET' })).toHaveCount(0);
});
