/** Usuário como o provedor de identidade o entrega (claims ainda não interpretadas). */
export interface UsuarioProvedor {
  uid: string;
  email: string | null;
  claims: Record<string, unknown>;
}

/** Erro do provedor com o código original (ex.: `auth/invalid-credential`). */
export class ErroProvedorAuth extends Error {
  constructor(readonly codigo: string) {
    super(codigo);
    this.name = 'ErroProvedorAuth';
  }
}
