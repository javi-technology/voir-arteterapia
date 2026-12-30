import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Figuras } from './figuras';

@Component({
  selector: 'app-caminhos',
  imports: [Figuras],
  template: `
    <section
      id="caminhos"
      aria-labelledby="h-caminhos"
      class="px-5 py-[34px] tablet:px-11 tablet:py-[52px]"
    >
      <div class="mx-auto max-w-miolo">
        <p class="rotulo text-caramelo-escuro">Escolha uma porta</p>
        <h2 id="h-caminhos" class="titulo-secao">
          Por onde você quer <strong class="font-bold">começar?</strong>
        </h2>
        <div data-layout="portas" class="mt-[22px] grid gap-4 tablet:grid-cols-2">
          <div
            class="relative flex min-h-[190px] flex-col gap-2 rounded-porta bg-azul-claro px-[22px] py-[26px] text-tinta tablet:min-h-[240px]"
          >
            <app-figuras class="absolute right-3.5 bottom-2.5 w-[84px] opacity-95" />
            <h3 class="text-[1.7rem]">Para pessoas</h3>
            <p class="max-w-[40ch]">
              Atendimento individual, oficinas e grupos, e quem conduz os encontros.
            </p>
            <a class="link-cartao" href="#pessoas"><span>Ver os caminhos</span></a>
          </div>
          <div
            class="relative flex min-h-[190px] flex-col gap-2 rounded-[0.6rem] border-2 border-verde-profundo bg-creme-claro px-[22px] py-[26px] text-tinta tablet:min-h-[240px]"
          >
            <h3 class="text-[1.7rem]">Para empresas</h3>
            <p class="max-w-[40ch]">
              Avaliação psicossocial e atuação corporativa, com método e relatório.
            </p>
            <a class="link-cartao" href="#empresas"><span>Conhecer a atuação</span></a>
          </div>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Caminhos {}
