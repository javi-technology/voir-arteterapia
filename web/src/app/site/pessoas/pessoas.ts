import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from '../compartilhados/espiral';
import { LINKS_SITE } from '../compartilhados/links';
import { PlaceholderTag } from '../compartilhados/placeholder-tag';

@Component({
  selector: 'app-pessoas',
  imports: [Espiral, PlaceholderTag],
  template: `
    <section id="pessoas" aria-labelledby="h-pessoas" class="py-[34px] tablet:py-[52px]">
      <div class="conteiner">
        <p class="rotulo text-caramelo-escuro">Para pessoas</p>
        <h2 id="h-pessoas" class="titulo-secao">
          Três jeitos de <em class="font-light italic">criar</em> com a gente
        </h2>
        <p class="mt-2.5 max-w-[56ch] text-suave">
          Em qualquer um deles, o foco é o processo, não o resultado.
          <app-placeholder-tag>textos a validar</app-placeholder-tag>
        </p>
        <div data-layout="cartoes" class="mt-5 grid gap-4 tablet:grid-cols-3">
          <article class="cartao rounded-folha">
            <app-espiral class="w-10" cor="preto" />
            <h3 class="text-[1.45rem]">Atendimento individual</h3>
            <p class="text-suave">
              Encontros a dois, no seu ritmo, para dar forma ao que ainda não tem palavra.
            </p>
            <a class="link-cartao mt-auto text-verde-texto" [href]="links.individual"
              ><span
                >Saber mais<span class="sr-only"> sobre o atendimento individual</span></span
              ></a
            >
          </article>
          <article class="cartao rounded-folha-invertida">
            <span aria-hidden="true">
              <svg class="size-10 fill-verde" viewBox="0 0 100 100">
                <circle cx="24" cy="40" r="11" />
                <circle cx="50" cy="32" r="13" />
                <circle cx="76" cy="40" r="11" />
                <path d="M4 86c2-18 12-26 20-26s14 4 17 10c-4 5-6 10-7 16z" />
                <path d="M96 86c-2-18-12-26-20-26s-14 4-17 10c4 5 6 10 7 16z" />
                <path d="M26 90c3-22 14-32 24-32s21 10 24 32z" />
              </svg>
            </span>
            <h3 class="text-[1.45rem]">Oficinas e grupos</h3>
            <p class="text-suave">
              Criar junto, sem pressão de resultado, com materiais, tempo e acolhimento.
            </p>
            <a class="link-cartao mt-auto text-verde-texto" [href]="links.grupos"
              ><span>Saber mais<span class="sr-only"> sobre oficinas e grupos</span></span></a
            >
          </article>
          <article class="cartao rounded-arco">
            <span aria-hidden="true">
              <svg class="size-10 fill-verde" viewBox="0 0 100 100">
                <circle cx="50" cy="38" r="18" />
                <path d="M14 92c4-26 22-34 36-34s32 8 36 34z" />
              </svg>
            </span>
            <h3 class="text-[1.45rem]">Sobre a profissional</h3>
            <p class="text-suave">
              Quem conduz os encontros, formação e como o trabalho acontece.
              <app-placeholder-tag>nome e registro a definir</app-placeholder-tag>
            </p>
            <a class="link-cartao mt-auto text-verde-texto" [href]="links.sobre"
              ><span>Conhecer<span class="sr-only"> a profissional</span></span></a
            >
          </article>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pessoas {
  protected readonly links = LINKS_SITE;
}
