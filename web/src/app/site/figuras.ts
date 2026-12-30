import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Quatro figuras com olhos, decorativas. PLACEHOLDER até chegar o SVG oficial. */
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
