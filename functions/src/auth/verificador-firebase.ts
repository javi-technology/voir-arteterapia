import type { UsuarioAutenticado, VerificadorToken } from './tipos';

/** Parte do `Auth` do firebase-admin usada aqui (facilita testar sem o SDK). */
export interface AuthVerificavel {
  verifyIdToken(token: string, checkRevoked?: boolean): Promise<Record<string, unknown>>;
}

/**
 * Converte as custom claims de um token já verificado no usuário da `api`.
 * Claims válidas: `{ papel: 'admin' }` ou `{ papel: 'empresa', empresaId: string }`.
 * Qualquer outra combinação é recusada (o token não dá acesso a nada).
 */
export function usuarioDasClaims(claims: Record<string, unknown>): UsuarioAutenticado {
  const { uid, papel, empresaId } = claims;
  if (typeof uid !== 'string' || !uid) throw new Error('token sem uid');
  if (papel === 'admin') return { uid, papel };
  if (papel === 'empresa' && typeof empresaId === 'string' && empresaId) {
    return { uid, papel, empresaId };
  }
  throw new Error('token sem papel válido');
}

/**
 * Verificador real: confere assinatura e validade do ID token e, com `checkRevoked`, recusa
 * tokens revogados (logout em todos os dispositivos) e contas desativadas pelo admin.
 */
export function criarVerificadorFirebase(obterAuth: () => AuthVerificavel): VerificadorToken {
  let auth: AuthVerificavel | undefined;
  return {
    async verificar(token) {
      auth ??= obterAuth();
      const claims = await auth.verifyIdToken(token, true);
      return usuarioDasClaims(claims);
    },
  };
}
