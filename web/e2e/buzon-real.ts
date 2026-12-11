import { expect, Page } from '@playwright/test';

/**
 * Buzón de correo de los servidores (Mailpit, en https://<portal>/correo/), para las pruebas contra la API real.
 *
 * Mailpit pide usuario y clave (MP_UI_AUTH en /etc/msc-rbac/secretos.env del Linux). Se entregan en la variable
 * de entorno BUZON_AUTH con la forma "usuario:clave"; scripts\probar-web.cmd la pide al empezar. Nunca va en el repositorio.
 */

// Correos que ya estaban en el buzón o que ya se leyeron: nunca se vuelven a usar. No se compara por hora,
// porque el reloj del Linux y el del computador que corre las pruebas pueden no coincidir.
const vistos = new Set<string>();

interface Resumen {
  ID: string;
}

function base() {
  return `${process.env.PORTAL_URL!.replace(/\/$/, '')}/correo/api/v1`;
}

function encabezados(): Record<string, string> {
  const auth = process.env.BUZON_AUTH;
  if (!auth)
    throw new Error('Falta BUZON_AUTH ("usuario:clave" del buzón Mailpit) para leer los correos de los servidores.');
  return { Authorization: `Basic ${Buffer.from(auth).toString('base64')}` };
}

/** Correos de esta corrida que mencionan al usuario y que todavía no se han leído, del más nuevo al más antiguo. */
async function nuevos(page: Page, usuario: string): Promise<Resumen[]> {
  const r = await page.request.get(`${base()}/search?query=${encodeURIComponent(usuario)}&limit=20`, {
    headers: encabezados(),
  });
  expect(r.ok(), `Mailpit respondió ${r.status()}`).toBeTruthy();
  const { messages } = (await r.json()) as { messages: Resumen[] };
  return messages.filter((m) => !vistos.has(m.ID));
}

/**
 * Marca como vistos todos los correos que ya hay en el buzón (de corridas anteriores o de otras personas), para que
 * cada prueba use solo los correos que llegan después. Se llama antes de cada prueba contra la API real.
 */
export async function marcarBuzonComoVisto(page: Page) {
  const r = await page.request.get(`${base()}/messages?limit=1000`, { headers: encabezados() });
  expect(r.ok(), `Mailpit respondió ${r.status()}`).toBeTruthy();
  const { messages } = (await r.json()) as { messages: Resumen[] };
  for (const m of messages) vistos.add(m.ID);
}

/** Espera el correo nuevo del usuario y devuelve su enlace como fragmento: "#activar=<token>" o "#restablecer=<token>". */
export async function enlaceDeMailpit(page: Page, usuario: string): Promise<string> {
  let id = '';
  await expect
    .poll(async () => (id = (await nuevos(page, usuario))[0]?.ID ?? ''), {
      message: `No llegó un correo nuevo para ${usuario} a Mailpit`,
      timeout: 20_000,
    })
    .not.toBe('');
  vistos.add(id);

  const r = await page.request.get(`${base()}/message/${id}`, { headers: encabezados() });
  const { Text } = (await r.json()) as { Text: string };
  const m = Text.match(/#(activar|restablecer)=([^\s]+)/);
  expect(m, 'El correo no trae un enlace de activación o recuperación').not.toBeNull();
  return `#${m![1]}=${m![2]}`;
}

/** true si en unos segundos no llega ningún correo nuevo que mencione al usuario (CP-49: un usuario que no existe). */
export async function sinCorreoNuevo(page: Page, usuario: string, espera = 5_000): Promise<boolean> {
  await page.waitForTimeout(espera);
  return (await nuevos(page, usuario)).length === 0;
}
