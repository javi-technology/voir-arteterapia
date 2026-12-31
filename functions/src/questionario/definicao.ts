/**
 * Definição do questionário em código, orientada a dados: escalas, dimensões e itens.
 *
 * PENDENTE (DoR da issue #4): o material oficial do COPSOQ II (versão, perguntas em português e
 * escalas) ainda não chegou. O conteúdo abaixo é um PLACEHOLDER pequeno, com textos genéricos
 * escritos para teste (nada copiado de material licenciado), no formato de dados definitivo.
 * Para trocar pelo oficial, basta substituir `QUESTIONARIO` mantendo os tipos e subir a `versao`.
 */

export interface Escala {
  /** Valores gravados na resposta: inteiros estritamente crescentes. */
  readonly valores: readonly number[];
  /** Um rótulo por valor, na mesma ordem. */
  readonly rotulos: readonly string[];
}

/** Se um valor maior na dimensão é bom (ex.: apoio) ou ruim (ex.: exigência). */
export type SentidoDimensao = 'maior-melhor' | 'maior-pior';

export interface Item {
  readonly id: string;
  readonly texto: string;
  /** Sobrescreve a escala da dimensão, quando o item usa outra. */
  readonly escala?: string;
  /** Item com sentido invertido na pontuação (usado pelo relatório, #5). */
  readonly invertido?: boolean;
}

export interface Dimensao {
  readonly id: string;
  readonly nome: string;
  readonly sentido: SentidoDimensao;
  /** Escala padrão dos itens desta dimensão. */
  readonly escala: string;
  readonly itens: readonly Item[];
}

export interface Questionario {
  readonly id: string;
  /** Muda sempre que itens ou escalas mudam; é gravada em cada resposta. */
  readonly versao: string;
  readonly placeholder: boolean;
  readonly titulo: string;
  readonly instrucoes: string;
  readonly escalas: Readonly<Record<string, Escala>>;
  readonly dimensoes: readonly Dimensao[];
}

/** PENDENTE: substituir pelo COPSOQ II oficial quando o material chegar. */
export const QUESTIONARIO: Questionario = {
  id: 'copsoq-ii',
  versao: 'placeholder-1',
  placeholder: true,
  titulo: 'Questionário sobre o trabalho (versão de teste)',
  instrucoes:
    'Responda pensando nas últimas quatro semanas de trabalho. Não há respostas certas ou erradas.',
  escalas: {
    frequencia: {
      valores: [0, 1, 2, 3, 4],
      rotulos: ['Nunca', 'Raramente', 'Às vezes', 'Frequentemente', 'Sempre'],
    },
    intensidade: {
      valores: [0, 1, 2, 3, 4],
      rotulos: ['Nada', 'Pouco', 'Moderadamente', 'Bastante', 'Muito'],
    },
  },
  dimensoes: [
    {
      id: 'exemplo-ritmo',
      nome: 'Ritmo de trabalho (exemplo)',
      sentido: 'maior-pior',
      escala: 'frequencia',
      itens: [
        { id: 'ritmo-1', texto: 'Pergunta de exemplo 1 sobre o ritmo do seu trabalho.' },
        { id: 'ritmo-2', texto: 'Pergunta de exemplo 2 sobre o ritmo do seu trabalho.' },
      ],
    },
    {
      id: 'exemplo-apoio',
      nome: 'Apoio no trabalho (exemplo)',
      sentido: 'maior-melhor',
      escala: 'frequencia',
      itens: [
        { id: 'apoio-1', texto: 'Pergunta de exemplo 1 sobre o apoio que você recebe.' },
        { id: 'apoio-2', texto: 'Pergunta de exemplo 2 sobre o apoio que você recebe.' },
      ],
    },
    {
      id: 'exemplo-bem-estar',
      nome: 'Bem-estar (exemplo)',
      sentido: 'maior-melhor',
      escala: 'intensidade',
      itens: [
        { id: 'bem-estar-1', texto: 'Pergunta de exemplo 1 sobre o seu bem-estar.' },
        {
          id: 'bem-estar-2',
          texto: 'Pergunta de exemplo 2 sobre o seu bem-estar, com sentido invertido.',
          invertido: true,
        },
      ],
    },
  ],
};

/** Ids de todos os itens, na ordem de apresentação. */
export function idsDosItens(questionario: Questionario): string[] {
  return questionario.dimensoes.flatMap((dimensao) => dimensao.itens.map((item) => item.id));
}

/** Escala efetiva de um item: a dele, se houver, senão a da dimensão. */
export function escalaDoItem(questionario: Questionario, dimensao: Dimensao, item: Item): Escala {
  const id = item.escala ?? dimensao.escala;
  const escala = questionario.escalas[id];
  if (!escala) {
    throw new Error(`Escala "${id}" do item "${item.id}" não existe na definição do questionário.`);
  }
  return escala;
}
