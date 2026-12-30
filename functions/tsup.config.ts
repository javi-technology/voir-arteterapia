import { defineConfig } from 'tsup';

// Bundle ESM em lib/, que é o que o deploy das Functions envia. O script do primeiro admin
// sai em lib/scripts/ e fica fora do deploy (ignore em firebase.json).
export default defineConfig({
  entry: { index: 'src/index.ts', 'scripts/definir-admin': 'src/scripts/definir-admin.ts' },
  outDir: 'lib',
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
});
