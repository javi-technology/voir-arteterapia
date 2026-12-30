import type { UsuarioAutenticado, VerificadorToken } from './tipos';

/**
 * Só para testes: tokens fixos de admin e de duas empresas (A e B), para cobrir 401, 403 e
 * isolamento entre empresas sem o Firebase. Uso: `createApp({ verificador: criarVerificadorFalso() })`.
 */
export const TOKENS_TESTE = {
  admin: 'token-teste-admin',
  empresaA: 'token-teste-empresa-a',
  empresaB: 'token-teste-empresa-b',
} as const;

export const USUARIOS_TESTE: Record<keyof typeof TOKENS_TESTE, UsuarioAutenticado> = {
  admin: { uid: 'uid-admin', papel: 'admin' },
  empresaA: { uid: 'uid-empresa-a', papel: 'empresa', empresaId: 'emp-a' },
  empresaB: { uid: 'uid-empresa-b', papel: 'empresa', empresaId: 'emp-b' },
};

export function criarVerificadorFalso(): VerificadorToken {
  const porToken = new Map<string, UsuarioAutenticado>(
    (Object.keys(TOKENS_TESTE) as (keyof typeof TOKENS_TESTE)[]).map((chave) => [
      TOKENS_TESTE[chave],
      USUARIOS_TESTE[chave],
    ]),
  );
  return {
    verificar(token) {
      const usuario = porToken.get(token);
      return usuario
        ? Promise.resolve({ ...usuario })
        : Promise.reject(new Error('token inválido'));
    },
  };
}
