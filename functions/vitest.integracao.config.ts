import { defineConfig } from 'vitest/config';

// Testes de integração contra os emuladores (projeto demo, nunca produção). Rode pela raiz com
// `npm run test:integracao`, que sobe os emuladores e define as variáveis *_EMULATOR_HOST.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.int.spec.ts'],
    fileParallelism: false,
    testTimeout: 20000,
  },
});
