/**
 * STUB da issue #2 (dona deste arquivo): mesmo caminho e mesmos nomes do contrato da cadeia.
 * No merge com a branch issue-2 vale a versão da #2.
 */
export type Papel = 'admin' | 'empresa';

export interface UsuarioAutenticado {
  uid: string;
  papel: Papel;
  empresaId?: string;
}

export interface VerificadorToken {
  verificar(token: string): Promise<UsuarioAutenticado>;
}

declare module 'express-serve-static-core' {
  interface Request {
    usuario?: UsuarioAutenticado;
  }
}
