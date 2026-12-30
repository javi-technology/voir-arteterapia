import { defineConfig } from 'vitest/config';

// Testes de integração contra o emulador do Auth (projeto demo, nunca produção). Rode pela raiz
// com `npm run test:integracao`, que sobe o emulador e define FIREBASE_AUTH_EMULATOR_HOST.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.int.spec.ts'],
    fileParallelism: false,
    testTimeout: 20000,
  },
});
