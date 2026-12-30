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

/** Acesso a dados da coleta. A `api` usa o Firestore (Admin SDK); os testes, a memória. */
export interface RepositorioColeta {
  obterProjeto(empresaId: string, projetoId: string): Promise<ProjetoColeta | null>;
  obterEmpresa(empresaId: string): Promise<EmpresaColeta | null>;
  resolverToken(token: string): Promise<ReferenciaColeta | null>;
  /** Abre a coleta. Reaproveita o token existente; só usa `tokenNovo` na primeira vez. */
  abrirColeta(empresaId: string, projetoId: string, tokenNovo: string): Promise<EstadoColeta>;
  /** Fecha a coleta mantendo o token. Devolve null se o projeto ainda não tem link. */
  encerrarColeta(empresaId: string, projetoId: string): Promise<EstadoColeta | null>;
  registrarResposta(empresaId: string, projetoId: string, resposta: RespostaAnonima): Promise<void>;
}
