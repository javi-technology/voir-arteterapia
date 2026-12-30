import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Projeto } from './empresas.api';
import { dataBR, motivoEncerramentoTexto, rotuloSituacao } from './formatos';
import { SeloSituacao } from './ui';

/** Lista de projetos (admin e empresa); `base` é o caminho onde fica `/:projetoId`. */
@Component({
  selector: 'app-lista-projetos',
  imports: [RouterLink, SeloSituacao],
  template: `
    @if (projetos().length === 0) {
      <p class="m-0 rounded-folha bg-creme-claro p-6">{{ textoVazio() }}</p>
    } @else {
      <ul class="m-0 grid list-none gap-3 p-0 tablet:grid-cols-2">
        @for (p of projetos(); track p.id) {
          <li class="flex flex-col items-start gap-2 rounded-folha bg-branco p-5 shadow-tela">
            <a
              class="text-lg font-bold text-verde-texto underline underline-offset-4"
              [routerLink]="[base(), p.id]"
              [attr.aria-label]="p.nome + ', ' + situacaoMinuscula(p)"
              >{{ p.nome }}</a
            >
            <app-selo-situacao [situacao]="p.situacao" />
            <p class="m-0 text-sm text-suave">
              Coleta: {{ dataBR(p.inicioColeta) }} a {{ dataBR(p.fimColeta) }}
            </p>
            @if (motivo(p); as m) {
              <p class="m-0 text-sm text-suave">{{ m }}</p>
            }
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
  protected readonly motivo = motivoEncerramentoTexto;
  protected situacaoMinuscula(p: Projeto): string {
    return rotuloSituacao(p.situacao).toLowerCase();
  }
}
