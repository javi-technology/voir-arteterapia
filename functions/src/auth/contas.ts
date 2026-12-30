/** Conta de login de uma empresa cliente (Firebase Auth com claims `papel: 'empresa'`). */
export interface ContaEmpresa {
  uid: string;
  email: string;
  empresaId: string;
  /** `false` quando o admin desativou o acesso. */
  ativa: boolean;
}

export interface NovaContaEmpresa {
  email: string;
  empresaId: string;
}

/**
 * Conta criada e link para a pessoa definir a própria senha.
 * PENDENTE (DoR #2): nesta entrega o link não é enviado por e-mail; o admin copia e repassa.
 */
export interface ContaCriada {
  conta: ContaEmpresa;
  linkDefinicaoSenha: string;
}

export type CodigoErroContas = 'email_em_uso' | 'conta_nao_encontrada';

export class ErroContas extends Error {
  constructor(readonly codigo: CodigoErroContas) {
    super(codigo);
    this.name = 'ErroContas';
  }
}

/**
 * Gestão de contas de empresa pelo admin. Não existe operação para criar admin: o primeiro
 * admin é definido pelo script `definir-admin` (veja o README), nunca por endpoint.
 */
export interface ServicoContas {
  criarContaEmpresa(nova: NovaContaEmpresa): Promise<ContaCriada>;
  listarContasEmpresa(filtro?: { empresaId?: string }): Promise<ContaEmpresa[]>;
  /** Ativa ou desativa; ao desativar, revoga as sessões abertas. Só para contas de empresa. */
  definirAtiva(uid: string, ativa: boolean): Promise<ContaEmpresa>;
  /** Novo link de definição de senha. Só para contas de empresa. */
  gerarLinkDefinicaoSenha(uid: string): Promise<string>;
}
