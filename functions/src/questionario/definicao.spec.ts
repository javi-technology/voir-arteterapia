import { QUESTIONARIO, idsDosItens, escalaDoItem } from './definicao';

describe('definição do questionário (orientada a dados)', () => {
  it('é um PLACEHOLDER marcado enquanto o material oficial do COPSOQ II não chega', () => {
    expect(QUESTIONARIO.placeholder).toBe(true);
    expect(QUESTIONARIO.versao).toMatch(/placeholder/i);
    for (const dimensao of QUESTIONARIO.dimensoes) {
      for (const item of dimensao.itens) {
        expect(item.texto).toMatch(/exemplo/i);
      }
    }
  });

  it('tem ao menos uma dimensão, cada uma com ao menos um item', () => {
    expect(QUESTIONARIO.dimensoes.length).toBeGreaterThan(0);
    for (const dimensao of QUESTIONARIO.dimensoes) {
      expect(dimensao.itens.length).toBeGreaterThan(0);
    }
  });

  it('usa ids únicos e estáveis (minúsculas, dígitos e hífen) em dimensões, itens e escalas', () => {
    const formato = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    const dimensoes = QUESTIONARIO.dimensoes.map((d) => d.id);
    const itens = idsDosItens(QUESTIONARIO);
    const escalas = Object.keys(QUESTIONARIO.escalas);

    for (const id of [...dimensoes, ...itens, ...escalas]) expect(id).toMatch(formato);
    expect(new Set(dimensoes).size).toBe(dimensoes.length);
    expect(new Set(itens).size).toBe(itens.length);
  });

  it('toda escala referenciada existe, com valores inteiros estritamente crescentes e um rótulo por valor', () => {
    for (const dimensao of QUESTIONARIO.dimensoes) {
      for (const item of dimensao.itens) {
        const { valores, rotulos } = escalaDoItem(QUESTIONARIO, dimensao, item);
        expect(valores.length).toBeGreaterThanOrEqual(2);
        expect(valores.every(Number.isInteger)).toBe(true);
        for (let i = 1; i < valores.length; i++) {
          expect(valores[i]).toBeGreaterThan(valores[i - 1] ?? Infinity);
        }
        expect(rotulos).toHaveLength(valores.length);
        for (const rotulo of rotulos) expect(rotulo.trim()).not.toBe('');
      }
    }
  });

  it('o placeholder usa valores de 0 a 4 em todas as escalas', () => {
    for (const escala of Object.values(QUESTIONARIO.escalas)) {
      expect(escala.valores).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('cada dimensão declara o sentido da pontuação (maior-melhor ou maior-pior)', () => {
    for (const dimensao of QUESTIONARIO.dimensoes) {
      expect(['maior-melhor', 'maior-pior']).toContain(dimensao.sentido);
    }
  });

  it('idsDosItens lista os itens na ordem de apresentação', () => {
    const esperado = QUESTIONARIO.dimensoes.flatMap((d) => d.itens.map((i) => i.id));
    expect(idsDosItens(QUESTIONARIO)).toEqual(esperado);
  });

  it('escalaDoItem usa a escala do item quando ela sobrescreve a da dimensão', () => {
    const a = { valores: [0, 1], rotulos: ['A0', 'A1'] };
    const b = { valores: [0, 1], rotulos: ['B0', 'B1'] };
    const q = { ...QUESTIONARIO, escalas: { a, b } };
    const dimensao = {
      id: 'd',
      nome: 'D',
      sentido: 'maior-melhor',
      escala: 'a',
      itens: [],
    } as const;

    expect(escalaDoItem(q, dimensao, { id: 'i1', texto: 'x' })).toBe(a);
    expect(escalaDoItem(q, dimensao, { id: 'i2', texto: 'x', escala: 'b' })).toBe(b);
  });

  it('escalaDoItem falha alto quando a escala não existe (definição inconsistente)', () => {
    const dimensao = {
      id: 'd',
      nome: 'D',
      sentido: 'maior-pior',
      escala: 'nao-existe',
      itens: [],
    } as const;
    expect(() => escalaDoItem(QUESTIONARIO, dimensao, { id: 'i', texto: 'x' })).toThrow(/escala/i);
  });
});
