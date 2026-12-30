import { diaEmSaoPaulo, situacaoProjeto } from '../dominio/situacao-projeto';

/** Fuso em que as datas de coleta (YYYY-MM-DD) são interpretadas. */
export const FUSO_COLETA = 'America/Sao_Paulo';

/** Estado da coleta de um projeto em `empresas/{e}/projetos/{p}.coleta`. */
export interface EstadoColeta {
  token: string;
  aberta: boolean;
}

/**
 * Campos do projeto (contrato da #3) que a coleta usa. Datas em YYYY-MM-DD, interpretadas em
 * America/Sao_Paulo: o início vale a partir de 00:00 e o fim é inclusivo até 23:59:59.
 */
export interface ProjetoColeta {
  nome: string;
  inicioColeta: string;
  fimColeta: string;
  status: 'ativo' | 'encerrado';
  coleta?: EstadoColeta;
}

export type SituacaoColeta =
  'aberta' | 'sem_link' | 'fechada' | 'nao_iniciada' | 'encerrada' | 'empresa_inativa';

/** Dia civil (YYYY-MM-DD) em America/Sao_Paulo: a mesma função da situação do projeto (#3). */
export { diaEmSaoPaulo };

/**
 * Situação da coleta no instante dado. Só `aberta` aceita respostas.
 * PENDENTE: empresa inativa não recebe respostas (regra a confirmar com o Vinicius).
 */
export function situacaoColeta(
  projeto: ProjetoColeta,
  empresaAtiva: boolean,
  agora: Date,
): SituacaoColeta {
  if (!projeto.coleta) return 'sem_link';
  if (!empresaAtiva) return 'empresa_inativa';
  // Datas e status manual decididos pela situação derivada do projeto (#3): só "em-coleta" com
  // o link aberto aceita respostas.
  const { situacao } = situacaoProjeto(projeto, agora);
  if (situacao === 'encerrado') return 'encerrada';
  if (!projeto.coleta.aberta) return 'fechada';
  if (situacao === 'agendado') return 'nao_iniciada';
  return 'aberta';
}
