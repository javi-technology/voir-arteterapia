import type { RulesTestContext, RulesTestEnvironment } from '@firebase/rules-unit-testing';

/**
 * Quem tenta acessar direto pelo SDK do cliente. Nenhum deles tem acesso: tudo passa pela `api`
 * (Admin SDK), que aplica autenticação, papel e isolamento por empresa.
 */
export const CONTEXTOS: readonly {
  nome: string;
  criar: (env: RulesTestEnvironment) => RulesTestContext;
}[] = [
  { nome: 'respondente sem login', criar: (env) => env.unauthenticatedContext() },
  { nome: 'usuário sem papel', criar: (env) => env.authenticatedContext('u-sem-papel') },
  {
    nome: 'empresa dona dos dados',
    criar: (env) => env.authenticatedContext('u-emp-a', { papel: 'empresa', empresaId: 'emp-a' }),
  },
  {
    nome: 'outra empresa',
    criar: (env) => env.authenticatedContext('u-emp-b', { papel: 'empresa', empresaId: 'emp-b' }),
  },
  { nome: 'admin', criar: (env) => env.authenticatedContext('u-admin', { papel: 'admin' }) },
];
