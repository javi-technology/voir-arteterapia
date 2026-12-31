/** Pincel da galeria: traço contínuo de ponta elíptica macia (proposta aprovada na issue #30). */

/** Distância entre carimbos, em fração do raio. */
const ESPACAMENTO = 0.25;

/** Alongamento da ponta: ao longo do movimento e atravessado a ele. */
const PONTA = { aoLongo: 1.18, atravessado: 0.86 } as const;

/** Opacidade do núcleo à borda: centro cheio e transição esfumada até sumir. */
const NUCLEO: readonly Parada[] = [
  [0, 0.96],
  [0.58, 0.82],
  [0.84, 0.32],
  [1, 0],
];
const CERDA: readonly Parada[] = [
  [0, 0.55],
  [0.7, 0.22],
  [1, 0],
];

type Parada = readonly [posicao: number, opacidade: number];

export interface PontoTraco {
  /** Centro e raio em pixels do canvas. */
  readonly x: number;
  readonly y: number;
  readonly raio: number;
}

export interface Carimbo extends PontoTraco {
  /** Direção do movimento, em radianos. */
  readonly angulo: number;
}

/**
 * Transforma pontos soltos (eventos do mouse, passos da rolagem) em carimbos igualmente
 * espaçados. O espaçamento fixo evita buracos no movimento rápido e, no lento, evita empilhar
 * carimbos, o que endureceria a borda.
 */
export class Traco {
  private ultimo?: PontoTraco;

  avancar(alvo: PontoTraco): Carimbo[] {
    const inicio = this.ultimo;
    if (!inicio) {
      this.ultimo = alvo;
      return [{ ...alvo, angulo: 0 }];
    }
    const dx = alvo.x - inicio.x;
    const dy = alvo.y - inicio.y;
    const distancia = Math.hypot(dx, dy);
    const passo = Math.min(inicio.raio, alvo.raio) * ESPACAMENTO;
    const angulo = Math.atan2(dy, dx);

    const carimbos = Array.from({ length: Math.floor(distancia / passo) }, (_, i) => {
      const t = ((i + 1) * passo) / distancia;
      return {
        x: inicio.x + dx * t,
        y: inicio.y + dy * t,
        raio: inicio.raio + (alvo.raio - inicio.raio) * t,
        angulo,
      };
    });
    this.ultimo = carimbos.at(-1) ?? inicio;
    return carimbos;
  }

  /** Tira o pincel da tela: o próximo ponto começa um traço novo. */
  levantar(): void {
    this.ultimo = undefined;
  }
}

/** Apaga o véu com uma ponta macia; as cerdas variam com a posição, sem pontas nem riscos. */
export function carimbar(ctx: CanvasRenderingContext2D, c: Carimbo): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angulo);
  ctx.scale(PONTA.aoLongo, PONTA.atravessado);

  mancha(ctx, 0, 0, c.raio * 0.28, c.raio * 1.05, NUCLEO);
  const semente = (c.x + c.y) / c.raio;
  for (let i = 0; i < 4; i++) {
    const a = semente * 0.6 + i * 1.57;
    const raio = c.raio * (0.58 + (i % 3) * 0.11);
    mancha(ctx, Math.cos(a) * c.raio * 0.24, Math.sin(a) * c.raio * 0.22, raio * 0.2, raio, CERDA);
  }
  ctx.restore();
}

function mancha(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  raioInterno: number,
  raioExterno: number,
  paradas: readonly Parada[],
): void {
  const gradiente = ctx.createRadialGradient(x, y, raioInterno, x, y, raioExterno);
  paradas.forEach(([posicao, opacidade]) => {
    // Só a opacidade importa em destination-out: o preto é máscara, não cor do site.
    gradiente.addColorStop(
      posicao,
      `color-mix(in srgb, black ${String(opacidade * 100)}%, transparent)`,
    );
  });
  ctx.fillStyle = gradiente;
  ctx.beginPath();
  ctx.arc(x, y, raioExterno, 0, Math.PI * 2);
  ctx.fill();
}
