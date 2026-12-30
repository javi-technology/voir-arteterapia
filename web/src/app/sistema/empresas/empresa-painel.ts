import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Carga } from './carga';
import { EmpresasApi } from './empresas.api';
import { ListaProjetos } from './lista-projetos';
import { AvisoCarga } from './ui';

/** `/sistema/empresa`: a empresa vê só os próprios dados e projetos (só leitura). */
@Component({
  selector: 'app-empresa-painel',
  imports: [AvisoCarga, ListaProjetos],
  template: `
    <div class="conteiner py-8 tablet:py-12">
      @if (empresa(); as e) {
        <p class="m-0 text-suave">Área da empresa</p>
        <h1 class="m-0 mt-1 text-4xl text-verde-profundo">{{ e.nomeFantasia }}</h1>
        @if (!e.ativa) {
          <p class="mt-4 rounded-folha border-2 border-caramelo-escuro bg-creme-claro p-4">
            Esta empresa está encerrada no sistema. Os projetos seguem disponíveis só para consulta.
          </p>
        }

        <section aria-labelledby="titulo-seus-projetos" class="mt-8 flex flex-col gap-4">
          <h2 id="titulo-seus-projetos" class="m-0 text-2xl text-verde-profundo">Seus projetos</h2>
          @switch (projetos.estado().tipo) {
            @case ('ok') {
              <app-lista-projetos
                [projetos]="listaProjetos()"
                base="/sistema/empresa/projetos"
                textoVazio="Nenhum projeto ainda. A equipe da Voir prepara os projetos com vocês."
              />
            }
            @default {
              <app-aviso-carga
                textoCarregando="Carregando projetos…"
                [erro]="erroProjetos()"
                (tentarDeNovo)="projetos.carregar()"
              />
            }
          }
        </section>
      } @else {
        <app-aviso-carga
          textoCarregando="Carregando…"
          [erro]="erroEmpresa()"
          (tentarDeNovo)="recarregar()"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpresaPainel {
  private readonly api = inject(EmpresasApi);
  protected readonly carga = new Carga(() => this.api.minhaEmpresa());
  protected readonly projetos = new Carga(() => this.api.meusProjetos());

  protected readonly empresa = computed(() => {
    const e = this.carga.estado();
    return e.tipo === 'ok' ? e.valor : null;
  });
  protected readonly erroEmpresa = computed(() => {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  });
  protected readonly listaProjetos = computed(() => {
    const e = this.projetos.estado();
    return e.tipo === 'ok' ? e.valor : [];
  });
  protected readonly erroProjetos = computed(() => {
    const e = this.projetos.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  });

  constructor() {
    this.recarregar();
  }

  protected recarregar(): void {
    this.carga.carregar();
    this.projetos.carregar();
  }
}
