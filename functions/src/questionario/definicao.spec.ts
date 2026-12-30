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

  it('toda escala referenciada existe e tem opções com valores inteiros únicos e crescentes', () => {
    for (const dimensao of QUESTIONARIO.dimensoes) {
      for (const item of dimensao.itens) {
        const escala = escalaDoItem(QUESTIONARIO, dimensao, item);
        expect(escala.opcoes.length).toBeGreaterThanOrEqual(2);
        const valores = escala.opcoes.map((o) => o.valor);
        expect(valores.every(Number.isInteger)).toBe(true);
        expect([...valores].sort((a, b) => a - b)).toEqual(valores);
        expect(new Set(valores).size).toBe(valores.length);
        for (const opcao of escala.opcoes) expect(opcao.rotulo.trim()).not.toBe('');
      }
    }
  });

  it('idsDosItens lista os itens na ordem de apresentação', () => {
    const esperado = QUESTIONARIO.dimensoes.flatMap((d) => d.itens.map((i) => i.id));
    expect(idsDosItens(QUESTIONARIO)).toEqual(esperado);
  });

  it('escalaDoItem usa a escala do item quando ela sobrescreve a da dimensão', () => {
    const q = {
      ...QUESTIONARIO,
      escalas: {
        a: { id: 'a', opcoes: [{ valor: 0, rotulo: 'A0' }, { valor: 1, rotulo: 'A1' }] },
        b: { id: 'b', opcoes: [{ valor: 0, rotulo: 'B0' }, { valor: 1, rotulo: 'B1' }] },
      },
    };
    const dimensao = { id: 'd', nome: 'D', escala: 'a', itens: [] };

    expect(escalaDoItem(q, dimensao, { id: 'i1', texto: 'x' }).id).toBe('a');
    expect(escalaDoItem(q, dimensao, { id: 'i2', texto: 'x', escala: 'b' }).id).toBe('b');
  });

  it('escalaDoItem falha alto quando a escala não existe (definição inconsistente)', () => {
    const dimensao = { id: 'd', nome: 'D', escala: 'nao-existe', itens: [] };
    expect(() => escalaDoItem(QUESTIONARIO, dimensao, { id: 'i', texto: 'x' })).toThrow(
      /escala/i,
    );
  });
});
