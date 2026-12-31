/** Espelho, no frontend, do contrato da `api` para a coleta (functions/src/coleta e questionario). */

export interface Escala {
  valores: number[];
  rotulos: string[];
}

export interface Item {
  id: string;
  texto: string;
  escala?: string;
  invertido?: boolean;
}

export interface Dimensao {
  id: string;
  nome: string;
  sentido: 'maior-melhor' | 'maior-pior';
  escala: string;
  itens: Item[];
}

export interface Questionario {
  id: string;
  versao: string;
  placeholder: boolean;
  titulo: string;
  instrucoes: string;
  escalas: Record<string, Escala>;
  dimensoes: Dimensao[];
}

/** `GET /api/coleta/:token` */
export interface ColetaPublica {
  /** Tamanho mínimo dos grupos nos resultados que a empresa vê. */
  minimoRespondentes: number;
  empresa: string;
  projeto: string;
  questionario: Questionario;
}

export type SituacaoColeta =
  'aberta' | 'sem_link' | 'fechada' | 'nao_iniciada' | 'encerrada' | 'empresa_inativa';

/** Link de coleta visto pelo admin e pela empresa. */
export interface LinkColeta {
  token: string | null;
  aberta: boolean;
  situacao: SituacaoColeta;
  /** Caminho público, ex.: `/responder/<token>`. */
  caminho: string | null;
}

export type Respostas = Record<string, number>;
