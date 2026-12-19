import { expect, Page, test } from '@playwright/test';
import { abrirPortal, alerta, CLAVE_NUEVA, CLAVE_PRUEBA, cerrarSesion, ingresar, necesitaEnApiReal } from './ayudas';

// Pruebas del Hito 2 (T-20): perfiles versionados, asignación, conflictos entre servidores, excepciones,
// comparar y clonar, baja y cambio de contraseña. Corren contra la API simulada del portal.

const menu = (page: Page, texto: string) => page.getByRole('navigation').getByRole('button', { name: texto });
const exito = (page: Page) => page.getByRole('status');

async function verColaborador(page: Page, usuario: string) {
  await menu(page, 'Colaboradores').click();
  await page.getByRole('button', { name: `Ver ${usuario}` }).click();
  const detalle = page.getByRole('region', { name: `Detalle de ${usuario}` });
  await expect(detalle.getByRole('heading', { name: 'Permisos efectivos' })).toBeVisible();
  return detalle;
}

test.beforeEach(async ({ page }) => {
  necesitaEnApiReal(
    'estas pruebas cambian datos conocidos (perfiles, bajas, excepciones): se ejecutan con la API simulada',
  );
  await abrirPortal(page);
});

test('HU03 · un cambio de perfil se aplica solo a algunos y los demás siguen en su versión', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Perfiles').click();
  await page.getByRole('button', { name: 'Editar Operador de muelle' }).click();
  const editor = page.getByRole('region', { name: 'Editar Operador de muelle' });
  await editor.getByRole('group', { name: 'Facturacion Demo' }).getByLabel('FACTURADOR').check();
  await editor.getByLabel('Solo a algunos').check();
  await editor.getByLabel(/Luis Rojas/).check();
  await editor.getByLabel('Motivo del cambio (obligatorio)').fill('El jefe de turno también factura');
  await editor.getByRole('button', { name: 'Guardar versión nueva' }).click();
  await expect(exito(page)).toContainText('versión 2');

  const lrojas = await verColaborador(page, 'lrojas');
  await expect(lrojas).toContainText('Operador de muelle v2');
  await expect(lrojas.getByRole('cell', { name: 'FACTURADOR', exact: true })).toBeVisible();

  const jperez = await verColaborador(page, 'jperez');
  await expect(jperez).toContainText('Operador de muelle v1');
  await expect(jperez.getByRole('cell', { name: 'FACTURADOR', exact: true })).toHaveCount(0);
});

test('T-17 · si otro administrador cambió al colaborador, no se guarda nada (409, ERR-05) y se ofrece recargar', async ({
  page,
}) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  const detalle = await verColaborador(page, 'lrojas');
  await page.evaluate(() =>
    (
      window as unknown as { __mscSimulado: { cambioExternoColaborador: (u: string) => void } }
    ).__mscSimulado.cambioExternoColaborador('lrojas'),
  );
  await detalle.getByLabel('Asignar perfil').selectOption({ label: 'Facturador (v1) · Finanzas' });
  await detalle.getByRole('button', { name: 'Asignar' }).click();
  await expect(alerta(page)).toContainText('ERR-05');
  await expect(detalle).not.toContainText('Facturador v1');

  await page.getByRole('button', { name: 'Recargar datos' }).click();
  await expect(alerta(page)).toHaveCount(0);
  await expect(detalle.getByRole('heading', { name: 'Permisos efectivos' })).toBeVisible();
  await detalle.getByLabel('Asignar perfil').selectOption({ label: 'Facturador (v1) · Finanzas' });
  await detalle.getByRole('button', { name: 'Asignar' }).click();
  await expect(exito(page)).toContainText('Perfil asignado');
  await expect(detalle).toContainText('Facturador v1');
});

test('HU09 · excepción con adjunto: la aprueba otro administrador y rige hasta su fecha', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Excepciones').click();
  await page.getByLabel('Colaborador').selectOption('lrojas');
  await page
    .getByRole('combobox', { name: 'Permiso', exact: true })
    .selectOption({ label: 'Facturacion Demo / FACTURADOR' });
  await page.getByLabel('Plazo').selectOption('30');
  await page.getByLabel('Ticket').fill('TI-2001');
  await page.getByLabel('Motivo').fill('Reemplazo en facturación por vacaciones');
  await page.getByLabel(/Respaldo/).setInputFiles([
    { name: 'aprobacion-jefatura.msg', mimeType: 'application/vnd.ms-outlook', buffer: Buffer.from('correo') },
    { name: 'formulario.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  await page.getByRole('button', { name: 'Enviar para aprobación' }).click();
  await expect(exito(page)).toContainText('Otro administrador debe aprobarla');

  const fila = page.getByRole('row', { name: /Luis Rojas/ });
  await expect(fila).toContainText('aprobacion-jefatura.msg');
  await expect(fila).toContainText('Pedida por usted');
  await expect(fila.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);

  await cerrarSesion(page);
  await ingresar(page, 'ctorres', CLAVE_PRUEBA);
  await menu(page, 'Excepciones').click();
  await page
    .getByRole('row', { name: /Luis Rojas/ })
    .getByRole('button', { name: 'Aprobar' })
    .click();
  await expect(exito(page)).toContainText('Excepción aprobada');

  const lrojas = await verColaborador(page, 'lrojas');
  const permiso = lrojas.getByRole('row', { name: /FACTURADOR/ });
  await expect(permiso).toContainText('EXCEPCION');
  await expect(permiso).toContainText('TI-2001');
});

test('ERR-10 y ERR-11 · adjunto no permitido y fecha de término fuera de 180 días', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Excepciones').click();
  await page
    .getByLabel(/Respaldo/)
    .setInputFiles({ name: 'programa.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
  await expect(alerta(page)).toContainText('ERR-10');

  await page.getByLabel('Colaborador').selectOption('lrojas');
  await page.getByRole('combobox', { name: 'Permiso', exact: true }).selectOption({ label: 'Security.NET / CONSULTA' });
  await page.getByLabel('Plazo').selectOption('PERSONALIZADO');
  const lejana = new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Fecha de término').fill(lejana);
  await page.getByLabel('Ticket').fill('TI-2002');
  await page.getByLabel('Motivo').fill('Prueba de vigencia');
  await page.getByRole('button', { name: 'Enviar para aprobación' }).click();
  await expect(alerta(page)).toContainText('ERR-11');
});

test('HU07 · comparar y clonar perfiles: exige motivo y ticket, y no copia excepciones', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await menu(page, 'Comparar y clonar').click();
  await page.getByLabel('Referencia').selectOption('mgarcia');
  await page.getByLabel('Destino').selectOption('mgarcia');
  await expect(page.getByRole('button', { name: 'Comparar', exact: true })).toBeDisabled();
  await expect(page.getByText('ERR-07')).toBeVisible();

  await page.getByLabel('Destino').selectOption('lrojas');
  await page.getByRole('button', { name: 'Comparar', exact: true }).click();
  const resultado = page.getByRole('region', { name: 'Resultado de la comparación' });
  await expect(resultado.getByRole('row', { name: /FACTURADOR/ })).toHaveClass(/diferencia/);

  await resultado.getByRole('button', { name: 'Clonar perfiles' }).click();
  await expect(alerta(page)).toContainText('ERR-03');

  await resultado.getByLabel('Motivo (obligatorio)').fill('Asume funciones de facturación');
  await resultado.getByLabel('Ticket (obligatorio)').fill('TI-3001');
  await resultado.getByRole('button', { name: 'Clonar perfiles' }).click();
  await expect(exito(page)).toContainText('Las excepciones no se copian');
  await expect(resultado.getByRole('row', { name: /FACTURADOR/ })).not.toHaveClass(/diferencia/);
});

test('HU08 · dar de baja quita los permisos al instante y la persona ya no puede ingresar', async ({ page }) => {
  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  const detalle = await verColaborador(page, 'jperez');
  await detalle.getByRole('button', { name: 'Dar de baja a jperez' }).click();
  await detalle.getByRole('button', { name: 'Confirmar baja' }).click();
  await expect(alerta(page)).toContainText('ERR-03');
  await detalle.getByLabel('Motivo de la baja (obligatorio)').fill('Desvinculación informada por RR. HH.');
  await detalle.getByRole('button', { name: 'Confirmar baja' }).click();
  await expect(detalle).toContainText('DESACTIVADO');
  await expect(detalle).toContainText('no tiene permisos efectivos');

  await cerrarSesion(page);
  await ingresar(page, 'jperez', CLAVE_PRUEBA);
  await expect(alerta(page)).toContainText('ERR-13');
});

test('ERR-09 · un colaborador solo ve "Mis permisos"', async ({ page }) => {
  await ingresar(page, 'lrojas', CLAVE_PRUEBA);
  await expect(page.getByRole('navigation').getByRole('button')).toHaveText(['Mis permisos']);
});

test('HU18 · cambiar la contraseña con sesión iniciada', async ({ page }) => {
  await ingresar(page, 'lrojas', CLAVE_PRUEBA);
  await page.getByLabel('Contraseña actual').fill(CLAVE_PRUEBA);
  await page.getByLabel('Contraseña nueva', { exact: true }).fill('corta');
  await page.getByLabel('Repetir contraseña nueva').fill('corta');
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(alerta(page)).toContainText('ERR-16');

  await page.getByLabel('Contraseña nueva', { exact: true }).fill(CLAVE_NUEVA);
  await page.getByLabel('Repetir contraseña nueva').fill(CLAVE_NUEVA);
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await expect(exito(page)).toContainText('Su contraseña fue cambiada');
});
