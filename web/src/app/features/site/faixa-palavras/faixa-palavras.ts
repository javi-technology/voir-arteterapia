import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Faixa curva decorativa com as palavras "ver · sentir · criar". */
@Component({
  selector: 'app-faixa-palavras',
  template: `
    <div aria-hidden="true" class="relative my-2 h-[110px]">
      <svg class="absolute inset-0 size-full" viewBox="0 0 1200 110" preserveAspectRatio="none">
        <defs>
          <path id="curva-palavras" d="M-20 70 C 200 -10, 340 120, 560 55 S 900 -5, 1220 60" />
        </defs>
        <path
          class="stroke-verde-profundo"
          d="M-20 70 C 200 -10, 340 120, 560 55 S 900 -5, 1220 60"
          fill="none"
          stroke-width="44"
          stroke-linecap="round"
        />
        <text class="fill-creme-claro font-sans font-bold" font-size="22" letter-spacing="3">
          <textPath href="#curva-palavras">
            ver · sentir · criar · ver · sentir · criar · ver · sentir · criar · ver · sentir ·
            criar · ver · sentir · criar ·
          </textPath>
        </text>
      </svg>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaixaPalavras {}
