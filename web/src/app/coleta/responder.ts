import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  Injector,
  type OnDestroy,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { Espiral } from '../site/espiral';
import { ColetaApi, erroDaColeta } from './coleta.api';
import type { ColetaPublica, Escala, Respostas } from './tipos';

interface OpcaoTela {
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

/** Mensagens das situações em que não há formulário para responder. */
const INDISPONIVEL: Record<string, { titulo: string; texto: string }> = {
  coleta_nao_encontrada: {
    titulo: 'Link inválido',
    texto: 'Confira se o link foi copiado inteiro ou peça um novo à sua empresa.',
  },
  coleta_encerrada: {
    titulo: 'Esta pesquisa foi encerrada',
    texto: 'O período de respostas terminou. Obrigado pelo interesse em participar.',
  },
  coleta_nao_iniciada: {
    titulo: 'Esta pesquisa ainda não começou',
    texto: 'Volte a abrir este link a partir da data de início informada pela sua empresa.',
  },
};

const ERRO_INESPERADO = {
  titulo: 'Não foi possível abrir a pesquisa',
  texto: 'Verifique sua conexão e recarregue a página em alguns instantes.',
};

function opcoes(escala: Escala | undefined): OpcaoTela[] {
  if (!escala) return [];
  return escala.valores.map((valor, i) => ({ valor, rotulo: escala.rotulos[i] ?? String(valor) }));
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
  private readonly injector = inject(Injector);
  private readonly token = inject(ActivatedRoute).snapshot.paramMap.get('token') ?? '';

  protected readonly estado = signal<Estado>('carregando');
  protected readonly coleta = signal<ColetaPublica | null>(null);
  protected readonly indisponivel = signal(ERRO_INESPERADO);
  protected readonly respostas = signal<Respostas>({});
  /** Perguntas sem resposta apontadas na última tentativa de envio. */
  protected readonly faltando = signal<string[]>([]);
  protected readonly falhaEnvio = signal(false);

  private readonly resumo = viewChild<ElementRef<HTMLElement>>('resumo');
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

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
        opcoes: opcoes(q.escalas[item.escala ?? d.escala]),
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

    this.api.obterQuestionario(this.token).subscribe({
      next: (coleta) => {
        this.coleta.set(coleta);
        this.estado.set('formulario');
      },
      error: (erro: unknown) => {
        this.mostrarIndisponivel(erroDaColeta(erro).codigo);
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
    this.api.enviarRespostas(this.token, this.respostas()).subscribe({
      next: () => {
        this.estado.set('enviado');
        this.focar(this.titulo);
      },
      error: (erro: unknown) => {
        const { codigo, faltando: daApi } = erroDaColeta(erro);
        this.estado.set('formulario');
        if (codigo === 'respostas_incompletas' && daApi.length > 0) {
          this.respostas.update((r) =>
            Object.fromEntries(Object.entries(r).filter(([id]) => !daApi.includes(id))),
          );
          this.marcarFaltando(daApi);
        } else if (codigo in INDISPONIVEL) {
          this.mostrarIndisponivel(codigo);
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

  private mostrarIndisponivel(codigo: string): void {
    this.indisponivel.set(INDISPONIVEL[codigo] ?? ERRO_INESPERADO);
    this.estado.set('indisponivel');
    this.focar(this.titulo);
  }

  private focar(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }
}
