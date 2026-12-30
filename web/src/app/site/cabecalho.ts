import { ChangeDetectionStrategy, Component } from '@angular/core';
import { LINKS_PROVISORIOS } from './links';
import { Logo } from './logo';

@Component({
  selector: 'app-cabecalho',
  imports: [Logo],
  template: `
    <header class="escuro bg-verde-profundo text-creme-claro">
      <div
        class="conteiner flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3.5 tablet:py-4"
      >
        <app-logo class="text-2xl" rotulo="Voir arteterapia, início" />
        <nav aria-label="Principal" class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <a
            class="inline-flex min-h-11 items-center rounded-full bg-creme-claro px-[18px] py-2.5 text-[1rem] font-extrabold text-verde-profundo no-underline"
            href="#empresas"
            >Para empresas</a
          >
          <a
            class="inline-flex min-h-11 items-center px-2 py-2.5 text-[1rem] text-creme-claro underline"
            href="#pessoas"
            >Para pessoas</a
          >
          <a
            class="inline-flex min-h-11 items-center px-2 py-2.5 text-[1rem] text-creme-claro underline"
            href="#galeria"
            >Galeria</a
          >
          <a
            class="inline-flex min-h-11 items-center rounded-full border border-creme-claro/55 px-4 py-2.5 text-[1rem] text-creme-claro underline"
            data-placeholder
            [href]="links.sistema"
            >Acessar o sistema</a
          >
        </nav>
      </div>
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Cabecalho {
  protected readonly links = LINKS_PROVISORIOS;
}
