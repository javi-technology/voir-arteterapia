import { defineConfig } from 'tsup';

// Bundle ESM em lib/, que é o que o deploy das Functions envia.
export default defineConfig({
  entry: ['src/index.ts'],
  outDir: 'lib',
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
});
