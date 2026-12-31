import { InjectionToken, isDevMode } from '@angular/core';

/** Configuração web do Firebase usada pelo sistema (Auth). */
export interface ConfigFirebase {
  apiKey: string;
  authDomain: string;
  projectId: string;
  /** URL do emulador do Auth (só em desenvolvimento e testes). */
  emuladorAuth?: string;
}

/** Chave do localStorage para apontar outro emulador do Auth em desenvolvimento. */
export const CHAVE_EMULADOR_AUTH = 'voir:emuladorAuth';

/** localStorage pode estar bloqueado (SecurityError): nesse caso, segue sem a sobrescrita. */
function lerStorage(chave: string): string | null {
  try {
    return globalThis.localStorage.getItem(chave);
  } catch {
    return null;
  }
}

/**
 * PENDENTE: configuração web do projeto real (`voirarteterapia`) ainda não foi entregue; até lá o
 * sistema usa o projeto demo e o emulador do Auth (`npm run emulators`, porta 9199). Para outro
 * emulador em desenvolvimento: `localStorage.setItem('voir:emuladorAuth', 'http://127.0.0.1:<porta>')`.
 * Ao entrar a config real, `emuladorAuth` deve ficar só em `isDevMode()` (nunca no build de produção).
 */
export function configFirebasePadrao(): ConfigFirebase {
  const sobrescrita = isDevMode() ? lerStorage(CHAVE_EMULADOR_AUTH) : null;
  return {
    apiKey: 'demo-api-key-pendente',
    authDomain: 'demo-voirarteterapia.firebaseapp.com',
    projectId: 'demo-voirarteterapia',
    emuladorAuth: sobrescrita ?? 'http://127.0.0.1:9199',
  };
}

export const CONFIG_FIREBASE = new InjectionToken<ConfigFirebase>('CONFIG_FIREBASE', {
  providedIn: 'root',
  factory: configFirebasePadrao,
});
