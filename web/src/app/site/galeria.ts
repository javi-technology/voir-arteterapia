import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RevelacaoObra } from './revelacao-obra';

@Component({
  selector: 'app-galeria',
  imports: [RevelacaoObra],
  template: `
    <section id="galeria" aria-labelledby="h-galeria" class="py-[34px] tablet:py-[52px]">
      <div class="conteiner">
        <p class="rotulo text-caramelo-escuro">Galeria</p>
        <h2 id="h-galeria" class="titulo-secao">
          Pinte com o <strong class="font-bold">olhar</strong>
        </h2>
        <p class="mt-2.5 max-w-[56ch] text-suave">
          Um pequeno convite: revele a obra do dia. Se preferir, use o botão.
        </p>
        <div
          data-layout="galeria"
          class="grid desktop:grid-cols-[minmax(0,640px)_minmax(0,1fr)] desktop:items-center desktop:gap-12"
        >
          <app-revelacao-obra />
          <div
            aria-hidden="true"
            class="mt-4 grid max-w-[640px] grid-cols-3 gap-2.5 desktop:mt-[22px]"
          >
            <div data-placeholder class="miniatura rounded-gota">FOTO / OBRA<br />placeholder</div>
            <div data-placeholder class="miniatura rounded-cupula">
              FOTO / OBRA<br />placeholder
            </div>
            <div data-placeholder class="miniatura rounded-gota-invertida">
              FOTO / OBRA<br />placeholder
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Galeria {}
