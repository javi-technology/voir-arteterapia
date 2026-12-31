import type { ModeloCalculo, Sentido } from './tipos';

/**
 * Forma da definição do questionário combinada com a issue #4
 * (`QUESTIONARIO` em functions/src/questionario/definicao.ts). Declarada aqui de forma estrutural
 * para o relatório depender só dos campos que usa.
 */
export interface DefinicaoQuestionario {
  readonly id: string;
  readonly versao: string;
  readonly escalas: Readonly<
    Record<string, { readonly valores: readonly number[]; readonly rotulos: readonly string[] }>
  >;
  readonly dimensoes: readonly {
    readonly id: string;
    readonly nome: string;
    readonly sentido: Sentido;
    readonly escala: string;
    readonly itens: readonly {
      readonly id: string;
      readonly texto: string;
      readonly escala?: string;
      readonly invertido?: boolean;
    }[];
  }[];
}

/** Traduz a definição do questionário para o que o cálculo precisa (escala resolvida por item). */
export function modeloDoQuestionario(questionario: DefinicaoQuestionario): ModeloCalculo {
  return {
    dimensoes: questionario.dimensoes.map((dimensao) => ({
      id: dimensao.id,
      nome: dimensao.nome,
      sentido: dimensao.sentido,
      itens: dimensao.itens.map((item) => {
        const idEscala = item.escala ?? dimensao.escala;
        const escala = questionario.escalas[idEscala];
        if (!escala) {
          throw new Error(`Escala "${idEscala}" do item "${item.id}" não existe no questionário`);
        }
        return {
          id: item.id,
          escala: { valores: escala.valores },
          invertido: item.invertido === true,
        };
      }),
    })),
  };
}
