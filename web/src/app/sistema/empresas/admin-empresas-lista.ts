import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Carga } from './carga';
import { EmpresasApi } from './empresas.api';
import { AvisoCarga, SeloStatus } from './ui';

/** `/sistema/admin/empresas`: todas as empresas clientes. */
@Component({
  selector: 'app-admin-empresas-lista',
  imports: [RouterLink, SeloStatus, AvisoCarga],
  template: `
    <div>
      <span class="rotulo text-verde-texto">Equipe Voir</span>
      <div class="flex flex-wrap items-end justify-between gap-4">
        <h1 class="titulo-secao m-0 text-tinta">Empresas clientes</h1>
        @if (!vazio()) {
          <a class="btn btn-primario" routerLink="/sistema/admin/empresas/nova"
            >Cadastrar empresa</a
          >
        }
      </div>

      @switch (carga.estado().tipo) {
        @case ('ok') {
          <p role="status" class="mt-3 text-suave">{{ resumo() }}</p>
          @if (empresas().length === 0) {
            <div class="mt-6 flex flex-col items-start gap-4 rounded-folha bg-creme-claro p-6">
              <p class="m-0">Ainda não há empresas. Cadastre a primeira.</p>
              <a class="btn btn-primario" routerLink="/sistema/admin/empresas/nova"
                >Cadastrar empresa</a
              >
            </div>
          } @else {
            <ul class="mt-6 grid list-none gap-4 p-0 tablet:grid-cols-2 desktop:grid-cols-3">
              @for (e of empresas(); track e.id) {
                <li class="flex flex-col items-start gap-2 rounded-folha bg-branco p-5 shadow-tela">
                  <a
                    class="text-xl font-bold text-verde-texto underline underline-offset-4"
                    [routerLink]="['/sistema/admin/empresas', e.id]"
                    [attr.aria-label]="e.nomeFantasia + (e.ativa ? ', ativa' : ', encerrada')"
                    >{{ e.nomeFantasia }}</a
                  >
                  <app-selo-status [ativo]="e.ativa" />
                  <p class="m-0 text-suave">{{ e.razaoSocial }}</p>
                  <p class="m-0 text-sm">Contato: {{ e.contatoNome }}</p>
                </li>
              }
            </ul>
          }
        }
        @default {
          <div class="mt-6">
            <app-aviso-carga
              textoCarregando="Carregando empresas…"
              [erro]="erro()"
              (tentarDeNovo)="carga.carregar()"
            />
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEmpresasLista {
  private readonly api = inject(EmpresasApi);
  protected readonly carga = new Carga(() => this.api.listarEmpresas());

  /** Ativas primeiro; dentro de cada grupo, ordem alfabética. */
  protected readonly empresas = computed(() => {
    const e = this.carga.estado();
    const lista = e.tipo === 'ok' ? e.valor : [];
    return [...lista].sort(
      (a, b) =>
        Number(b.ativa) - Number(a.ativa) ||
        a.nomeFantasia.localeCompare(b.nomeFantasia, 'pt-BR', { sensitivity: 'base' }),
    );
  });
  protected readonly vazio = computed(
    () => this.carga.estado().tipo === 'ok' && this.empresas().length === 0,
  );
  protected readonly erro = computed(() => {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  });
  protected readonly resumo = computed(() => {
    const total = this.empresas().length;
    const ativas = this.empresas().filter((e) => e.ativa).length;
    return `${String(total)} ${total === 1 ? 'empresa' : 'empresas'}, ${String(ativas)} ${ativas === 1 ? 'ativa' : 'ativas'}`;
  });

  constructor() {
    this.carga.carregar();
  }
}
