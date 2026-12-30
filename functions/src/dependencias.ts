import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { ServicoContas } from './auth/contas';
import { criarServicoContasFirebase } from './auth/contas-firebase';
import type { VerificadorToken } from './auth/tipos';
import { criarVerificadorFirebase } from './auth/verificador-firebase';

/**
 * Dependências da `api`. Em produção usam o Firebase (Admin SDK); nos testes, passe falsos em
 * `createApp({ ... })`. Cada issue acrescenta aqui os próprios campos (repositórios).
 */
export interface DependenciasApp {
  verificador: VerificadorToken;
  /** Firestore do Admin SDK, obtido só no primeiro acesso (lazy). */
  db: Firestore;
  relogio: () => Date;
  contas: ServicoContas;
}

function appFirebase(): App {
  return getApps().length ? getApp() : initializeApp();
}

/**
 * Completa as dependências faltantes com os padrões reais, sem inicializar o firebase-admin
 * até que alguém use o banco ou o Auth.
 */
export function resolverDependencias(parciais: Partial<DependenciasApp> = {}): DependenciasApp {
  let db: Firestore | undefined = parciais.db;
  return {
    verificador:
      parciais.verificador ?? criarVerificadorFirebase(() => getAuth(appFirebase())),
    relogio: parciais.relogio ?? (() => new Date()),
    contas:
      parciais.contas ??
      criarServicoContasFirebase(() => getAuth(appFirebase()), {
        urlContinuacao: process.env['URL_DEFINICAO_SENHA'],
      }),
    get db(): Firestore {
      db ??= getFirestore(appFirebase());
      return db;
    },
  };
}
