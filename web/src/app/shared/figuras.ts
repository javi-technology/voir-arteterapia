import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * As quatro carinhas da marca, decorativas: SVGs oficiais (src/assets/marca/carinha-*.svg) sem
 * alteração. A caixa tem a proporção do arranjo original (463 x 446) e cada carinha é colocada
 * em porcentagem dela; quem usa define só a largura. Encaixe só por escala uniforme.
 */
@Component({
  selector: 'app-figuras',
  template: `
    <div class="relative aspect-[463/446]">
      <img
        class="absolute top-[5.4%] left-[2.8%] h-auto w-[49.5%]"
        src="/marca/carinha-2.svg"
        alt=""
        width="89"
        height="85"
      />
      <img
        class="absolute top-[2.7%] left-[54%] h-auto w-[41%]"
        src="/marca/carinha-1.svg"
        alt=""
        width="89"
        height="87"
      />
      <img
        class="absolute top-[54.7%] left-[8%] h-auto w-[42.1%]"
        src="/marca/carinha-3.svg"
        alt=""
        width="88"
        height="85"
      />
      <img
        class="absolute top-[44.4%] left-[50.3%] h-auto w-[47.1%]"
        src="/marca/carinha-4.svg"
        alt=""
        width="88"
        height="89"
      />
    </div>
  `,
  host: { 'aria-hidden': 'true', class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Figuras {}
