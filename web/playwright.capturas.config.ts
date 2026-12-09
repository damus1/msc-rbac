import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Capturas para el manual de usuario (docs/manual). No son pruebas: recorren pantallas y guardan imágenes
// junto con la posición de los elementos que el manual marca con números. Se ejecutan con
// .\scripts\capturas-manual.cmd (portal simulado) o con PORTAL_URL para tomarlas del portal desplegado.
export default defineConfig({
  ...base,
  testDir: './capturas',
  testMatch: '*.capturas.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { ...base.use, viewport: { width: 1280, height: 800 }, screenshot: 'off', trace: 'off' },
});
