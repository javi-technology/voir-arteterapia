import type { AmbienteWeb } from './ambiente';

/** Desenvolvimento e testes: projeto demo e emulador do Auth (`npm run emulators`, porta 9199). */
export const environment: AmbienteWeb = {
  producao: false,
  firebase: {
    apiKey: 'demo-api-key-pendente',
    authDomain: 'demo-voirarteterapia.firebaseapp.com',
    projectId: 'demo-voirarteterapia',
  },
  emuladorAuth: 'http://127.0.0.1:9199',
};
