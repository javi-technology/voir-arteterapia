import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    // Os de integração precisam dos emuladores: rodam com `npm run test:integracao`.
    exclude: ['src/**/*.int.spec.ts'],
  },
});
