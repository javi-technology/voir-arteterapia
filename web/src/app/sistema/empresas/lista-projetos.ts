import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Projeto } from './empresas.api';
import { dataBR } from './formatos';
import { SeloStatus } from './ui';

/** Lista de projetos (admin e empresa); `base` é o caminho onde fica `/:projetoId`. */
@Component({
  selector: 'app-lista-projetos',
  imports: [RouterLink, SeloStatus],
  template: `
    @if (projetos().length === 0) {
      <p class="m-0 rounded-folha bg-creme-claro p-6">{{ textoVazio() }}</p>
    } @else {
      <ul class="m-0 grid list-none gap-3 p-0 tablet:grid-cols-2">
        @for (p of projetos(); track p.id) {
          <li class="flex flex-col gap-1.5 rounded-folha bg-branco p-5 shadow-tela">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <a
                class="text-lg font-bold text-verde-texto underline underline-offset-4"
                [routerLink]="[base(), p.id]"
                >{{ p.nome }}</a
              >
              <app-selo-status
                [ativo]="p.status === 'ativo'"
                rotuloAtivo="Ativo"
                rotuloEncerrado="Encerrado"
              />
            </div>
            <p class="m-0 text-sm text-suave">
              Coleta: {{ dataBR(p.inicioColeta) }} a {{ dataBR(p.fimColeta) }}
            </p>
          </li>
        }
      </ul>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListaProjetos {
  readonly projetos = input.required<Projeto[]>();
  readonly base = input.required<string>();
  readonly textoVazio = input('Nenhum projeto ainda.');
  protected readonly dataBR = dataBR;
}
