import { defineConfig } from 'vitest/config';

// Issue #7: testes da configuração de implantação (firebase.json, workflows, ambiente). Só leem
// arquivos do repositório; nada acessa o projeto real.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/implantacao/**/*.spec.ts'],
  },
});
