import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from './espiral';
import { Figuras } from './figuras';
import { PlaceholderTag } from './placeholder-tag';
import { TEXTO_HEROI } from './textos';
import { Transicao } from './transicao';

@Component({
  selector: 'app-heroi',
  imports: [Espiral, Figuras, PlaceholderTag, Transicao],
  template: `
    <div id="topo" class="escuro relative bg-verde-profundo text-creme-claro">
      <div
        data-layout="heroi"
        class="conteiner grid gap-7 pt-9 pb-[84px] tablet:grid-cols-[1.1fr_0.9fr] tablet:items-center tablet:gap-10 tablet:pt-14 tablet:pb-[116px]"
      >
        <div>
          <h1 class="max-w-[15ch] text-[clamp(2.1rem,9vw,4rem)]">
            {{ texto.titulo.antes }} <strong class="font-bold">{{ texto.titulo.destaque }}</strong>
            {{ texto.titulo.depois }}
          </h1>
          <p class="mt-4 max-w-[46ch] text-[1.1rem]">
            {{ texto.apoio }}
            <app-placeholder-tag>texto a validar</app-placeholder-tag>
          </p>
          <div class="mt-5 flex flex-wrap gap-3">
            <a class="btn btn-primario" href="#contato">Conversar pelo WhatsApp</a>
            <a class="btn btn-secundario" href="#empresas">Conhecer a atuação para empresas</a>
          </div>
        </div>

        <div class="relative min-h-[300px] tablet:min-h-[380px]" aria-hidden="true">
          <app-espiral
            class="pointer-events-none absolute -top-[10%] -right-[6%] w-[min(60%,300px)] opacity-16"
          />
          <div
            class="absolute top-2.5 left-[2%] w-[min(48%,230px)] -rotate-4 bg-branco p-2 pb-[30px] shadow-polaroid"
          >
            <div
              data-placeholder
              class="foto-placeholder grid aspect-square place-items-center text-center text-xs font-bold text-caramelo-escuro outline-2 -outline-offset-2 outline-caramelo-escuro outline-dashed"
            >
              FOTO<br />placeholder<br />(trocar)
            </div>
          </div>
          <div
            class="absolute top-[90px] right-[4%] w-[min(48%,230px)] rotate-3 bg-branco p-2 pb-[30px] shadow-polaroid"
          >
            <div
              data-placeholder
              class="foto-placeholder grid aspect-square place-items-center text-center text-xs font-bold text-caramelo-escuro outline-2 -outline-offset-2 outline-caramelo-escuro outline-dashed"
            >
              FOTO<br />placeholder<br />(trocar)
            </div>
          </div>
          <app-figuras class="absolute -bottom-1.5 left-[34%] w-[min(40%,150px)]" />
        </div>
      </div>
      <app-transicao class="absolute inset-x-0 -bottom-px" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Heroi {
  protected readonly texto = TEXTO_HEROI;
}
