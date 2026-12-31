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
import { RouterLink } from '@angular/router';
import { Carga } from './carga';
import { EmpresasApi, type Empresa } from './empresas.api';
import { cnpjFormatado, diaDoInstante, mensagemDeErro } from './formatos';
import { ConfirmacaoEncerrar } from './confirmacao-encerrar';
import { ListaProjetos } from './lista-projetos';
import { aoMudarParametros, avisoDaNavegacao, tituloDaAba } from './pagina';
import { AvisoCarga, SeloStatus } from './ui';

/** `/sistema/admin/empresas/:empresaId`: dados, ciclo (encerrar/reativar) e projetos. */
@Component({
  selector: 'app-admin-empresa-detalhe',
  imports: [RouterLink, SeloStatus, AvisoCarga, ListaProjetos, ConfirmacaoEncerrar],
  template: `
    <div>
      <a
        class="inline-flex min-h-11 items-center text-verde-texto underline"
        routerLink="/sistema/admin/empresas"
      >
        ← Todas as empresas
      </a>
      <p role="status" class="sr-only">{{ aviso() }}</p>

      @if (empresa(); as e) {
        <span class="rotulo mt-4 text-verde-texto">Empresa cliente</span>
        <div class="flex flex-wrap items-center gap-3">
          <h1 class="titulo-secao m-0 text-tinta">{{ e.nomeFantasia }}</h1>
          <app-selo-status [ativo]="e.ativa" />
        </div>

        <div class="mt-6 grid gap-6 desktop:grid-cols-[2fr_3fr]">
          <div class="flex flex-col gap-4 rounded-folha bg-branco p-5 shadow-tela tablet:p-6">
            <h2 class="m-0 text-[1.5rem] text-tinta">Dados da empresa</h2>
            <dl class="m-0 grid gap-3">
              <div>
                <dt class="text-sm font-bold text-suave">Razão social</dt>
                <dd class="m-0">{{ e.razaoSocial }}</dd>
              </div>
              <div>
                <dt class="text-sm font-bold text-suave">CNPJ</dt>
                <dd class="m-0">{{ cnpj(e.cnpj) }}</dd>
              </div>
              <div>
                <dt class="text-sm font-bold text-suave">Contato</dt>
                <dd class="m-0">{{ e.contatoNome }}</dd>
              </div>
              <div>
                <dt class="text-sm font-bold text-suave">E-mail do contato</dt>
                <dd class="m-0 break-all">{{ e.contatoEmail }}</dd>
              </div>
              <div>
                <dt class="text-sm font-bold text-suave">Cadastrada em</dt>
                <dd class="m-0">{{ dia(e.criadaEm) }}</dd>
              </div>
            </dl>

            <div class="flex flex-wrap gap-3">
              <!-- Decidido pelo Vinicius: empresa inativa fica só leitura (só pode ser reativada). -->
              @if (e.ativa) {
                <a
                  class="btn btn-secundario text-verde-texto"
                  [routerLink]="['/sistema/admin/empresas', e.id, 'editar']"
                >
                  Editar dados
                </a>
              }
              @if (!e.ativa) {
                <button
                  #botaoReativar
                  type="button"
                  class="btn btn-primario"
                  [disabled]="alterando()"
                  (click)="definirAtiva(true)"
                >
                  Reativar empresa
                </button>
              } @else if (!confirmando()) {
                <button
                  #botaoEncerrar
                  type="button"
                  class="btn btn-secundario text-vinho"
                  [disabled]="alterando()"
                  (click)="confirmando.set(true)"
                >
                  Encerrar empresa
                </button>
              }
            </div>

            @if (e.ativa && confirmando()) {
              <app-confirmacao-encerrar
                [pergunta]="
                  'Encerrar ' +
                  e.nomeFantasia +
                  '? A empresa continua vendo os próprios projetos, só para consulta, e não recebe projetos novos. Você pode reativar depois.'
                "
                [ocupado]="alterando()"
                (confirmar)="definirAtiva(false)"
                (cancelar)="cancelar()"
              />
            }
            @if (erroAcao(); as mensagem) {
              <p role="alert" class="m-0 font-bold text-vinho">{{ mensagem }}</p>
            }
          </div>

          <section aria-labelledby="titulo-projetos" class="flex flex-col gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 id="titulo-projetos" class="m-0 text-[1.5rem] text-tinta">Projetos</h2>
              @if (e.ativa) {
                <a
                  class="btn btn-primario"
                  [routerLink]="['/sistema/admin/empresas', e.id, 'projetos', 'novo']"
                >
                  Novo projeto
                </a>
              }
            </div>
            @if (!e.ativa) {
              <p class="m-0 text-suave">
                Reative a empresa para editar os dados ou criar, editar e reabrir projetos.
              </p>
            }
            @switch (projetos.estado().tipo) {
              @case ('ok') {
                <app-lista-projetos
                  [projetos]="listaProjetos()"
                  [base]="'/sistema/admin/empresas/' + e.id + '/projetos'"
                  textoVazio="Nenhum projeto ainda. Crie o primeiro para preparar a coleta."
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
        </div>
      } @else {
        <div class="mt-4">
          <app-aviso-carga
            textoCarregando="Carregando empresa…"
            [erro]="erroEmpresa()"
            (tentarDeNovo)="recarregar()"
          />
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminEmpresaDetalhe {
  private readonly api = inject(EmpresasApi);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly empresaId = signal('');

  private readonly titulo = tituloDaAba();
  protected readonly carga = new Carga(
    () => this.api.obterEmpresa(this.empresaId()),
    (e) => {
      this.titulo(e.nomeFantasia);
    },
  );
  protected readonly projetos = new Carga(() => this.api.listarProjetos(this.empresaId()));
  protected readonly confirmando = signal(false);
  protected readonly alterando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erroAcao = signal<string | null>(null);
  private readonly botaoEncerrar = viewChild<ElementRef<HTMLButtonElement>>('botaoEncerrar');
  private readonly botaoReativar = viewChild<ElementRef<HTMLButtonElement>>('botaoReativar');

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
  protected readonly cnpj = cnpjFormatado;
  protected readonly dia = diaDoInstante;

  constructor() {
    aoMudarParametros((params) => {
      this.empresaId.set(params.get('empresaId') ?? '');
      this.confirmando.set(false);
      this.alterando.set(false);
      this.erroAcao.set(null);
      this.recarregar();
    });
    avisoDaNavegacao(this.aviso);
  }

  protected recarregar(): void {
    this.carga.carregar();
    this.projetos.carregar();
  }

  /** Fecha a confirmação e devolve o foco ao botão que a abriu. */
  protected cancelar(): void {
    this.confirmando.set(false);
    this.focarDepois(() => this.botaoEncerrar());
  }

  private focarDepois(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected definirAtiva(ativa: boolean): void {
    if (this.alterando()) return;
    this.alterando.set(true);
    this.erroAcao.set(null);
    this.api
      .alterarEmpresa(this.empresaId(), { ativa })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (empresa: Empresa) => {
          this.alterando.set(false);
          this.confirmando.set(false);
          this.carga.definir(empresa);
          // A situação dos projetos depende da empresa (encerrada pausa a coleta).
          this.projetos.carregar();
          this.aviso.set(ativa ? 'Empresa reativada.' : 'Empresa encerrada.');
          // O botão clicado some: o foco vai para a ação oposta, que toma o lugar dele.
          this.focarDepois(() => (ativa ? this.botaoEncerrar() : this.botaoReativar()));
        },
        error: (erro: unknown) => {
          this.alterando.set(false);
          this.erroAcao.set(mensagemDeErro(erro));
        },
      });
  }
}
