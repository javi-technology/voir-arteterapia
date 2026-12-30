import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Espiral da marca, decorativa: o arquivo oficial public/marca/logo-voir.svg, sem alteração.
 * Encaixe só por escala uniforme: quem usa define a largura; a altura segue a proporção do
 * viewBox (328.93 x 296.28). Não aplicar border-radius, clip-path, mask nem recolorir.
 */
@Component({
  selector: 'app-espiral',
  template: `<img
    class="block h-auto w-full"
    src="/marca/logo-voir.svg"
    alt=""
    width="329"
    height="296"
  />`,
  host: { 'aria-hidden': 'true', class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Espiral {}
