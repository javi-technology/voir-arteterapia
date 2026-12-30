// STUB da issue #3: este arquivo pertence à issue #2 e será substituído pelo dela no merge.
// Mantém só o contrato combinado (functions/src/auth/tipos.ts).

export type Papel = 'admin' | 'empresa';

/** Usuário autenticado, derivado do ID token e das custom claims. */
export interface UsuarioAutenticado {
  uid: string;
  papel: Papel;
  empresaId?: string;
}

/** Verifica um ID token e devolve o usuário; rejeita quando o token é inválido. */
export interface VerificadorToken {
  verificar(token: string): Promise<UsuarioAutenticado>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
    }
  }
}
