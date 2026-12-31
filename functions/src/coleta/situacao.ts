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
 * Empresa inativa fica só leitura (decidido pelo Vinicius, #3): com o projeto agendado ou em
 * coleta a situação da #3 é "pausado", e a coleta vira `empresa_inativa` (não recebe respostas;
 * no público, o mesmo 410 neutro). Projeto encerrado vence: `encerrada`.
 */
export function situacaoColeta(
  projeto: ProjetoColeta,
  empresaAtiva: boolean,
  agora: Date,
): SituacaoColeta {
  if (!projeto.coleta) return 'sem_link';
  // Datas, status manual e empresa encerrada decididos pela situação derivada do projeto (#3):
  // só "em-coleta" com o link aberto aceita respostas. O encerramento vence o "pausado".
  const { situacao } = situacaoProjeto(projeto, agora, { empresaAtiva });
  switch (situacao) {
    case 'encerrado':
      return 'encerrada';
    case 'pausado':
      return 'empresa_inativa';
    case 'agendado':
      return projeto.coleta.aberta ? 'nao_iniciada' : 'fechada';
    case 'em-coleta':
      return projeto.coleta.aberta ? 'aberta' : 'fechada';
  }
}

/** Por que a coleta não pode ser aberta agora, ou null se pode (o mesmo nas duas fontes). */
export function motivoParaNaoAbrir(
  projeto: ProjetoColeta | null,
  empresa: { ativa: boolean } | null,
  agora: Date,
): 'projeto_nao_encontrado' | 'empresa_inativa' | 'projeto_encerrado' | null {
  if (!projeto || !empresa) return 'projeto_nao_encontrado';
  switch (situacaoProjeto(projeto, agora, { empresaAtiva: empresa.ativa }).situacao) {
    case 'encerrado':
      return 'projeto_encerrado';
    case 'pausado':
      // Empresa inativa fica só leitura (decidido pelo Vinicius, #3): não gera nem reabre link.
      return 'empresa_inativa';
    case 'agendado':
    case 'em-coleta':
      return null;
  }
}

/** Se a coleta aceita uma resposta enviada por este token, agora. */
export function aceitaResposta(
  projeto: ProjetoColeta | null,
  empresa: { ativa: boolean } | null,
  token: string,
  agora: Date,
): boolean {
  if (!projeto || !empresa || projeto.coleta?.token !== token) return false;
  return situacaoColeta(projeto, empresa.ativa, agora) === 'aberta';
}
