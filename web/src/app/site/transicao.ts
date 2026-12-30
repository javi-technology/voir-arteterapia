import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Curva suave (opção A do Ateliê) entre blocos escuros e o conteúdo creme. viewBox 1440 x 120. */
export const CURVA_SUAVE = 'M0 120V66C200 6 440 0 700 38S1160 112 1440 26V120Z';

/**
 * Transição decorativa em curva suave, pintada com o creme do conteúdo (text-creme +
 * currentColor). Não é ativo da marca: estica na largura para acompanhar a tela. Quem usa
 * posiciona (embaixo do herói; no topo do rodapé, espelhada com -scale-y-100).
 */
@Component({
  selector: 'app-transicao',
  template: `
    <svg
      class="block h-[52px] w-full tablet:h-[84px]"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      focusable="false"
    >
      <path fill="currentColor" [attr.d]="curva" />
    </svg>
  `,
  host: { 'aria-hidden': 'true', class: 'pointer-events-none block text-creme' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Transicao {
  protected readonly curva = CURVA_SUAVE;
}
