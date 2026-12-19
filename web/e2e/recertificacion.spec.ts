import { expect, Page, test } from '@playwright/test';
import { abrirPortal, alerta, CLAVE_PRUEBA, ingresar, necesitaEnApiReal } from './ayudas';

// Pruebas de la recertificación de accesos (HU11, RF-10). Corren contra la API simulada.

const menu = (page: Page, texto: string) => page.getByRole('navigation').getByRole('button', { name: texto });
const exito = (page: Page) => page.getByRole('status');

test.beforeEach(async ({ page }) => {
  necesitaEnApiReal('la prueba revoca accesos de Finanzas: se ejecuta con la API simulada');
  await abrirPortal(page);
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
});

test('HU11 · campaña de Finanzas: confirmar, revocar con motivo, cerrar y quedar de solo lectura', async ({ page }) => {
  await menu(page, 'Recertificación').click();
  await page.getByLabel('Departamento a revisar').selectOption({ label: 'Finanzas' });
  await page.getByRole('button', { name: 'Abrir campaña' }).click();
  await expect(exito(page)).toContainText('Se abrió la campaña de Finanzas con 2 accesos');
  const campana = page.getByRole('region', { name: 'Campaña de Finanzas' });
  await expect(campana.getByRole('button', { name: 'Cerrar campaña' })).toBeDisabled();

  // Una segunda campaña abierta del mismo departamento no se permite
  await page.getByLabel('Departamento a revisar').selectOption({ label: 'Finanzas' });
  await page.getByRole('button', { name: 'Abrir campaña' }).click();
  await expect(alerta(page)).toContainText('ERR-06');

  await campana.getByRole('button', { name: 'Confirmar Perfil Facturador v1 de mgarcia' }).click();
  await expect(campana).toContainText('Confirmado');

  await campana.getByRole('button', { name: 'Revocar Perfil Operador de muelle v1 de mgarcia' }).click();
  await campana.getByRole('button', { name: 'Confirmar revocación' }).click();
  await expect(campana.getByRole('alert')).toContainText('ERR-03');
  await campana
    .getByLabel('Motivo para revocar Perfil Operador de muelle v1 de mgarcia')
    .fill('Ya no trabaja en el muelle');
  await campana.getByRole('button', { name: 'Confirmar revocación' }).click();
  await expect(exito(page)).toContainText('Rige desde ahora');

  await campana.getByRole('button', { name: 'Cerrar campaña' }).click();
  await expect(exito(page)).toContainText('quedó cerrada');
  await expect(campana).toContainText('solo lectura');
  await expect(campana.getByRole('button', { name: /^Confirmar|^Revocar/ })).toHaveCount(0);

  // La revocación rige al instante: mgarcia ya no tiene el perfil
  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: 'Ver mgarcia' }).click();
  const detalle = page.getByRole('region', { name: 'Detalle de mgarcia' });
  await expect(detalle.getByRole('heading', { name: 'Permisos efectivos' })).toBeVisible();
  await expect(detalle.getByRole('listitem').filter({ hasText: 'Operador de muelle' })).toHaveCount(0);
  await expect(detalle.getByRole('listitem').filter({ hasText: 'Facturador' })).toHaveCount(1);

  // Y cada decisión quedó en la bitácora
  await menu(page, 'Bitácora').click();
  const eventos = page.getByRole('region', { name: 'Eventos de la bitácora' });
  await expect(eventos.getByRole('row').nth(1)).toContainText('Recertificación cerrada');
  await expect(eventos).toContainText('Acceso revocado');
  await expect(eventos).toContainText('Ya no trabaja en el muelle');
});
