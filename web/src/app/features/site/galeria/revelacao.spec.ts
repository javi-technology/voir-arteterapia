import {
  Cobertura,
  LIMIAR_REVELADA,
  avancoRolagem,
  gerarManchas,
  progressoRolagem,
} from './revelacao';

describe('Cobertura (quanto da capa já foi raspado)', () => {
  it('começa sem nada revelado', () => {
    expect(new Cobertura().fracao).toBe(0);
  });

  it('marca as células da grade tocadas por uma mancha', () => {
    const cobertura = new Cobertura(10, 10);

    cobertura.marcar(0.5, 0.5, 0.05, 1);

    expect(cobertura.fracao).toBeGreaterThan(0);
    expect(cobertura.fracao).toBeLessThan(0.2);
  });

  it('não conta duas vezes a mesma célula nem sai da grade', () => {
    const cobertura = new Cobertura(10, 10);

    cobertura.marcar(0.5, 0.5, 0.05, 1);
    const antes = cobertura.fracao;
    cobertura.marcar(0.5, 0.5, 0.05, 1);
    cobertura.marcar(-1, 2, 0.05, 1);

    expect(cobertura.fracao).toBe(antes);
  });

  it('chega à cobertura total quando a mancha cobre a tela', () => {
    const cobertura = new Cobertura(10, 10);

    cobertura.marcar(0.5, 0.5, 1, 1);

    expect(cobertura.fracao).toBe(1);
    expect(cobertura.fracao).toBeGreaterThan(LIMIAR_REVELADA);
  });
});

describe('progressoRolagem', () => {
  it('é zero enquanto a tela está abaixo da dobra', () => {
    expect(progressoRolagem(1000, 800)).toBe(0);
  });

  it('cresce conforme a tela sobe na janela e para em 1', () => {
    const meio = progressoRolagem(500, 800);

    expect(meio).toBeGreaterThan(0);
    expect(meio).toBeLessThan(1);
    expect(progressoRolagem(-200, 800)).toBe(1);
  });
});

describe('avancoRolagem (depois de recomeçar)', () => {
  it('avança o mesmo rolando para baixo ou para cima, no ritmo da revelação pela posição', () => {
    const porPosicao = progressoRolagem(400, 800) - progressoRolagem(500, 800);

    expect(avancoRolagem(100, 800)).toBeCloseTo(porPosicao);
    expect(avancoRolagem(-100, 800)).toBeCloseTo(porPosicao);
    expect(avancoRolagem(0, 800)).toBe(0);
  });
});

describe('gerarManchas', () => {
  it('gera sempre o mesmo percurso, dentro da tela', () => {
    const manchas = gerarManchas();

    expect(manchas).toEqual(gerarManchas());
    expect(manchas).toHaveLength(80);
    manchas.forEach((m) => {
      expect(m.r).toBeGreaterThanOrEqual(0.08);
      expect(m.r).toBeLessThanOrEqual(0.11);
      expect(m.x).toBeGreaterThan(-0.2);
      expect(m.x).toBeLessThan(1.2);
    });
  });

  it('avança em passos curtos, menores que o raio, para o traço não saltar', () => {
    gerarManchas().reduce((a, b) => {
      expect(Math.hypot(b.x - a.x, (b.y - a.y) / 1.6)).toBeLessThan(a.r);
      return b;
    });
  });

  it('sozinho, cobre o bastante para concluir a revelação', () => {
    const cobertura = new Cobertura();
    gerarManchas().forEach((m) => {
      cobertura.marcar(m.x, m.y, m.r, 1.6);
    });

    expect(cobertura.fracao).toBeGreaterThan(LIMIAR_REVELADA);
  });
});
