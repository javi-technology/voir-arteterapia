import { defineConfig, devices } from '@playwright/test';

/** Porta própria do servidor de teste, para não colidir com um `ng serve` aberto. */
const PORTA = Number(process.env['PORTA_E2E'] ?? 4612);

/**
 * Testes no navegador (Chromium headless) que medem a marca renderizada de verdade:
 * proporção da logo, da espiral e das figuras e ausência de corte, em várias larguras.
 */
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: { baseURL: `http://localhost:${String(PORTA)}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `ng serve --port ${String(PORTA)}`,
    url: `http://localhost:${String(PORTA)}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
