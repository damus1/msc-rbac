import { defineConfig } from '@playwright/test';

// Pruebas de punta a punta del portal (plan de pruebas, sección 10.1: Playwright con Microsoft Edge a 1366 × 768).
// Por defecto levantan el portal en modo simulado. Con PORTAL_URL se prueban contra un portal ya levantado
// (por ejemplo, conectado a la API real). Ahí corren de a una: comparten cuentas de prueba reales (bloqueos,
// contraseñas y correos) y en paralelo se pisarían.
const urlExterna = process.env.PORTAL_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: !urlExterna,
  workers: urlExterna ? 1 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { outputFolder: 'informe-pruebas', open: 'never' }]],
  use: {
    baseURL: urlExterna ?? 'http://localhost:5173',
    viewport: { width: 1366, height: 768 },
    channel: process.env.CI ? undefined : 'msedge',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: urlExterna
    ? undefined
    : {
        command: 'npm run dev -- --port 5173 --strictPort',
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
        env: { VITE_API_SIMULADA: 'true' },
      },
});
