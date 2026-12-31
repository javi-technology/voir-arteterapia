import type { RespostasIndividuais } from './tipos';

/** Dados do projeto que aparecem no cabeçalho do relatório. */
export interface ProjetoDoRelatorio {
  readonly empresa: { readonly id: string; readonly nomeFantasia: string };
  /** Empresa ativa? Só alimenta a situação (inativa deixa o projeto "pausado"); não sai no JSON. */
  readonly empresaAtiva: boolean;
  readonly projeto: {
    readonly id: string;
    readonly nome: string;
    readonly inicioColeta: string;
    readonly fimColeta: string;
    readonly status: 'ativo' | 'encerrado';
  };
}

/**
 * De onde o relatório lê os dados. Toda leitura é por empresa: o projeto só é achado dentro da
 * empresa informada, o que impede uma empresa de alcançar projeto de outra.
 */
export interface FonteRelatorio {
  buscarProjeto(empresaId: string, projetoId: string): Promise<ProjetoDoRelatorio | null>;
  /** Só as respostas da versão do questionário informada (versões não se misturam). */
  listarRespostas(
    empresaId: string,
    projetoId: string,
    versaoQuestionario: string,
  ): Promise<RespostasIndividuais[]>;
}
