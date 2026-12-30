import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PlaceholderTag } from './placeholder-tag';

@Component({
  selector: 'app-empresas',
  imports: [PlaceholderTag],
  template: `
    <section
      id="empresas"
      aria-labelledby="h-empresas"
      class="border-y-2 border-verde-profundo bg-creme-claro px-5 py-[34px] tablet:px-11 tablet:py-[52px]"
    >
      <div class="mx-auto max-w-miolo">
        <p class="rotulo text-verde-profundo">Para empresas</p>
        <h2 id="h-empresas" class="titulo-secao">
          Cuidar de quem faz a empresa <strong class="font-bold">funcionar</strong>
        </h2>
        <p class="mt-2.5 max-w-[56ch]">
          Avaliação dos fatores psicossociais do trabalho (COPSOQ) e ações com equipes.
          <app-placeholder-tag>texto a validar com o Vinicius</app-placeholder-tag>
        </p>
        <ul class="mt-3.5 max-w-[56ch] list-disc space-y-1 pl-5">
          <li>Diagnóstico com questionário validado e devolutiva clara.</li>
          <li>Plano de ação com prioridades e prazos.</li>
          <li>Sigilo das respostas e conformidade com a LGPD.</li>
        </ul>
        <div class="mt-5 flex flex-wrap gap-3">
          <a class="btn btn-primario" href="#contato">Conversar pelo WhatsApp</a>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Empresas {}
