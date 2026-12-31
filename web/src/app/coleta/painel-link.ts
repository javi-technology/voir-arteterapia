import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  type ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { Observable, Subscription } from 'rxjs';
import { ColetaApi, erroDaColeta } from './coleta.api';
import type { MotivoEncerramento, SituacaoProjeto } from '../sistema/empresas/empresas.api';
import type { LinkColeta, SituacaoColeta } from './tipos';

const SITUACAO: Record<SituacaoColeta, string> = {
  aberta: 'Recebendo respostas',
  sem_link: 'Link ainda não gerado',
  fechada: 'Coleta fechada',
  nao_iniciada: 'Link pronto, aguardando o início do período de coleta',
  encerrada: 'Coleta encerrada (fim do período ou projeto encerrado)',
  empresa_inativa: 'Empresa inativa: a coleta não recebe respostas',
};

const ERRO_ACAO: Record<string, string> = {
  projeto_encerrado: 'Não dá para abrir a coleta: o projeto está encerrado.',
  empresa_inativa: 'Não dá para abrir a coleta: a empresa está inativa.',
  sem_link: 'Este projeto ainda não tem link de coleta.',
};

/** Por que o admin não pode gerar nem reabrir o link agora (texto alinhado com a #3). */
interface MotivoSemAcoes {
  /** Começa com o link "Reative a empresa" (para a página da empresa). */
  reativar: boolean;
  texto: string;
}

let proximoId = 0;

/**
 * Link de coleta de um projeto. Admin gera, encerra (com confirmação) e reabre; a empresa só vê
 * e copia o link para distribuir aos participantes.
 */
@Component({
  selector: 'app-painel-link-coleta',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './painel-link.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelLinkColeta {
  readonly modo = input.required<'admin' | 'empresa'>();
  readonly projetoId = input.required<string>();
  readonly empresaId = input('');
  /** Contexto do projeto (#3): sem ele, o painel supõe empresa ativa e projeto aberto. */
  readonly empresaAtiva = input(true);
  readonly situacaoProjeto = input<SituacaoProjeto | null>(null);
  readonly motivoEncerramento = input<MotivoEncerramento | null>(null);

  private readonly api = inject(ColetaApi);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documento = inject(DOCUMENT);
  private readonly origem = this.documento.location.origin;

  protected readonly idCampo = `link-coleta-${String(++proximoId)}`;
  protected readonly link = signal<LinkColeta | null>(null);
  protected readonly carregando = signal(true);
  protected readonly ocupado = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erro = signal('');

  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly url = computed(() => {
    const caminho = this.link()?.caminho;
    return caminho ? `${this.origem}${caminho}` : '';
  });
  /**
   * Ninguém (admin ou empresa) copia um link que não recebe respostas: devolve o motivo em
   * texto, ou null se pode copiar. O contexto do projeto vale mesmo antes de a situação do link
   * refletir a mudança (projeto encerrado ou empresa inativa).
   */
  protected readonly motivoCopiaBloqueada = computed(() => {
    const situacao = this.link()?.situacao;
    if (situacao === 'encerrada' || this.situacaoProjeto() === 'encerrado') {
      return 'A coleta está encerrada; o link não recebe respostas.';
    }
    if (
      situacao === 'empresa_inativa' ||
      !this.empresaAtiva() ||
      this.situacaoProjeto() === 'pausado'
    ) {
      return 'A empresa está inativa; o link não recebe respostas.';
    }
    if (situacao === 'fechada') return 'A coleta está fechada; o link não recebe respostas.';
    return null;
  });
  protected readonly copiaBloqueada = computed(() => this.motivoCopiaBloqueada() !== null);
  /** Empresa inativa ou projeto encerrado: a `api` recusaria gerar ou reabrir (409). */
  protected readonly motivoSemAcoes = computed<MotivoSemAcoes | null>(() => {
    const inativa = !this.empresaAtiva() || this.situacaoProjeto() === 'pausado';
    if (this.situacaoProjeto() === 'encerrado') {
      const passo =
        this.motivoEncerramento() === 'prazo'
          ? 'edite o período do projeto para gerar ou reabrir o link.'
          : 'reabra o projeto para gerar ou reabrir o link.';
      if (inativa) return { reativar: true, texto: ` e ${passo}` };
      return this.motivoEncerramento() === 'prazo'
        ? { reativar: false, texto: `O período de coleta terminou: ${passo}` }
        : { reativar: false, texto: `Projeto encerrado: ${passo}` };
    }
    if (inativa) return { reativar: true, texto: ' para gerar ou reabrir o link de coleta.' };
    return null;
  });
  protected readonly linkEmpresa = computed(() => `/sistema/admin/empresas/${this.empresaId()}`);
  protected readonly podeCompartilhar = typeof navigator.share === 'function';
  protected readonly situacao = computed(() => {
    const link = this.link();
    return link ? SITUACAO[link.situacao] : '';
  });

  /** Ação em curso (gerar, reabrir ou encerrar): uma por vez, cancelada ao trocar de projeto. */
  private acao: Subscription | undefined;

  constructor() {
    // Carrega de novo sempre que o projeto, a empresa ou o modo mudam; cancela o pedido anterior.
    effect((onCleanup) => {
      const modo = this.modo();
      const empresaId = this.empresaId();
      const projetoId = this.projetoId();
      untracked(() => {
        this.cancelarAcao();
        this.link.set(null);
        this.carregando.set(true);
        this.confirmando.set(false);
        this.erro.set('');
        this.aviso.set('');
      });
      const pedido =
        modo === 'admin'
          ? this.api.obterLinkAdmin(empresaId, projetoId)
          : this.api.obterLinkEmpresa(projetoId);
      const carga = pedido.subscribe({
        next: (link) => {
          this.link.set(link);
          this.carregando.set(false);
        },
        error: () => {
          this.erro.set('Não foi possível carregar o link de coleta. Recarregue a página.');
          this.carregando.set(false);
        },
      });
      onCleanup(() => {
        carga.unsubscribe();
      });
    });
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.url());
      this.aviso.set('Link copiado. Agora é só colar na mensagem para os participantes.');
    } catch {
      this.aviso.set(
        'Não foi possível copiar automaticamente: o link está selecionado, copie manualmente.',
      );
      const campo = this.campo()?.nativeElement;
      campo?.focus();
      campo?.select();
    }
  }

  protected async compartilhar(): Promise<void> {
    try {
      await navigator.share({ title: 'Pesquisa', url: this.url() });
    } catch {
      // Cancelado pela pessoa ou indisponível: nada a fazer, o Copiar continua ali.
    }
  }

  protected abrir(): void {
    const gerando = !this.link()?.token;
    this.agir(
      this.api.abrirColeta(this.empresaId(), this.projetoId()),
      gerando ? 'Link gerado.' : 'Coleta reaberta.',
    );
  }

  /** A confirmação fica à vista (com Confirmar desativado) até a api responder. */
  protected encerrar(): void {
    this.agir(this.api.encerrarColeta(this.empresaId(), this.projetoId()), 'Coleta encerrada.', {
      sucesso: 'reabrir',
      falha: 'encerrar',
    });
  }

  private agir(
    pedido: Observable<LinkColeta>,
    sucesso: string,
    foco?: { sucesso: string; falha: string },
  ): void {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set('');
    this.aviso.set('');
    this.acao = pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (link) => {
        this.link.set(link);
        this.ocupado.set(false);
        this.confirmando.set(false);
        this.aviso.set(sucesso);
        if (foco) this.focar(foco.sucesso);
      },
      error: (falha: unknown) => {
        const { codigo } = erroDaColeta(falha);
        this.ocupado.set(false);
        this.confirmando.set(false);
        this.erro.set(this.mensagemDeErro(codigo));
        if (foco) this.focar(foco.falha);
      },
    });
  }

  private mensagemDeErro(codigo: string): string {
    if (codigo === 'projeto_encerrado' && this.motivoEncerramento() === 'prazo') {
      return 'Não dá para abrir a coleta: o período do projeto já terminou.';
    }
    return ERRO_ACAO[codigo] ?? 'Não foi possível concluir. Tente de novo.';
  }

  private cancelarAcao(): void {
    this.acao?.unsubscribe();
    this.acao = undefined;
    this.ocupado.set(false);
  }

  protected pedirConfirmacao(): void {
    this.confirmando.set(true);
    this.focar('confirmar');
  }

  protected cancelarConfirmacao(): void {
    this.confirmando.set(false);
    this.focar('encerrar');
  }

  /**
   * Foca um elemento do painel (`<idCampo>-<sufixo>`) depois de a tela atualizar. Se ele não
   * existir (ex.: Reabrir escondido com o projeto encerrado), vai para o motivo ou o título.
   */
  private focar(sufixo: string): void {
    afterNextRender(
      () => {
        const alvo = [sufixo, 'motivo', 'titulo']
          .map((s) => this.documento.getElementById(`${this.idCampo}-${s}`))
          .find((e) => e !== null);
        alvo?.focus();
      },
      { injector: this.injector },
    );
  }
}
