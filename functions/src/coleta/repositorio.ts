import type { EstadoColeta, ProjetoColeta } from './situacao';

/** Documento `coletas/{token}`: aponta o link público para o projeto. */
export interface ReferenciaColeta {
  empresaId: string;
  projetoId: string;
}

export interface EmpresaColeta {
  nomeFantasia: string;
  ativa: boolean;
}

/**
 * Documento `empresas/{e}/projetos/{p}/respostas/{auto}` (contrato com a #5). Exatamente estes
 * campos: nada de IP, user-agent, nome, e-mail, horário exato ou outro identificador.
 */
export interface RespostaAnonima {
  respostas: Record<string, number>;
  /** Dia (YYYY-MM-DD) em America/Sao_Paulo. */
  dia: string;
  versaoQuestionario: string;
}

/** Para onde vai uma resposta: o projeto do link e o token usado pelo respondente. */
export interface AlvoResposta extends ReferenciaColeta {
  token: string;
}

export type ErroAbrir = 'projeto_nao_encontrado' | 'empresa_inativa' | 'projeto_encerrado';

export type ResultadoAbrir =
  { ok: true; coleta: EstadoColeta; projeto: ProjetoColeta } | { ok: false; erro: ErroAbrir };

export type ResultadoEncerrar =
  | { ok: true; coleta: EstadoColeta; projeto: ProjetoColeta; empresaAtiva: boolean }
  | { ok: false; erro: 'projeto_nao_encontrado' | 'sem_link' };

/**
 * Acesso a dados da coleta. A `api` usa o Firestore (Admin SDK); os testes, a memória.
 * IDs fora do formato de segmento único (`idDocumentoValido`, da #3) contam como inexistentes.
 */
export interface RepositorioColeta {
  obterProjeto(empresaId: string, projetoId: string): Promise<ProjetoColeta | null>;
  obterEmpresa(empresaId: string): Promise<EmpresaColeta | null>;
  resolverToken(token: string): Promise<ReferenciaColeta | null>;
  /**
   * Abre a coleta, conferindo empresa ativa e projeto não encerrado na mesma transação.
   * Reaproveita o token existente; só usa `tokenNovo` na primeira vez.
   */
  abrirColeta(
    empresaId: string,
    projetoId: string,
    tokenNovo: string,
    agora: Date,
  ): Promise<ResultadoAbrir>;
  /**
   * Fecha a coleta mantendo o token. Lê projeto e empresa na mesma transação e os devolve, para
   * a resposta refletir o estado em que o fechamento aconteceu.
   */
  encerrarColeta(empresaId: string, projetoId: string): Promise<ResultadoEncerrar>;
  /**
   * Grava a resposta só se, na mesma transação, a coleta ainda aceita respostas (link aberto
   * com este token, empresa ativa, projeto em coleta). Devolve se gravou.
   */
  registrarResposta(alvo: AlvoResposta, resposta: RespostaAnonima, agora: Date): Promise<boolean>;
}
