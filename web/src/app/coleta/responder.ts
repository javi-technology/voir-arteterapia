import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  type ElementRef,
  inject,
  Injector,
  type OnDestroy,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { Espiral } from '../site/compartilhados/espiral';
import { ColetaApi, erroDaColeta, type ErroColeta } from './coleta.api';
import type { ColetaPublica, Escala, Respostas } from './tipos';

interface OpcaoTela {
  /** id do radio: `opcao-<item>-<índice>` (o resumo de erros aponta para o primeiro). */
  id: string;
  valor: number;
  rotulo: string;
}

interface ItemTela {
  id: string;
  numero: number;
  texto: string;
  opcoes: OpcaoTela[];
}

interface DimensaoTela {
  id: string;
  nome: string;
  itens: ItemTela[];
}

type Estado = 'carregando' | 'formulario' | 'enviando' | 'enviado' | 'indisponivel';

interface TelaIndisponivel {
  titulo: string;
  texto: string;
  /** Título da aba (antes de " | Voir arteterapia"). */
  aba: string;
}

/** Mensagens das situações em que não há formulário. Nada identifica a empresa ou o projeto. */
const INDISPONIVEL: Record<string, TelaIndisponivel> = {
  coleta_nao_encontrada: {
    titulo: 'Link inválido',
    texto: 'Confira se o link foi copiado inteiro ou peça um novo à sua empresa.',
    aba: 'Link inválido',
  },
  // Neutro: vale para coleta encerrada à mão, por prazo, com o link fechado ou projeto encerrado.
  coleta_encerrada: {
    titulo: 'Esta pesquisa não está recebendo respostas no momento.',
    texto: 'Se você acha que isso é um engano, fale com quem enviou o link.',
    aba: 'Pesquisa indisponível',
  },
};

const ERRO_INESPERADO: TelaIndisponivel = {
  titulo: 'Não foi possível abrir a pesquisa',
  texto: 'Verifique sua conexão e recarregue a página em alguns instantes.',
  aba: 'Erro ao abrir a pesquisa',
};

/** "2027-03-01" → "01/03/2027". */
function dataBR(dia: string): string {
  const [ano, mes, d] = dia.split('-');
  return `${d ?? ''}/${mes ?? ''}/${ano ?? ''}`;
}

function agendada(inicio: string): TelaIndisponivel {
  return {
    titulo: `Esta pesquisa começa em ${dataBR(inicio)}.`,
    texto: 'Volte a abrir este link a partir dessa data.',
    aba: 'Pesquisa agendada',
  };
}

const SUFIXO_ABA = ' | Voir arteterapia';

function opcoes(item: string, escala: Escala | undefined): OpcaoTela[] {
  if (!escala) return [];
  return escala.valores.map((valor, i) => ({
    id: `opcao-${item}-${String(i)}`,
    valor,
    rotulo: escala.rotulos[i] ?? String(valor),
  }));
}

/**
 * Página pública do questionário (`/responder/:token`), sem login. Anônima: só rádios, nenhum
 * campo de texto, e o corpo enviado é apenas `{ respostas }`.
 */
@Component({
  selector: 'app-responder',
  imports: [Espiral],
  templateUrl: './responder.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Responder implements OnInit, OnDestroy {
  private readonly api = inject(ColetaApi);
  private readonly meta = inject(Meta);
  private readonly titulo = inject(Title);
  private readonly injector = inject(Injector);
  /** Sair da página cancela o pedido em curso (nada de foco ou tela depois de destruída). */
  private readonly destroyRef = inject(DestroyRef);
  private readonly documento = inject(DOCUMENT);
  private readonly token = inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '';

  protected readonly estado = signal<Estado>('carregando');
  protected readonly coleta = signal<ColetaPublica | null>(null);
  protected readonly indisponivel = signal<TelaIndisponivel>(ERRO_INESPERADO);
  protected readonly respostas = signal<Respostas>({});
  /** Perguntas sem resposta apontadas na última tentativa de envio. */
  protected readonly faltando = signal<string[]>([]);
  protected readonly falhaEnvio = signal(false);

  private readonly resumo = viewChild<ElementRef<HTMLElement>>('resumo');
  private readonly cabecalho = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly dimensoes = computed<DimensaoTela[]>(() => {
    const q = this.coleta()?.questionario;
    if (!q) return [];
    let numero = 0;
    return q.dimensoes.map((d) => ({
      id: d.id,
      nome: d.nome,
      itens: d.itens.map((item) => ({
        id: item.id,
        numero: ++numero,
        texto: item.texto,
        opcoes: opcoes(item.id, q.escalas[item.escala ?? d.escala]),
      })),
    }));
  });

  protected readonly itens = computed(() => this.dimensoes().flatMap((d) => d.itens));
  protected readonly respondidas = computed(
    () => this.itens().filter((i) => i.id in this.respostas()).length,
  );
  /** Só as faltantes que continuam sem resposta (o erro some ao responder). */
  protected readonly pendentes = computed(() =>
    this.faltando().filter((id) => !(id in this.respostas())),
  );
  protected readonly itensPendentes = computed(() =>
    this.itens().filter((i) => this.pendentes().includes(i.id)),
  );

  ngOnInit(): void {
    // O token está na URL: não o repasse a outros sites nem deixe a página ser indexada.
    this.meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    this.aba('Carregando pesquisa');

    this.api
      .obterQuestionario(this.token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (coleta) => {
          this.coleta.set(coleta);
          this.estado.set('formulario');
          this.aba('Responder pesquisa');
        },
        error: (erro: unknown) => {
          this.mostrarIndisponivel(erroDaColeta(erro));
        },
      });
  }

  ngOnDestroy(): void {
    this.meta.removeTag('name="robots"');
  }

  protected escolher(item: string, valor: number): void {
    this.respostas.update((r) => ({ ...r, [item]: valor }));
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.estado() !== 'formulario') return;
    this.falhaEnvio.set(false);

    const faltando = this.itens()
      .map((i) => i.id)
      .filter((id) => !(id in this.respostas()));
    if (faltando.length > 0) {
      this.marcarFaltando(faltando);
      return;
    }

    this.estado.set('enviando');
    this.api
      .enviarRespostas(this.token, this.respostas())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.estado.set('enviado');
          this.aba('Respostas enviadas');
          this.focar(this.cabecalho);
        },
        error: (erro: unknown) => {
          const falha = erroDaColeta(erro);
          const { codigo, faltando: daApi } = falha;
          this.estado.set('formulario');
          if (codigo === 'respostas_incompletas' && daApi.length > 0) {
            this.respostas.update((r) =>
              Object.fromEntries(Object.entries(r).filter(([id]) => !daApi.includes(id))),
            );
            this.marcarFaltando(daApi);
          } else if (codigo in INDISPONIVEL || codigo === 'coleta_nao_iniciada') {
            this.mostrarIndisponivel(falha);
          } else {
            this.falhaEnvio.set(true);
            this.focar(this.resumo);
          }
        },
      });
  }

  protected rotuloPendentes(): string {
    const n = this.pendentes().length;
    return n === 1 ? '1 pergunta sem resposta' : `${String(n)} perguntas sem resposta`;
  }

  private marcarFaltando(ids: string[]): void {
    this.faltando.set(ids);
    this.focar(this.resumo);
  }

  /** Link do resumo de erros: leva o foco ao primeiro radio da pergunta. */
  protected irPara(evento: Event, idRadio: string): void {
    const radio = this.documento.getElementById(idRadio);
    if (!radio) return;
    evento.preventDefault();
    radio.focus();
  }

  private aba(nome: string): void {
    this.titulo.setTitle(`${nome}${SUFIXO_ABA}`);
  }

  private mostrarIndisponivel(falha: ErroColeta): void {
    const tela =
      falha.codigo === 'coleta_nao_iniciada' && falha.inicioColeta
        ? agendada(falha.inicioColeta)
        : (INDISPONIVEL[falha.codigo] ?? ERRO_INESPERADO);
    this.indisponivel.set(tela);
    this.aba(tela.aba);
    this.estado.set('indisponivel');
    this.focar(this.cabecalho);
  }

  private focar(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }
}
