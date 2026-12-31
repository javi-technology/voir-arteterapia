import { Traco, carimbar } from './pincel';

describe('Traco (pincelada contínua)', () => {
  it('começa com um carimbo no primeiro ponto', () => {
    expect(new Traco().avancar({ x: 10, y: 20, raio: 40 })).toEqual([
      { x: 10, y: 20, raio: 40, angulo: 0 },
    ]);
  });

  it('num movimento rápido, preenche o caminho com carimbos a no máximo 25% do raio', () => {
    const traco = new Traco();
    const carimbos = [
      ...traco.avancar({ x: 0, y: 0, raio: 40 }),
      ...traco.avancar({ x: 600, y: 300, raio: 40 }),
    ];

    expect(carimbos.length).toBeGreaterThan(60);
    carimbos.reduce((a, b) => {
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(10.001);
      return b;
    });
    const fim = carimbos.at(-1);
    expect(Math.hypot(600 - (fim?.x ?? 0), 300 - (fim?.y ?? 0))).toBeLessThanOrEqual(10);
  });

  it('alinha a ponta à direção do movimento', () => {
    const traco = new Traco();
    traco.avancar({ x: 0, y: 0, raio: 40 });

    traco.avancar({ x: 0, y: 100, raio: 40 }).forEach((c) => {
      expect(c.angulo).toBeCloseTo(Math.PI / 2);
    });
  });

  it('num movimento lento, não empilha carimbos (a borda continua macia)', () => {
    const traco = new Traco();
    const carimbos = Array.from({ length: 101 }, (_, x) => traco.avancar({ x, y: 0, raio: 40 }));

    expect(carimbos.flat()).toHaveLength(11);
  });

  it('passa de um raio ao outro aos poucos', () => {
    const traco = new Traco();
    traco.avancar({ x: 0, y: 0, raio: 40 });
    const raios = traco.avancar({ x: 200, y: 0, raio: 60 }).map((c) => c.raio);

    expect(raios).toEqual([...raios].sort((a, b) => a - b));
    expect(raios[0]).toBeLessThan(45);
    expect(raios.at(-1)).toBeGreaterThan(55);
  });

  it('depois de levantar o pincel, não liga o ponto novo ao anterior', () => {
    const traco = new Traco();
    traco.avancar({ x: 0, y: 0, raio: 40 });
    traco.levantar();

    expect(traco.avancar({ x: 500, y: 0, raio: 40 })).toHaveLength(1);
  });
});

describe('carimbar (ponta do pincel)', () => {
  function contextoFalso() {
    const paradas: [number, string][] = [];
    const gradiente = {
      addColorStop: vi.fn((posicao: number, cor: string) => paradas.push([posicao, cor])),
    };
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      createRadialGradient: vi.fn(() => gradiente),
    };
    return { ctx, paradas };
  }

  it('apaga o véu com uma elipse macia, alongada na direção do movimento e sem riscos', () => {
    const { ctx, paradas } = contextoFalso();

    carimbar(ctx as unknown as CanvasRenderingContext2D, { x: 5, y: 6, raio: 40, angulo: 0.7 });

    expect(ctx).toHaveProperty('globalCompositeOperation', 'destination-out');
    expect(ctx.translate).toHaveBeenCalledWith(5, 6);
    expect(ctx.rotate).toHaveBeenCalledWith(0.7);
    const [aoLongo = 0, atravessado = 0] = ctx.scale.mock.calls[0] as number[];
    expect(aoLongo).toBeGreaterThan(atravessado);
    expect(paradas.filter(([p]) => p === 1).every(([, cor]) => cor === 'rgb(0 0 0 / 0)')).toBe(
      true,
    );
    expect(ctx.fill).toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(ctx.save).toHaveBeenCalledTimes(ctx.restore.mock.calls.length);
  });
});
