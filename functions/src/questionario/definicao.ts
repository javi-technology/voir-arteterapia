/**
 * STUB da issue #4 (dona deste arquivo), no formato definitivo combinado na cadeia.
 * Questionário PLACEHOLDER mínimo, sem nenhum texto do material licenciado do COPSOQ II.
 * No merge com a branch issue-4 vale a versão da #4.
 */
export const QUESTIONARIO = {
  id: 'copsoq-ii-placeholder',
  versao: 'placeholder-1',
  escalas: {
    frequencia: {
      valores: [0, 1, 2, 3, 4],
      rotulos: ['Nunca', 'Raramente', 'Às vezes', 'Frequentemente', 'Sempre'],
    },
  },
  dimensoes: [
    {
      id: 'exigencias',
      nome: 'Exigências do trabalho (PLACEHOLDER)',
      sentido: 'maior-pior',
      escala: 'frequencia',
      itens: [
        { id: 'exigencias-1', texto: 'Item placeholder 1 sobre exigências.' },
        { id: 'exigencias-2', texto: 'Item placeholder 2 sobre exigências.' },
      ],
    },
    {
      id: 'apoio',
      nome: 'Apoio no trabalho (PLACEHOLDER)',
      sentido: 'maior-melhor',
      escala: 'frequencia',
      itens: [
        { id: 'apoio-1', texto: 'Item placeholder 1 sobre apoio.' },
        { id: 'apoio-2', texto: 'Item placeholder 2 sobre apoio.', invertido: true },
      ],
    },
  ],
} as const;
