import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Ondas de 1240 px emendadas sem quina; cobrem telas de até 6700 px de largura. */
const ONDAS = 5;
const CURVA = [
  'M-20 87 C 200 7, 340 137, 560 72',
  ...Array.from({ length: ONDAS }, (_, i) => {
    const x = i * 1240;
    return `S ${String(900 + x)} 12, ${String(1220 + x)} 77 S ${String(1580 + x)} 137, ${String(1800 + x)} 72`;
  }),
].join(' ');

/**
 * Faixa curva decorativa com as palavras "ver · sentir · criar". Sem viewBox: 1 unidade = 1 px
 * em qualquer tela, então as letras nunca esticam. Telas largas mostram mais ondas. A altura
 * contém a curva inteira mais a meia espessura do traço.
 */
@Component({
  selector: 'app-faixa-palavras',
  template: `
    <div aria-hidden="true" class="my-2">
      <svg class="block h-[148px] w-full">
        <defs>
          <path id="curva-palavras" [attr.d]="curva" />
        </defs>
        <path
          class="stroke-verde-profundo"
          [attr.d]="curva"
          fill="none"
          stroke-width="44"
          stroke-linecap="round"
        />
        <!-- dy centra as letras na espessura do traço. -->
        <text class="fill-creme-claro font-sans font-bold" font-size="22" letter-spacing="3" dy="7">
          <!-- A curva começa fora da tela: o texto entra depois da borda, com a palavra inteira. -->
          <textPath href="#curva-palavras" startOffset="40">{{ palavras }}</textPath>
        </text>
      </svg>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaixaPalavras {
  protected readonly curva = CURVA;
  /** Repetições de sobra: o que passa do fim da curva não é desenhado. */
  protected readonly palavras = 'ver · sentir · criar · '.repeat(ONDAS * 6);
}
