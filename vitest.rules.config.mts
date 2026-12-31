import { defineConfig } from 'vitest/config';

// Testes das regras de segurança no emulador. Rode com `npm run test:rules`, que sobe os
// emuladores do Firestore e do Storage no projeto demo (sem acesso à produção).
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/rules/**/*.spec.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
