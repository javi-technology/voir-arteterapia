import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PainelLinkColeta } from '../../coleta/painel-link';
import { Carga } from './carga';
import { EmpresasApi, type StatusProjeto } from './empresas.api';
import { dataBR, diaDoInstante, mensagemDeErro } from './formatos';
import { AvisoCarga, SeloStatus } from './ui';

/**
 * Detalhe do projeto. Admin (`/sistema/admin/empresas/:empresaId/projetos/:projetoId`) vê as
 * ações de ciclo; empresa (`/sistema/empresa/projetos/:projetoId`, `data.area = 'empresa'`) só lê.
 */
@Component({
  selector: 'app-projeto-detalhe',
  imports: [RouterLink, SeloStatus, AvisoCarga, PainelLinkColeta],
  template: `
    <div class="max-w-4xl">
      <a class="inline-flex min-h-11 items-center text-verde-texto underline" [routerLink]="voltar">
        {{ ehAdmin ? '← Voltar para a empresa' : '← Seus projetos' }}
      </a>
      <p role="status" class="sr-only">{{ aviso() }}</p>

      @if (projeto(); as p) {
        <span class="rotulo mt-4 text-verde-texto">Projeto</span>
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="titulo-secao m-0 text-tinta">{{ p.nome }}</h1>
          <app-selo-status
            [ativo]="p.status === 'ativo'"
            rotuloAtivo="Ativo"
            rotuloEncerrado="Encerrado"
          />
        </div>

        <div class="mt-6 flex flex-col gap-4 rounded-folha bg-branco p-5 shadow-tela tablet:p-6">
          <dl class="m-0 grid gap-3 tablet:grid-cols-2">
            <div>
              <dt class="text-sm font-bold text-suave">Período de coleta</dt>
              <dd class="m-0">{{ data(p.inicioColeta) }} a {{ data(p.fimColeta) }}</dd>
            </div>
            <div>
              <dt class="text-sm font-bold text-suave">Criado em</dt>
              <dd class="m-0">{{ dia(p.criadoEm) }}</dd>
            </div>
          </dl>

          <!-- Issue #5: relatório COPSOQ do projeto (resultados agregados e anônimos). -->
          <div>
            <a class="btn btn-primario" [routerLink]="[rotaProjeto, 'relatorio']">
              Ver relatório
            </a>
          </div>

          @if (ehAdmin) {
            <div class="flex flex-wrap gap-3">
              <a
                class="btn btn-secundario text-verde-texto"
                [routerLink]="[voltar, 'projetos', p.id, 'editar']"
              >
                Editar projeto
              </a>
              @if (p.status === 'encerrado') {
                <button
                  type="button"
                  class="btn btn-primario"
                  [disabled]="alterando()"
                  (click)="definirStatus('ativo')"
                >
                  Reabrir projeto
                </button>
              } @else if (!confirmando()) {
                <button
                  type="button"
                  class="btn btn-secundario text-vinho"
                  aria-describedby="efeito-encerrar-projeto"
                  (click)="pedirConfirmacao()"
                >
                  Encerrar projeto
                </button>
              }
            </div>
            @if (p.status === 'ativo' && !confirmando()) {
              <p id="efeito-encerrar-projeto" class="m-0 text-sm text-suave">
                Encerrar projeto: encerra o projeto e a coleta; ninguém mais responde.
              </p>
            }
            @if (p.status === 'ativo' && confirmando()) {
              <div class="flex flex-col gap-3 rounded-xl border-2 border-vinho p-4">
                <p #confirmacao tabindex="-1" class="m-0">
                  Encerrar {{ p.nome }}? A coleta também é encerrada: ninguém mais responde. O
                  projeto continua visível para a empresa, só para consulta. Você pode reabrir
                  depois.
                </p>
                <div class="flex flex-wrap gap-3">
                  <button
                    type="button"
                    class="btn btn-primario"
                    [disabled]="alterando()"
                    (click)="definirStatus('encerrado')"
                  >
                    Confirmar encerramento
                  </button>
                  <button type="button" class="btn btn-secundario" (click)="confirmando.set(false)">
                    Cancelar
                  </button>
                </div>
              </div>
            }
            @if (erroAcao(); as mensagem) {
              <p role="alert" class="m-0 font-bold text-vinho">{{ mensagem }}</p>
            }
          }
        </div>

        <!-- Issue #4: link de coleta. Recriado quando o status muda, para recarregar a situação. -->
        @for (status of [p.status]; track status) {
          <app-painel-link-coleta
            class="mt-6 block"
            [modo]="ehAdmin ? 'admin' : 'empresa'"
            [empresaId]="empresaId"
            [projetoId]="projetoId"
          />
        }
      } @else {
        <div class="mt-4">
          <app-aviso-carga
            textoCarregando="Carregando projeto…"
            [erro]="erroCarga()"
            (tentarDeNovo)="carga.carregar()"
          />
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjetoDetalhe {
  private readonly api = inject(EmpresasApi);
  private readonly injector = inject(Injector);
  private readonly rota = inject(ActivatedRoute).snapshot;
  protected readonly ehAdmin = this.rota.data['area'] !== 'empresa';
  protected readonly empresaId = this.rota.paramMap.get('empresaId') ?? '';
  protected readonly projetoId = this.rota.paramMap.get('projetoId') ?? '';
  protected readonly voltar = this.ehAdmin
    ? `/sistema/admin/empresas/${this.empresaId}`
    : '/sistema/empresa';
  protected readonly rotaProjeto = this.ehAdmin
    ? `/sistema/admin/empresas/${this.empresaId}/projetos/${this.projetoId}`
    : `/sistema/empresa/projetos/${this.projetoId}`;

  protected readonly carga = new Carga(() =>
    this.ehAdmin
      ? this.api.obterProjeto(this.empresaId, this.projetoId)
      : this.api.meuProjeto(this.projetoId),
  );
  protected readonly confirmando = signal(false);
  protected readonly alterando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erroAcao = signal<string | null>(null);
  private readonly confirmacao = viewChild<ElementRef<HTMLElement>>('confirmacao');

  protected readonly projeto = computed(() => {
    const e = this.carga.estado();
    return e.tipo === 'ok' ? e.valor : null;
  });
  protected readonly data = dataBR;
  protected readonly dia = diaDoInstante;

  constructor() {
    this.carga.carregar();
  }

  protected erroCarga(): string | null {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  }

  protected pedirConfirmacao(): void {
    this.confirmando.set(true);
    afterNextRender(() => this.confirmacao()?.nativeElement.focus(), { injector: this.injector });
  }

  protected definirStatus(status: StatusProjeto): void {
    this.alterando.set(true);
    this.erroAcao.set(null);
    this.api.alterarProjeto(this.empresaId, this.projetoId, { status }).subscribe({
      next: (projeto) => {
        this.alterando.set(false);
        this.confirmando.set(false);
        this.carga.definir(projeto);
        this.aviso.set(status === 'ativo' ? 'Projeto reaberto.' : 'Projeto encerrado.');
      },
      error: (erro: unknown) => {
        this.alterando.set(false);
        this.erroAcao.set(mensagemDeErro(erro));
      },
    });
  }
}
