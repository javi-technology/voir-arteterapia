import { InjectionToken, isDevMode } from '@angular/core';
import { environment } from '../../environments/environment';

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
 * Configuração de desenvolvimento e testes: projeto demo e emulador do Auth
 * (`npm run emulators`, porta 9199). Para outro emulador:
 * `localStorage.setItem('voir:emuladorAuth', 'http://127.0.0.1:<porta>')`.
 */
export function configFirebasePadrao(): ConfigFirebase {
  const { firebase, emuladorAuth } = environment;
  if (!firebase) throw new Error('Configuração de desenvolvimento ausente neste build.');
  const sobrescrita = isDevMode() ? lerStorage(CHAVE_EMULADOR_AUTH) : null;
  return { ...firebase, emuladorAuth: sobrescrita ?? emuladorAuth ?? undefined };
}

/** URL reservada do Firebase Hosting com a configuração web do projeto que serve o site. */
export const URL_CONFIG_HOSTING = '/__/firebase/init.json';

/** Obtém a configuração do Firebase só quando o sistema é aberto. */
export type ObterConfigFirebase = () => Promise<ConfigFirebase>;

const textoPreenchido = (valor: unknown): valor is string =>
  typeof valor === 'string' && valor.trim() !== '';

/**
 * Produção (issue #7): lê a configuração do próprio Hosting, sem chave no repositório e sem
 * emulador. Qualquer falha rejeita (falha fechada: o sistema fica sem sessão).
 */
export async function configDoHosting(
  buscar: typeof fetch = (...args) => fetch(...args),
): Promise<ConfigFirebase> {
  const resposta = await buscar(URL_CONFIG_HOSTING);
  if (!resposta.ok) {
    throw new Error(`Configuração do Firebase indisponível (HTTP ${String(resposta.status)}).`);
  }
  const dados = (await resposta.json()) as Record<string, unknown>;
  const { apiKey, authDomain, projectId } = dados;
  if (!textoPreenchido(apiKey) || !textoPreenchido(authDomain) || !textoPreenchido(projectId)) {
    throw new Error('Configuração do Firebase incompleta.');
  }
  return { apiKey, authDomain, projectId };
}

/** Desenvolvimento usa o demo com emulador; o build de produção, a configuração do Hosting. */
export function obterConfigFirebasePadrao(desenvolvimento = isDevMode()): ObterConfigFirebase {
  return desenvolvimento ? () => Promise.resolve(configFirebasePadrao()) : () => configDoHosting();
}

export const CONFIG_FIREBASE = new InjectionToken<ObterConfigFirebase>('CONFIG_FIREBASE', {
  providedIn: 'root',
  factory: () => obterConfigFirebasePadrao(),
});
