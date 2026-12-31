import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Espiral da marca, decorativa. `creme` (padrão) é o arquivo oficial src/assets/marca/logo-voir.svg,
 * sem alteração; `preto` é src/assets/marca/logo-voir-preto.svg, a mesma geometria com só o fill
 * preto, para fundo claro (decisão do Vinicius). Encaixe só por escala uniforme: quem usa
 * define a largura; a altura segue o viewBox (328.93 x 296.28). Sem radius, clip-path ou mask.
 */
@Component({
  selector: 'app-espiral',
  template: `
    @if (cor() === 'preto') {
      <img
        class="block h-auto w-full"
        src="/marca/logo-voir-preto.svg"
        alt=""
        width="329"
        height="296"
      />
    } @else {
      <img class="block h-auto w-full" src="/marca/logo-voir.svg" alt="" width="329" height="296" />
    }
  `,
  host: { 'aria-hidden': 'true', class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Espiral {
  readonly cor = input<'creme' | 'preto'>('creme');
}
