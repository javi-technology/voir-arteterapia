import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PlaceholderTag } from './placeholder-tag';

@Component({
  selector: 'app-galeria',
  imports: [PlaceholderTag],
  template: `
    <section
      id="galeria"
      aria-labelledby="h-galeria"
      class="px-5 py-[34px] tablet:px-11 tablet:py-[52px]"
    >
      <div class="mx-auto max-w-miolo">
        <p class="rotulo text-caramelo-escuro">Galeria</p>
        <h2 id="h-galeria" class="titulo-secao">
          Pinte com o <strong class="font-bold">olhar</strong>
        </h2>
        <p class="mt-2.5 max-w-[56ch] text-suave">
          Um pequeno convite: revele a obra do dia. Se preferir, use o botão.
        </p>
        <figure class="mt-[22px] max-w-[640px]">
          <div
            class="relative aspect-[16/10] overflow-hidden rounded-tela bg-creme-claro shadow-tela"
          >
            <div
              data-placeholder
              class="obra-placeholder absolute inset-0"
              role="img"
              aria-label="Pintura abstrata em vinho, caramelo, verde e azul (placeholder, obra a definir)"
            ></div>
          </div>
          <figcaption class="mt-2.5 text-[0.95rem] text-suave">
            <b>Obra do dia</b> ·
            <app-placeholder-tag>obra e autoria a definir, com autorização</app-placeholder-tag>
          </figcaption>
        </figure>
        <div aria-hidden="true" class="mt-4 grid max-w-[640px] grid-cols-3 gap-2.5">
          <div data-placeholder class="miniatura rounded-gota">FOTO / OBRA<br />placeholder</div>
          <div data-placeholder class="miniatura rounded-cupula">FOTO / OBRA<br />placeholder</div>
          <div data-placeholder class="miniatura rounded-gota-invertida">
            FOTO / OBRA<br />placeholder
          </div>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Galeria {}
