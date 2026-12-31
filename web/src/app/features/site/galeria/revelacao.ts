/** Lógica pura da revelação da obra do dia (sem DOM), separada para ser testável. */

/** Fração raspada a partir da qual a capa some sozinha. */
export const LIMIAR_REVELADA = 0.55;

export interface Mancha {
  /** Centro e raio normalizados (0 a 1) pela largura e altura da tela. */
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Grade grossa que registra quanto da capa já foi raspado. */
export class Cobertura {
  private readonly celulas: Uint8Array;
  private marcadas = 0;

  constructor(
    private readonly colunas = 24,
    private readonly linhas = 15,
  ) {
    this.celulas = new Uint8Array(colunas * linhas);
  }

  get fracao(): number {
    return this.marcadas / this.celulas.length;
  }

  /** Marca as células tocadas por uma mancha; `proporcao` é largura ÷ altura da tela. */
  marcar(nx: number, ny: number, nr: number, proporcao: number): void {
    const ry = nr * proporcao;
    for (
      let cx = Math.floor((nx - nr) * this.colunas);
      cx <= Math.ceil((nx + nr) * this.colunas);
      cx++
    ) {
      for (
        let cy = Math.floor((ny - ry) * this.linhas);
        cy <= Math.ceil((ny + ry) * this.linhas);
        cy++
      ) {
        if (cx < 0 || cy < 0 || cx >= this.colunas || cy >= this.linhas) continue;
        const k = cy * this.colunas + cx;
        if (!this.celulas[k]) {
          this.celulas[k] = 1;
          this.marcadas++;
        }
      }
    }
  }
}

/** Rolagem que pinta a obra inteira, em fração da altura da janela. */
const PERCURSO_ROLAGEM = 0.55;

/** Progresso (0 a 1) da revelação pela rolagem, dado o topo da tela e a altura da janela. */
export function progressoRolagem(topo: number, alturaJanela: number): number {
  const p = (alturaJanela * 0.95 - topo) / (alturaJanela * PERCURSO_ROLAGEM);
  return Math.min(1, Math.max(0, p));
}

/** Quanto a revelação avança com um deslocamento da página, em qualquer sentido. */
export function avancoRolagem(deslocamento: number, alturaJanela: number): number {
  return Math.abs(deslocamento) / (alturaJanela * PERCURSO_ROLAGEM);
}

/**
 * Percurso fixo de uma pincelada só, em vaivém, da esquerda para a direita. As variações de
 * altura e raio são ondas lentas (e não sorteio), para o traço ficar orgânico sem tremer.
 */
export function gerarManchas(quantidade = 80): Mancha[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const t = i / (quantidade - 1);
    return {
      x: 0.03 + t * 0.94 + Math.sin(t * 17) * 0.012,
      y: 0.5 + Math.sin(t * 22) * (0.32 + Math.sin(t * 5) * 0.04),
      r: 0.095 + Math.sin(t * 13 + 1) * 0.015,
    };
  });
}
