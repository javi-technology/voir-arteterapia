import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Figuras } from '../compartilhados/figuras';

@Component({
  selector: 'app-caminhos',
  imports: [Figuras],
  template: `
    <section id="caminhos" aria-labelledby="h-caminhos" class="py-[34px] tablet:py-[52px]">
      <div class="conteiner">
        <p class="rotulo text-caramelo-escuro">Escolha uma porta</p>
        <h2 id="h-caminhos" class="titulo-secao">
          Por onde você quer <strong class="font-bold">começar?</strong>
        </h2>
        <div
          data-layout="portas"
          class="mt-[22px] grid gap-4 tablet:grid-cols-[1.45fr_1fr] tablet:items-stretch"
        >
          <div
            class="escuro relative flex min-h-[220px] flex-col gap-2 rounded-porta-invertida bg-verde-profundo px-7 py-8 text-creme-claro tablet:min-h-[260px]"
          >
            <h3 class="text-[2.1rem]">Para empresas</h3>
            <p class="max-w-[40ch] text-[1.1rem]">
              Avaliação psicossocial e atuação corporativa, com método e relatório.
            </p>
            <a class="btn mt-auto self-start bg-creme-claro text-verde-profundo" href="#empresas"
              >Conhecer a atuação</a
            >
          </div>
          <div
            class="relative flex flex-col gap-2 rounded-porta bg-azul-claro py-[22px] pr-[110px] pl-[22px] text-tinta desktop:pr-[146px]"
          >
            <app-figuras
              class="absolute right-3.5 bottom-3.5 w-[64px] opacity-95 desktop:w-[116px]"
            />
            <h3 class="text-[1.4rem]">Para pessoas</h3>
            <p class="max-w-[40ch]">Atendimento individual, oficinas e grupos.</p>
            <a class="link-cartao" href="#pessoas"><span>Ver os caminhos</span></a>
          </div>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Caminhos {}
