import { modeloDoQuestionario } from './modelo';

describe('modeloDoQuestionario', () => {
  it('resolve a escala de cada item (própria ou da dimensão) e mantém sentido e inversão', () => {
    const modelo = modeloDoQuestionario({
      id: 'teste',
      versao: 'v1',
      escalas: {
        frequencia: { valores: [0, 1, 2, 3, 4], rotulos: ['a', 'b', 'c', 'd', 'e'] },
        curta: { valores: [1, 2, 3], rotulos: ['x', 'y', 'z'] },
      },
      dimensoes: [
        {
          id: 'd1',
          nome: 'Dimensão 1',
          sentido: 'maior-pior',
          escala: 'frequencia',
          itens: [
            { id: 'i1', texto: 'Item 1' },
            { id: 'i2', texto: 'Item 2', escala: 'curta', invertido: true },
          ],
        },
      ],
    });

    expect(modelo).toEqual({
      dimensoes: [
        {
          id: 'd1',
          nome: 'Dimensão 1',
          sentido: 'maior-pior',
          itens: [
            { id: 'i1', escala: { valores: [0, 1, 2, 3, 4] }, invertido: false },
            { id: 'i2', escala: { valores: [1, 2, 3] }, invertido: true },
          ],
        },
      ],
    });
  });

  it('falha cedo quando o item aponta para uma escala que não existe', () => {
    expect(() =>
      modeloDoQuestionario({
        id: 'teste',
        versao: 'v1',
        escalas: {},
        dimensoes: [
          {
            id: 'd1',
            nome: 'D',
            sentido: 'maior-melhor',
            escala: 'sumiu',
            itens: [{ id: 'i1', texto: 'I' }],
          },
        ],
      }),
    ).toThrow('Escala "sumiu" do item "i1" não existe no questionário');
  });
});
