// STUB da issue #3 com o contrato da #2: substituído pelo arquivo da #2 no merge.
/** Papéis com login no sistema. Funcionários respondem o questionário sem login. */
export type Papel = 'admin' | 'empresa';

/** Usuário já verificado pela `api`, disponível em `req.usuario`. */
export interface UsuarioAutenticado {
  uid: string;
  papel: Papel;
  /** Presente (e obrigatório) só para o papel `empresa`. */
  empresaId?: string;
}

/** Verifica um ID token do Firebase Auth e devolve o usuário com o papel das custom claims. */
export interface VerificadorToken {
  verificar(token: string): Promise<UsuarioAutenticado>;
}

declare module 'express-serve-static-core' {
  interface Request {
    usuario?: UsuarioAutenticado;
  }
}
