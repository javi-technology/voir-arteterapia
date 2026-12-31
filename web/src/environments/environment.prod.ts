import type { AmbienteWeb } from './ambiente';

/**
 * Produção: a configuração do Firebase vem do Hosting (`/__/firebase/init.json`), sem chave no
 * repositório e sem emulador. O angular.json troca environment.ts por este arquivo no build.
 */
export const environment: AmbienteWeb = {
  producao: true,
  firebase: null,
  emuladorAuth: null,
};
