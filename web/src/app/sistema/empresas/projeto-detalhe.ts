import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PainelLinkColeta } from '../../coleta/painel-link';
import { Carga } from './carga';
import { EmpresasApi, type StatusProjeto } from './empresas.api';
import { dataBR, diaDoInstante, mensagemDeErro, motivoEncerramentoTexto } from './formatos';
import { ConfirmacaoEncerrar } from './confirmacao-encerrar';
import { aoMudarParametros, avisoDaNavegacao, tituloDaAba } from './pagina';
import { AvisoCarga, SeloSituacao } from './ui';

/**
 * Detalhe do projeto. Admin (`/sistema/admin/empresas/:empresaId/projetos/:projetoId`) vê as
 * ações de ciclo; empresa (`/sistema/empresa/projetos/:projetoId`, `data.area = 'empresa'`) só lê.
 */
@Component({
  selector: 'app-projeto-detalhe',
  imports: [RouterLink, SeloSituacao, AvisoCarga, ConfirmacaoEncerrar, PainelLinkColeta],
  template: `
    <div class="max-w-4xl">
      <a
        class="inline-flex min-h-11 items-center text-verde-texto underline"
        [routerLink]="voltar()"
      >
        {{ ehAdmin ? '← Voltar para a empresa' : '← Seus projetos' }}
      </a>
      <p role="status" class="sr-only">{{ aviso() }}</p>

      @if (projeto(); as p) {
        <span class="rotulo mt-4 text-verde-texto">Projeto</span>
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="titulo-secao m-0 text-tinta">{{ p.nome }}</h1>
          <app-selo-situacao [situacao]="p.situacao" />
        </div>

        <div class="mt-6 flex flex-col gap-4 rounded-folha bg-branco p-5 shadow-tela tablet:p-6">
          @if (motivo(p); as m) {
            <p class="m-0 font-bold text-tinta">{{ m }}</p>
          }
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
            <a class="btn btn-primario" [routerLink]="[rotaProjeto(), 'relatorio']">
              Ver relatório
            </a>
          </div>

          @if (ehAdmin) {
            <div class="flex flex-wrap gap-3">
              <!-- Empresa encerrada: só leitura (decidido pelo Vinicius); editar e reabrir dariam 409. -->
              @if (p.empresaAtiva) {
                <a
                  #linkEditar
                  class="btn btn-secundario text-verde-texto"
                  [routerLink]="[voltar(), 'projetos', p.id, 'editar']"
                >
                  Editar projeto
                </a>
              }
              @if (p.status === 'encerrado') {
                @if (p.empresaAtiva) {
                  <button
                    #botaoReabrir
                    type="button"
                    class="btn btn-primario"
                    [disabled]="alterando()"
                    (click)="definirStatus('ativo')"
                  >
                    Reabrir projeto
                  </button>
                }
              } @else if (p.motivoEncerramento === 'prazo') {
                <!-- Encerrado por prazo: encerrar à mão não muda nada; o caminho é o período. -->
              } @else if (!confirmando()) {
                <button
                  #botaoEncerrar
                  type="button"
                  class="btn btn-secundario text-vinho"
                  aria-describedby="efeito-encerrar-projeto"
                  [disabled]="alterando()"
                  (click)="confirmando.set(true)"
                >
                  Encerrar projeto
                </button>
              }
            </div>
            @if (p.status === 'ativo' && p.motivoEncerramento !== 'prazo' && !confirmando()) {
              <p id="efeito-encerrar-projeto" class="m-0 text-sm text-suave">
                Encerrar projeto: encerra o projeto e a coleta; ninguém mais responde.
              </p>
            }
            @if (!p.empresaAtiva) {
              <p #orientacaoReativar tabindex="-1" class="m-0 text-suave">
                <!-- Ateliê: o botão "Reativar empresa" fica na página da empresa. -->
                <a class="text-verde-texto underline" [routerLink]="voltar()">Reative a empresa</a>
                para editar o projeto ou retomar a coleta.
              </p>
            } @else if (p.status === 'ativo' && p.motivoEncerramento === 'prazo') {
              <p class="m-0 text-suave">Para retomar a coleta, edite o período.</p>
            }
            @if (p.status === 'ativo' && p.motivoEncerramento !== 'prazo' && confirmando()) {
              <app-confirmacao-encerrar
                [pergunta]="
                  'Encerrar ' +
                  p.nome +
                  '? A coleta também é encerrada: ninguém mais responde. Você pode reabrir depois.'
                "
                [ocupado]="alterando()"
                (confirmar)="definirStatus('encerrado')"
                (cancelar)="cancelar()"
              />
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
            [empresaId]="empresaId()"
            [projetoId]="projetoId()"
            [empresaAtiva]="p.empresaAtiva"
            [situacaoProjeto]="p.situacao"
            [motivoEncerramento]="p.motivoEncerramento"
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
  private readonly destroyRef = inject(DestroyRef);
  protected readonly ehAdmin = inject(ActivatedRoute).snapshot.data['area'] !== 'empresa';
  protected readonly empresaId = signal('');
  protected readonly projetoId = signal('');
  protected readonly voltar = computed(() =>
    this.ehAdmin ? `/sistema/admin/empresas/${this.empresaId()}` : '/sistema/empresa',
  );
  protected readonly rotaProjeto = computed(() =>
    this.ehAdmin
      ? `/sistema/admin/empresas/${this.empresaId()}/projetos/${this.projetoId()}`
      : `/sistema/empresa/projetos/${this.projetoId()}`,
  );

  private readonly titulo = tituloDaAba();
  protected readonly carga = new Carga(
    () =>
      this.ehAdmin
        ? this.api.obterProjeto(this.empresaId(), this.projetoId())
        : this.api.meuProjeto(this.projetoId()),
    (p) => {
      this.titulo(p.nome);
    },
  );
  protected readonly confirmando = signal(false);
  protected readonly alterando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erroAcao = signal<string | null>(null);
  private readonly botaoEncerrar = viewChild<ElementRef<HTMLButtonElement>>('botaoEncerrar');
  private readonly botaoReabrir = viewChild<ElementRef<HTMLButtonElement>>('botaoReabrir');
  private readonly linkEditar = viewChild<ElementRef<HTMLAnchorElement>>('linkEditar');
  private readonly orientacaoReativar =
    viewChild<ElementRef<HTMLParagraphElement>>('orientacaoReativar');

  protected readonly projeto = computed(() => {
    const e = this.carga.estado();
    return e.tipo === 'ok' ? e.valor : null;
  });
  protected readonly data = dataBR;
  protected readonly dia = diaDoInstante;
  protected readonly motivo = motivoEncerramentoTexto;

  constructor() {
    aoMudarParametros((params) => {
      this.empresaId.set(params.get('empresaId') ?? '');
      this.projetoId.set(params.get('projetoId') ?? '');
      this.confirmando.set(false);
      this.alterando.set(false);
      this.erroAcao.set(null);
      this.carga.carregar();
    });
    avisoDaNavegacao(this.aviso);
  }

  protected erroCarga(): string | null {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  }

  /** Fecha a confirmação e devolve o foco ao botão que a abriu. */
  protected cancelar(): void {
    this.confirmando.set(false);
    this.focarDepois(() => this.botaoEncerrar());
  }

  private focarDepois(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected definirStatus(status: StatusProjeto): void {
    if (this.alterando()) return;
    this.alterando.set(true);
    this.erroAcao.set(null);
    this.api
      .alterarProjeto(this.empresaId(), this.projetoId(), { status })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (projeto) => {
          this.alterando.set(false);
          this.confirmando.set(false);
          this.carga.definir(projeto);
          const venceu = status === 'ativo' && projeto.motivoEncerramento === 'prazo';
          this.aviso.set(
            venceu
              ? `Projeto reaberto, mas a coleta terminou em ${dataBR(projeto.fimColeta)}. Para retomar a coleta, edite o período.`
              : status === 'ativo'
                ? 'Projeto reaberto.'
                : 'Projeto encerrado.',
          );
          // O botão clicado some: o foco vai para a ação que toma o lugar dele.
          // Empresa encerrada: sem Reabrir, o foco vai para a orientação de reativar.
          this.focarDepois(() =>
            venceu
              ? this.linkEditar()
              : status === 'ativo'
                ? this.botaoEncerrar()
                : (this.botaoReabrir() ?? this.orientacaoReativar()),
          );
        },
        error: (erro: unknown) => {
          this.alterando.set(false);
          this.erroAcao.set(mensagemDeErro(erro));
        },
      });
  }
}
