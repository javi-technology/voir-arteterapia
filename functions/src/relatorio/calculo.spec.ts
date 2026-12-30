import { calcularRelatorio, classificarFaixa, normalizarResposta } from './calculo';
import type { ConfiguracaoRelatorio, ModeloCalculo } from './tipos';

const escala = { min: 1, max: 5 };

const modelo: ModeloCalculo = {
  escala,
  dimensoes: [
    {
      id: 'apoio',
      nome: 'Apoio da chefia',
      sentido: 'maior-melhor',
      itens: [{ id: 'a1' }, { id: 'a2', invertido: true }],
    },
    {
      id: 'ritmo',
      nome: 'Ritmo de trabalho',
      sentido: 'maior-pior',
      itens: [{ id: 'r1' }, { id: 'r2' }],
    },
  ],
};

const config: ConfiguracaoRelatorio = {
  limiarMinimoRespondentes: 3,
  faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
};

describe('normalizarResposta', () => {
  it('leva o mínimo da escala a 0 e o máximo a 100', () => {
    expect(normalizarResposta(1, escala, false)).toBe(0);
    expect(normalizarResposta(5, escala, false)).toBe(100);
    expect(normalizarResposta(3, escala, false)).toBe(50);
  });

  it('inverte o item marcado como invertido', () => {
    expect(normalizarResposta(1, escala, true)).toBe(100);
    expect(normalizarResposta(4, escala, true)).toBe(25);
  });

  it('descarta valor fora da escala ou que não é número inteiro', () => {
    expect(normalizarResposta(0, escala, false)).toBeNull();
    expect(normalizarResposta(6, escala, false)).toBeNull();
    expect(normalizarResposta(2.5, escala, false)).toBeNull();
    expect(normalizarResposta(Number.NaN, escala, false)).toBeNull();
    expect(normalizarResposta('3' as unknown as number, escala, false)).toBeNull();
  });
});

describe('classificarFaixa', () => {
  const faixas = config.faixas;

  it('maior-melhor: alto é favorável, baixo é risco', () => {
    expect(classificarFaixa(80, 'maior-melhor', faixas)).toBe('favoravel');
    expect(classificarFaixa(66.7, 'maior-melhor', faixas)).toBe('favoravel');
    expect(classificarFaixa(50, 'maior-melhor', faixas)).toBe('intermediario');
    expect(classificarFaixa(33.3, 'maior-melhor', faixas)).toBe('risco');
    expect(classificarFaixa(0, 'maior-melhor', faixas)).toBe('risco');
  });

  it('maior-pior: alto é risco, baixo é favorável', () => {
    expect(classificarFaixa(80, 'maior-pior', faixas)).toBe('risco');
    expect(classificarFaixa(66.7, 'maior-pior', faixas)).toBe('risco');
    expect(classificarFaixa(50, 'maior-pior', faixas)).toBe('intermediario');
    expect(classificarFaixa(33.3, 'maior-pior', faixas)).toBe('favoravel');
  });
});

describe('calcularRelatorio', () => {
  it('fica bloqueado abaixo do limiar mínimo de respondentes, sem expor pontuação', () => {
    const relatorio = calcularRelatorio(
      modelo,
      [
        { a1: 5, a2: 1, r1: 1, r2: 1 },
        { a1: 5, a2: 1, r1: 1, r2: 1 },
      ],
      config,
    );

    expect(relatorio).toEqual({ status: 'bloqueado', totalRespondentes: 2, limiarMinimo: 3 });
  });

  it('libera no limiar exato e calcula a média 0–100 por dimensão com a faixa', () => {
    const relatorio = calcularRelatorio(
      modelo,
      [
        // apoio: a1 5 -> 100, a2 1 invertido -> 100 => 100 | ritmo: 1,1 -> 0
        { a1: 5, a2: 1, r1: 1, r2: 1 },
        // apoio: a1 3 -> 50, a2 3 -> 50 => 50 | ritmo: 5,5 -> 100
        { a1: 3, a2: 3, r1: 5, r2: 5 },
        // apoio: a1 4 -> 75, a2 2 inv -> 75 => 75 | ritmo: 3,4 -> 50, 75 => 62.5
        { a1: 4, a2: 2, r1: 3, r2: 4 },
      ],
      config,
    );

    expect(relatorio.status).toBe('liberado');
    if (relatorio.status !== 'liberado') return;
    expect(relatorio.totalRespondentes).toBe(3);
    expect(relatorio.dimensoes).toEqual([
      {
        id: 'apoio',
        nome: 'Apoio da chefia',
        sentido: 'maior-melhor',
        pontuacao: 75,
        faixa: 'favoravel',
        respondentes: 3,
      },
      {
        id: 'ritmo',
        nome: 'Ritmo de trabalho',
        sentido: 'maior-pior',
        pontuacao: 54.2,
        faixa: 'intermediario',
        respondentes: 3,
      },
    ]);
    expect(relatorio.resumo).toEqual({ favoravel: 1, intermediario: 1, risco: 0 });
  });

  it('ignora itens em branco ou inválidos na média do respondente', () => {
    const relatorio = calcularRelatorio(
      modelo,
      [
        { a1: 5, r1: 1, r2: 1 },
        { a1: 5, a2: 9, r1: 1, r2: 1 },
        { a1: 1, a2: 5, r1: 1, r2: 1 },
      ],
      config,
    );

    if (relatorio.status !== 'liberado') throw new Error('esperava liberado');
    // apoio: 100, 100, (0 + 0) / 2 = 0 => 66.666... => 66.7
    expect(relatorio.dimensoes[0]?.pontuacao).toBe(66.7);
    expect(relatorio.dimensoes[0]?.faixa).toBe('favoravel');
  });

  it('esconde a dimensão respondida por menos pessoas que o limiar (anonimato por recorte)', () => {
    const relatorio = calcularRelatorio(
      modelo,
      [
        { a1: 5, a2: 1, r1: 1, r2: 1 },
        { a1: 5, a2: 1 },
        { a1: 5, a2: 1 },
      ],
      config,
    );

    if (relatorio.status !== 'liberado') throw new Error('esperava liberado');
    expect(relatorio.dimensoes[1]).toEqual({
      id: 'ritmo',
      nome: 'Ritmo de trabalho',
      sentido: 'maior-pior',
      pontuacao: null,
      faixa: null,
      respondentes: 1,
    });
    expect(relatorio.resumo).toEqual({ favoravel: 1, intermediario: 0, risco: 0 });
  });

  it('não conta como respondente quem não respondeu nenhum item válido', () => {
    const relatorio = calcularRelatorio(
      modelo,
      [{ a1: 5 }, { a1: 5 }, {}, { x: 3 }],
      config,
    );

    expect(relatorio).toEqual({ status: 'bloqueado', totalRespondentes: 2, limiarMinimo: 3 });
  });
});
