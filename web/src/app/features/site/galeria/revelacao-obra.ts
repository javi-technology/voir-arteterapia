import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { PlaceholderTag } from '../../../shared/placeholder-tag';
import { Traco, carimbar } from './pincel';
import {
  Cobertura,
  LIMIAR_REVELADA,
  type Mancha,
  avancoRolagem,
  gerarManchas,
  progressoRolagem,
} from './revelacao';

const DICA_MOUSE = 'Passe o mouse para revelar.';
const DICA_TOQUE = 'Deslize a página para a pintura aparecer.';
const REVELADA = 'Pintura revelada.';

/**
 * Obra do dia coberta por um véu que a pessoa "raspa" com o mouse (ou rolando a página em
 * telas de toque). Os botões revelam e recomeçam; quem prefere menos movimento já vê a obra.
 */
@Component({
  selector: 'app-revelacao-obra',
  imports: [PlaceholderTag],
  template: `
    <figure class="mt-[22px] max-w-[640px]">
      <div
        #tela
        class="relative aspect-[16/10] overflow-hidden rounded-tela bg-creme-claro shadow-tela"
      >
        <!-- PLACEHOLDER: troque pela foto da obra real (com autorização de uso). -->
        <div
          data-placeholder
          class="obra-placeholder absolute inset-0"
          role="img"
          aria-label="Pintura abstrata em vinho, caramelo, verde e azul (placeholder, obra a definir)"
        ></div>
        <canvas
          #capa
          aria-hidden="true"
          class="absolute inset-0 size-full transition-opacity duration-800"
          [class.cursor-crosshair]="!revelada()"
          [class.opacity-0]="revelada()"
          [class.pointer-events-none]="revelada()"
          (pointermove)="aoMoverPonteiro($event)"
          (pointerleave)="aoSairPonteiro()"
        ></canvas>
      </div>
      <figcaption class="mt-2.5 text-[0.95rem] text-suave">
        <b>Obra do dia</b> ·
        <app-placeholder-tag>obra e autoria a definir, com autorização</app-placeholder-tag>
      </figcaption>
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <span>{{ revelada() ? revelacaoTexto : dica() }}</span>
        <button
          type="button"
          class="botao-contorno"
          [attr.aria-disabled]="revelada()"
          (click)="revelar()"
        >
          Revelar a pintura
        </button>
        <button type="button" class="botao-contorno" (click)="recomecar(true)">Recomeçar</button>
        <output role="status" aria-live="polite" class="sr-only">{{ estado() }}</output>
      </div>
    </figure>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RevelacaoObra {
  protected readonly revelacaoTexto = REVELADA;
  protected readonly revelada = signal(false);
  protected readonly estado = signal('');
  protected readonly dica = signal(DICA_MOUSE);

  private readonly tela = viewChild.required<ElementRef<HTMLElement>>('tela');
  private readonly capa = viewChild.required<ElementRef<HTMLCanvasElement>>('capa');

  private readonly manchas: readonly Mancha[] = gerarManchas();
  private readonly traco = new Traco();
  private cobertura = new Cobertura();
  private desenhadas = 0;
  private progresso = 0;
  /** Depois de "Recomeçar" no toque: último topo da obra, para pintar pela distância rolada. */
  private topoAnterior?: number;
  private largura = 1;
  private altura = 1;
  private modoToque = false;
  private menosMovimento = false;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.modoToque = !consultar('(hover: hover) and (pointer: fine)');
      this.menosMovimento = consultar('(prefers-reduced-motion: reduce)');
      this.recomecar();

      const aoRolar = (): void => {
        this.revelarPelaRolagem();
      };
      window.addEventListener('scroll', aoRolar, { passive: true });

      const observador =
        typeof ResizeObserver === 'undefined'
          ? undefined
          : new ResizeObserver(() => {
              if (Math.abs(this.medir().largura - this.largura) > 4) this.recomecar();
            });
      observador?.observe(this.tela().nativeElement);

      destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', aoRolar);
        observador?.disconnect();
      });
    });
  }

  revelar(): void {
    // aria-disabled (e não disabled) para o foco do teclado continuar no botão.
    if (this.revelada()) return;
    this.traco.levantar();
    this.pintarAte(1);
    this.concluir();
  }

  /**
   * Cobre a obra de novo. `porAcaoDoUsuario` distingue o botão da montagem e do redimensionamento:
   * só a ação do usuário anuncia "Pintura revelada." no status ao vivo.
   */
  recomecar(porAcaoDoUsuario = false): void {
    const { largura, altura } = this.medir();
    this.largura = largura;
    this.altura = altura;
    const canvas = this.capa().nativeElement;
    canvas.width = largura;
    canvas.height = altura;

    this.cobertura = new Cobertura();
    this.traco.levantar();
    this.desenhadas = 0;
    this.progresso = 0;
    this.topoAnterior = porAcaoDoUsuario
      ? this.tela().nativeElement.getBoundingClientRect().top
      : undefined;
    this.revelada.set(false);
    this.estado.set('');
    this.dica.set(this.modoToque ? DICA_TOQUE : DICA_MOUSE);
    this.cobrir();

    if (this.menosMovimento) {
      this.concluir(porAcaoDoUsuario);
      return;
    }
    if (this.modoToque) {
      this.revelarPelaRolagem();
      if (!porAcaoDoUsuario) this.estado.set('');
    }
  }

  protected aoMoverPonteiro(evento: PointerEvent): void {
    if (this.revelada() || this.modoToque || evento.pointerType === 'touch') return;
    const caixa = this.capa().nativeElement.getBoundingClientRect();
    if (!caixa.width || !caixa.height) return;
    this.raspar({
      x: (evento.clientX - caixa.left) / caixa.width,
      y: (evento.clientY - caixa.top) / caixa.height,
      r: 0.075,
    });
  }

  protected aoSairPonteiro(): void {
    if (!this.modoToque) this.traco.levantar();
  }

  private revelarPelaRolagem(): void {
    if (!this.modoToque || this.revelada()) return;
    const { top: topo, height: altura } = this.tela().nativeElement.getBoundingClientRect();
    if (!altura) return;
    const alturaJanela = window.innerHeight || 800;
    const naTela = topo < alturaJanela && topo + altura > 0;
    if (this.topoAnterior !== undefined) {
      // Pela posição, a obra já alta na tela seria revelada de novo na hora.
      if (naTela) this.progresso += avancoRolagem(topo - this.topoAnterior, alturaJanela);
      this.topoAnterior = topo;
    } else if (topo < alturaJanela) {
      this.progresso = Math.max(this.progresso, progressoRolagem(topo, alturaJanela));
    }
    this.pintarAte(this.progresso);
  }

  private pintarAte(fracao: number): void {
    const alvo = Math.ceil(Math.min(1, fracao) * this.manchas.length);
    while (this.desenhadas < alvo) {
      const mancha = this.manchas[this.desenhadas++];
      if (mancha) this.raspar(mancha);
    }
  }

  /** Leva o pincel até a mancha, revelando também o caminho desde o ponto anterior. */
  private raspar(m: Mancha): void {
    const ctx = this.contexto();
    const carimbos = this.traco.avancar({
      x: m.x * this.largura,
      y: m.y * this.altura,
      raio: m.r * this.largura,
    });
    for (const c of carimbos) {
      if (ctx) carimbar(ctx, c);
      this.cobertura.marcar(
        c.x / this.largura,
        c.y / this.altura,
        c.raio / this.largura,
        this.largura / this.altura,
      );
    }
    if (this.cobertura.fracao > LIMIAR_REVELADA) this.concluir();
  }

  /** Pinta o véu com as cores de token (lidas das variáveis CSS do @theme). */
  private cobrir(): void {
    const ctx = this.contexto();
    if (!ctx) return;
    const estilo = getComputedStyle(document.documentElement);
    const token = (nome: string): string => estilo.getPropertyValue(`--color-${nome}`).trim();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const gradiente = ctx.createLinearGradient(0, 0, this.largura, this.altura);
    gradiente.addColorStop(0, token('veu'));
    gradiente.addColorStop(1, token('veu-escuro'));
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, this.largura, this.altura);

    ctx.globalAlpha = 0.16;
    ctx.fillStyle = token('suave');
    ctx.font = `700 ${String(Math.round(this.largura * 0.045))}px ${estilo.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('Obra do dia', this.largura / 2, this.altura / 2);
    ctx.globalAlpha = 1;
  }

  private concluir(anunciar = true): void {
    if (this.revelada()) return;
    this.revelada.set(true);
    if (anunciar) this.estado.set(REVELADA);
  }

  private contexto(): CanvasRenderingContext2D | null {
    return this.capa().nativeElement.getContext('2d');
  }

  private medir(): { largura: number; altura: number } {
    const escala = window.devicePixelRatio > 1 ? 2 : 1;
    const tela = this.tela().nativeElement;
    return {
      largura: Math.max(1, Math.round(tela.clientWidth * escala)),
      altura: Math.max(1, Math.round(tela.clientHeight * escala)),
    };
  }
}

function consultar(query: string): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}
