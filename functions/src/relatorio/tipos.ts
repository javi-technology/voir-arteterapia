import type { SituacaoProjeto } from '../dominio/situacao-projeto';

/** Tipos do relatório COPSOQ por projeto (issue #5). Só dados: o cálculo fica em calculo.ts. */

/** Classificação de uma dimensão. */
export type Faixa = 'favoravel' | 'intermediario' | 'risco';

/**
 * Como ler a pontuação da dimensão: em `maior-melhor` (ex.: apoio, sentido do trabalho) pontuação
 * alta é favorável; em `maior-pior` (ex.: exigências, ritmo) pontuação alta é risco.
 */
export type Sentido = 'maior-melhor' | 'maior-pior';

/** Valores aceitos da escala, inteiros em ordem crescente (o primeiro vale 0 e o último 100). */
export interface EscalaCalculo {
  readonly valores: readonly number[];
}

export interface ItemCalculo {
  readonly id: string;
  readonly escala: EscalaCalculo;
  /** Item com redação invertida: a resposta é espelhada antes de entrar na média. */
  readonly invertido?: boolean;
}

export interface DimensaoCalculo {
  readonly id: string;
  readonly nome: string;
  readonly sentido: Sentido;
  readonly itens: readonly ItemCalculo[];
}

/** O que o cálculo precisa saber do questionário. */
export interface ModeloCalculo {
  readonly dimensoes: readonly DimensaoCalculo[];
}

/** Respostas de uma pessoa, por id do item. Não carrega nenhum identificador da pessoa. */
export type RespostasIndividuais = Readonly<Record<string, unknown>>;

export interface CortesFaixas {
  /** Até este valor (inclusive) a dimensão é a ponta baixa da escala. */
  readonly corteInferior: number;
  /** A partir deste valor (inclusive) a dimensão é a ponta alta da escala. */
  readonly corteSuperior: number;
}

export interface ConfiguracaoRelatorio {
  /** Abaixo disso o relatório fica bloqueado (e cada dimensão, escondida) para preservar o anonimato. */
  readonly limiarMinimoRespondentes: number;
  readonly faixas: CortesFaixas;
  /**
   * Rótulos das faixas, num ponto só (tela e PDF usam estes). A faixa `risco` aparece como
   * "Atenção"; a palavra "risco" fica só na explicação de "Como ler este relatório".
   */
  readonly rotulosFaixas: Readonly<Record<Faixa, string>>;
}

export interface ResultadoDimensao {
  readonly id: string;
  readonly nome: string;
  readonly sentido: Sentido;
  /** 0–100 com uma casa decimal; `null` quando a dimensão teve menos respondentes que o limiar. */
  readonly pontuacao: number | null;
  readonly faixa: Faixa | null;
  readonly respondentes: number;
}

/**
 * Por que o relatório está bloqueado:
 * - `limiar`: menos respondentes que o limiar de anonimato;
 * - `coleta_em_andamento`: decidido pelo Vinicius, a empresa só vê o relatório com o projeto
 *   encerrado (à mão ou com o prazo vencido). Recalcular a cada nova resposta durante a coleta
 *   permitiria tirar as notas de uma pessoa pela diferença entre dois relatórios;
 * - `coleta_pausada`: mesma regra, com o projeto "pausado" (empresa encerrada, #3).
 */
export type MotivoBloqueio = 'limiar' | 'coleta_em_andamento' | 'coleta_pausada';

export interface RelatorioBloqueado {
  readonly status: 'bloqueado';
  readonly motivo: MotivoBloqueio;
  readonly totalRespondentes: number;
  readonly limiarMinimo: number;
}

export interface RelatorioLiberado {
  readonly status: 'liberado';
  readonly totalRespondentes: number;
  readonly dimensoes: readonly ResultadoDimensao[];
  /** Quantas dimensões caíram em cada faixa (só as que têm pontuação). */
  readonly resumo: Readonly<Record<Faixa, number>>;
}

export type ResultadoRelatorio = RelatorioBloqueado | RelatorioLiberado;

/** Relatório de um projeto como sai da `api` (JSON da tela e base do PDF). */
export interface RelatorioDoProjeto {
  readonly empresa: { readonly id: string; readonly nomeFantasia: string };
  readonly projeto: {
    readonly id: string;
    readonly nome: string;
    readonly inicioColeta: string;
    readonly fimColeta: string;
    readonly status: 'ativo' | 'encerrado';
    /** Situação derivada pela regra da #3 (`situacaoProjeto`), no relógio da api. */
    readonly situacao: SituacaoProjeto;
  };
  readonly questionario: { readonly id: string; readonly versao: string };
  readonly configuracao: ConfiguracaoRelatorio;
  /** ISO 8601. */
  readonly geradoEm: string;
  readonly resultado: ResultadoRelatorio;
}
