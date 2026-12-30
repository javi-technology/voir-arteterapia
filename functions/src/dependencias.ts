import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';
import type { VerificadorToken } from './auth/tipos';
import type { RepositorioEmpresas } from './dominio/repositorio';
import { RepositorioEmpresasFirestore } from './dominio/repositorio-firestore';

/**
 * Dependências da `api`. Cada issue acrescenta os próprios campos, com padrão real em produção
 * e falso nos testes. (A base deste arquivo é da issue #2; a #3 acrescenta repositorioEmpresas.)
 */
export interface DependenciasApp {
  verificador: VerificadorToken;
  db: Firestore;
  relogio: () => Date;
  /** Issue #3: empresas e projetos. */
  repositorioEmpresas: RepositorioEmpresas;
}

function appAdmin() {
  return getApps()[0] ?? initializeApp();
}

/** Completa as dependências com os padrões de produção, criados só no primeiro uso (lazy). */
export function resolverDependencias(parciais: Partial<DependenciasApp> = {}): DependenciasApp {
  const cache: Partial<DependenciasApp> = { ...parciais };
  const deps: DependenciasApp = {
    get relogio() {
      return (cache.relogio ??= () => new Date());
    },
    get db() {
      return (cache.db ??= getFirestore(appAdmin()));
    },
    get verificador() {
      return (cache.verificador ??= {
        async verificar(token) {
          const t = await getAuth(appAdmin()).verifyIdToken(token);
          const papel = t['papel'] as unknown;
          if (papel !== 'admin' && papel !== 'empresa') throw new Error('sem papel');
          const empresaId = t['empresaId'] as unknown;
          return typeof empresaId === 'string'
            ? { uid: t.uid, papel, empresaId }
            : { uid: t.uid, papel };
        },
      });
    },
    get repositorioEmpresas() {
      return (cache.repositorioEmpresas ??= new RepositorioEmpresasFirestore(
        deps.db,
        deps.relogio,
      ));
    },
  };
  return deps;
}
