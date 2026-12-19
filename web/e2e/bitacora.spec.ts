import { expect, Page, test } from '@playwright/test';
import { abrirPortal, alerta, CLAVE_PRUEBA, ingresar, necesitaEnApiReal } from './ayudas';

// Pruebas de la bitácora de auditoría en el portal (HU04, RF-06). Corren contra la API simulada del portal.

const menu = (page: Page, texto: string) => page.getByRole('navigation').getByRole('button', { name: texto });
const eventos = (page: Page) => page.getByRole('region', { name: 'Eventos de la bitácora' });

test.beforeEach(async ({ page }) => {
  necesitaEnApiReal('datos conocidos en la bitácora del servidor (la prueba da de baja a jperez)');
  await abrirPortal(page);
});

test('HU04 · una baja queda en la bitácora con quién la hizo y su motivo, y se puede filtrar', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver jperez' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de jperez' });
  await detalle.getByRole('button', { name: 'Dar de baja a jperez' }).click();
  await detalle.getByLabel('Motivo de la baja (obligatorio)').fill('Desvinculación informada por RR. HH.');
  await detalle.getByRole('button', { name: 'Confirmar baja' }).click();
  await expect(detalle).toContainText('DESACTIVADO');

  await menu(page, 'Bitácora').click();
  const primera = eventos(page).getByRole('row').nth(1);
  await expect(primera).toContainText('Baja manual');
  await expect(primera).toContainText('jperez');
  await expect(primera).toContainText('rsalas');
  await expect(primera).toContainText('Desvinculación informada por RR. HH.');

  await primera.getByRole('button', { name: 'Ver detalle' }).click();
  await expect(eventos(page)).toContainText('BAJA_MANUAL');

  await page.getByLabel('Tipo de evento').selectOption({ label: 'Excepción aprobada' });
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(eventos(page)).toContainText('No hay eventos que cumplan estos filtros.');

  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await page.getByLabel('Colaborador (usuario)').fill('jperez');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(eventos(page).getByRole('row').nth(1)).toContainText('Baja manual');
  await expect(eventos(page)).not.toContainText('rsalas)');
});

test('HU04 · la fecha "hasta" no puede ser anterior a "desde" (ERR-03)', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Bitácora').click();
  await page.getByLabel('Desde').fill('2026-12-31');
  await page.getByLabel('Hasta').fill('2026-12-01');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(alerta(page)).toContainText('ERR-03');
});

test('ERR-09 · un colaborador no ve la bitácora', async ({ page }) => {
  await ingresar(page, 'lrojas', CLAVE_PRUEBA);
  await expect(menu(page, 'Bitácora')).toHaveCount(0);
});
