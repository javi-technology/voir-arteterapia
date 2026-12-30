import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Quatro figuras com olhos, decorativas. PLACEHOLDER até chegar o SVG oficial: para trocar,
 * substitua public/marca/figuras-placeholder.svg (viewBox quadrado) e ajuste width/height abaixo
 * se a proporção do oficial for outra. Encaixe só por escala uniforme, sem corte.
 */
@Component({
  selector: 'app-figuras',
  template: `<img
    class="block h-auto w-full"
    src="/marca/figuras-placeholder.svg"
    alt=""
    width="200"
    height="200"
  />`,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Figuras {}
