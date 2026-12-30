import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { VerificadorToken } from './auth/tipos';
import type { RepositorioColeta } from './coleta/repositorio';
import { criarRepositorioColetaFirestore } from './coleta/repositorio-firestore';
import { gerarToken } from './coleta/token';

/**
 * Dependências da `api`. Em produção usam o Firebase (Admin SDK); nos testes, passe falsos em
 * `createApp({ ... })`. Cada issue acrescenta aqui os próprios campos (repositórios).
 */
export interface DependenciasApp {
  verificador: VerificadorToken;
  /** Firestore do Admin SDK, obtido só no primeiro acesso (lazy). */
  db: Firestore;
  relogio: () => Date;
  repositorioColeta: RepositorioColeta;
  gerarToken: () => string;
}

function appFirebase(): App {
  return getApps().length ? getApp() : initializeApp();
}

/**
 * STUB da #2 (substituído no merge pelo verificador do Firebase Auth): recusa todo token.
 */
const verificadorPendente: VerificadorToken = {
  verificar: () => Promise.reject(new Error('Verificador de token ainda não integrado (#2).')),
};

/**
 * Completa as dependências faltantes com os padrões reais, sem inicializar o firebase-admin
 * até que alguém use o banco.
 */
export function resolverDependencias(parciais: Partial<DependenciasApp> = {}): DependenciasApp {
  let db: Firestore | undefined = parciais.db;
  const deps: DependenciasApp = {
    verificador: parciais.verificador ?? verificadorPendente,
    relogio: parciais.relogio ?? (() => new Date()),
    gerarToken: parciais.gerarToken ?? gerarToken,
    repositorioColeta: parciais.repositorioColeta ?? criarRepositorioColetaFirestore(() => deps.db),
    get db(): Firestore {
      db ??= getFirestore(appFirebase());
      return db;
    },
  };
  return deps;
}
