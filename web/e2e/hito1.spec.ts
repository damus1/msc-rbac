import { expect, test } from '@playwright/test';
import {
  abrirEnlace,
  abrirPortal,
  alerta,
  aprobarComoAdmin,
  CLAVE_NUEVA,
  CLAVE_PRUEBA,
  cerrarSesion,
  crearContrasena,
  enlaceDelBuzon,
  ingresar,
  necesitaEnApiReal,
  solicitarAcceso,
} from './ayudas';

// Casos de prueba del Hito 1 (informe EVA 2, sección 10). Cada prueba lleva el ID del caso.
// En modo simulado se usa nuevo01 como persona sin cuenta (en los datos simulados lrojas ya tiene cuenta).
// Contra la API real (PORTAL_URL) se saltan, con su motivo, los casos que necesitan algo que todavía no está en main.

test.beforeEach(async ({ page }) => {
  await abrirPortal(page);
});

test('CP-01 a CP-04 · pedir acceso, aprobar con otro admin, crear contraseña e ingresar', async ({ page }) => {
  necesitaEnApiReal('alta de nuevo01 desde el directorio (T-13) y correos con enlace (T-12)');
  // CP-01: la solicitud queda pendiente
  await solicitarAcceso(page, 'nuevo01');
  await expect(page.getByRole('status')).toContainText('Solicitud enviada');
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();

  // CP-02: rsalas la ve y la aprueba con un perfil inicial; llega el correo con el enlace
  await aprobarComoAdmin(page, 'nuevo01', 'Operador de muelle');
  await expect(page.getByRole('row', { name: /nuevo01/ })).toHaveCount(0);
  const enlace = await enlaceDelBuzon(page, 'nuevo01');
  expect(enlace).toMatch(/^#activar=/);

  // CP-03: el enlace abre "Crear su contraseña" y deja la cuenta activa
  await page.getByRole('link', { name: 'Abrir el enlace' }).first().click();
  await expect(page.getByRole('heading', { name: 'Crear su contraseña' })).toBeVisible();
  await crearContrasena(page, CLAVE_NUEVA);
  await expect(page.getByRole('status')).toContainText('Su cuenta está activa');

  // CP-04: el colaborador entra y ve solo sus permisos
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await ingresar(page, 'nuevo01', CLAVE_NUEVA);
  await expect(page.getByRole('heading', { name: 'Mis permisos' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Operaciones Demo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solicitudes de acceso' })).toHaveCount(0);
});

test('CP-04 · cada rol llega a su pantalla', async ({ page }) => {
  await ingresar(page, 'lrojas', CLAVE_PRUEBA);
  await expect(page.getByRole('heading', { name: 'Mis permisos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Solicitudes de acceso' })).toHaveCount(0);
  await cerrarSesion(page);

  await ingresar(page, 'rsalas', CLAVE_PRUEBA);
  await expect(page.getByRole('heading', { name: 'Solicitudes de acceso' })).toBeVisible();
});

test('CP-15 · "Mis permisos" es solo lectura', async ({ page }) => {
  necesitaEnApiReal('GET /api/mis-permisos');
  await ingresar(page, 'mgarcia', CLAVE_PRUEBA);
  await expect(page.getByRole('heading', { name: 'Mis permisos' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'FACTURADOR', exact: true })).toBeVisible();
  // La tabla de permisos no tiene botones para modificar (el cambio de contraseña va en su propia sección).
  await expect(page.getByRole('region', { name: 'Permisos' }).getByRole('button')).toHaveCount(0);
});

test('CP-19 · recuperar la contraseña con el enlace: la nueva funciona y la anterior no', async ({ page }) => {
  necesitaEnApiReal('correos con enlace (T-12)');
  await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
  await page.getByLabel('Usuario', { exact: true }).fill('lrojas');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByRole('status')).toContainText('Si el usuario corresponde');

  const enlace = await enlaceDelBuzon(page, 'lrojas');
  expect(enlace).toMatch(/^#restablecer=/);
  await abrirEnlace(page, enlace);
  await expect(page.getByRole('heading', { name: 'Crear una contraseña nueva' })).toBeVisible();
  await crearContrasena(page, CLAVE_NUEVA);
  await expect(page.getByRole('status')).toContainText('Su contraseña fue cambiada');

  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await ingresar(page, 'lrojas', 'Clave.Antigua.2026');
  await expect(alerta(page)).toContainText('ERR-13');
  await ingresar(page, 'lrojas', CLAVE_NUEVA);
  await expect(page.getByRole('heading', { name: 'Mis permisos' })).toBeVisible();
});

test('CP-26 · quien no está en el directorio no puede pedir acceso (ERR-01)', async ({ page }) => {
  await solicitarAcceso(page, 'noexiste');
  await expect(alerta(page)).toContainText('ERR-01');
});

test('CP-26b · no se puede pedir acceso dos veces (ERR-02)', async ({ page }) => {
  necesitaEnApiReal('alta de nuevo01 desde el directorio (T-13)');
  await solicitarAcceso(page, 'nuevo01');
  await expect(page.getByRole('status')).toContainText('Solicitud enviada');
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await solicitarAcceso(page, 'nuevo01');
  await expect(alerta(page)).toContainText('ERR-02');
});

test('CP-33 · contraseñas débiles se rechazan (ERR-16)', async ({ page }) => {
  necesitaEnApiReal('alta de nuevo01 desde el directorio (T-13) y correos con enlace (T-12)');
  await solicitarAcceso(page, 'nuevo01');
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await aprobarComoAdmin(page, 'nuevo01', 'Operador de muelle');
  await abrirEnlace(page, await enlaceDelBuzon(page, 'nuevo01'));

  // Contiene el usuario, es muy corta, y son solo números.
  for (const debil of ['nuevo01.Puerto', 'Corta.1', '123456789012']) {
    await crearContrasena(page, debil);
    await expect(alerta(page)).toContainText('ERR-16');
  }
});

test('CP-43 · tras 5 intentos fallidos la cuenta se bloquea (ERR-14) con el mismo mensaje', async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await ingresar(page, 'jperez', 'equivocada');
    await expect(alerta(page)).toHaveText('ERR-13: Usuario o contraseña incorrectos.');
  }
  await ingresar(page, 'jperez', CLAVE_PRUEBA);
  await expect(alerta(page)).toContainText('ERR-14');
});

test('CP-43b · recuperar la contraseña desbloquea la cuenta', async ({ page }) => {
  necesitaEnApiReal('correos con enlace (T-12)');
  for (let i = 0; i < 5; i++) await ingresar(page, 'jperez', 'equivocada');
  await ingresar(page, 'jperez', CLAVE_PRUEBA);
  await expect(alerta(page)).toContainText('ERR-14');

  await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
  await page.getByLabel('Usuario', { exact: true }).fill('jperez');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await abrirEnlace(page, await enlaceDelBuzon(page, 'jperez'));
  await crearContrasena(page, CLAVE_NUEVA);
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await ingresar(page, 'jperez', CLAVE_NUEVA);
  await expect(page.getByRole('heading', { name: 'Mis permisos' })).toBeVisible();
});

test('CP-44 · un enlace usado no sirve y al pedir uno nuevo el anterior queda invalidado (ERR-15)', async ({
  page,
}) => {
  necesitaEnApiReal('alta de nuevo01 desde el directorio (T-13) y correos con enlace (T-12)');
  await solicitarAcceso(page, 'nuevo01');
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await aprobarComoAdmin(page, 'nuevo01', 'Operador de muelle');
  const primero = await enlaceDelBuzon(page, 'nuevo01');
  await cerrarSesion(page);

  // Se pide otro enlace: el primero deja de servir.
  await page.getByRole('button', { name: 'Mi enlace venció: pedir otro' }).click();
  await page.getByLabel('Usuario', { exact: true }).fill('nuevo01');
  await page.getByRole('button', { name: 'Reenviar enlace' }).click();
  const segundo = await enlaceDelBuzon(page, 'nuevo01');
  expect(segundo).not.toBe(primero);

  await abrirEnlace(page, primero);
  await crearContrasena(page, CLAVE_NUEVA);
  await expect(alerta(page)).toContainText('ERR-15');
  await expect(page.getByRole('button', { name: 'Pedir un enlace nuevo' })).toBeVisible();

  // El segundo funciona una sola vez.
  await abrirEnlace(page, segundo);
  await crearContrasena(page, CLAVE_NUEVA);
  await expect(page.getByRole('status')).toContainText('Su cuenta está activa');
  // Usar el mismo código otra vez, escribiéndolo a mano.
  await page.getByRole('button', { name: '← Volver al ingreso' }).click();
  await page.getByRole('button', { name: 'Tengo un enlace para crear mi contraseña' }).click();
  await page.getByLabel('Código del enlace').fill(segundo.replace('#activar=', ''));
  await crearContrasena(page, 'Otra.Clave.Larga.2026');
  await expect(alerta(page)).toContainText('ERR-15');
});

test('CP-49 · recuperar responde igual exista o no la cuenta', async ({ page }) => {
  necesitaEnApiReal('correos con enlace (T-12)');
  const pedir = async (usuario: string) => {
    await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
    await page.getByLabel('Usuario', { exact: true }).fill(usuario);
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    const texto = await page.getByRole('status').textContent();
    const hayCorreo = await page.locator('.buzon').count();
    await page.getByRole('button', { name: '← Volver al ingreso' }).click();
    return { texto, hayCorreo };
  };
  const existe = await pedir('lrojas');
  const noExiste = await pedir('noexiste');
  expect(noExiste.texto).toBe(existe.texto);
  expect(existe.hayCorreo).toBe(1); // solo lrojas recibe un correo
  expect(noExiste.hayCorreo).toBe(0);
});
