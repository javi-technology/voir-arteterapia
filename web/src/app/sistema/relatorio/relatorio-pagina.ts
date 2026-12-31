import { HttpErrorResponse } from '@angular/common/http';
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
import { Title } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, catchError, map, merge, of, startWith, switchMap, takeUntil } from 'rxjs';
import { Espiral } from '../../site/compartilhados/espiral';
import { RelatorioService } from './relatorio.service';
import type {
  AlvoRelatorio,
  Faixa,
  RelatorioDoProjeto,
  ResultadoDimensao,
} from './relatorio.tipos';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'erro'; status: number }
  | { tipo: 'pronto'; relatorio: RelatorioDoProjeto };

type Ordem = 'questionario' | 'atencao';

/**
 * Ícone (para não depender só da cor) e classes de cada faixa. Os rótulos vêm de
 * `configuracao.rotulosFaixas`, definidos num ponto só na api.
 */
const FAIXAS: Record<
  Faixa,
  { icone: string; barra: string; texto: string; selo: string; peso: number }
> = {
  risco: {
    icone: '▲',
    barra: 'bg-vinho',
    texto: 'text-vinho',
    selo: 'bg-vinho/10 text-vinho',
    peso: 0,
  },
  intermediario: {
    icone: '◆',
    barra: 'bg-caramelo',
    texto: 'text-caramelo-escuro',
    selo: 'bg-caramelo/15 text-caramelo-escuro',
    peso: 1,
  },
  favoravel: {
    icone: '●',
    barra: 'bg-verde',
    texto: 'text-verde-texto',
    selo: 'bg-verde/12 text-verde-texto',
    peso: 2,
  },
};

const ORDEM_RESUMO: Faixa[] = ['favoravel', 'intermediario', 'risco'];

const COLETA_PAUSADA = 'Coleta pausada: empresa encerrada';

/** Etiqueta do cabeçalho por situação (Record exaustivo: nova situação não compila sem texto). */
const ETIQUETAS_COLETA: Record<RelatorioDoProjeto['projeto']['situacao'], string> = {
  agendado: 'Coleta agendada',
  'em-coleta': 'Coleta em andamento',
  encerrado: 'Coleta encerrada',
  pausado: 'Coleta pausada',
};

const MENSAGEM_PDF_GENERICA = 'Não foi possível gerar o PDF. Tente de novo em instantes.';

/** Mensagem da falha do PDF por status da api. */
const MENSAGENS_PDF: Partial<Record<number, string>> = {
  409: 'O relatório não está mais disponível para download. Recarregue a página.',
  403: 'Você não tem acesso a este PDF.',
  404: 'Projeto não encontrado. Confira o endereço.',
};

const FRASE_FAIXAS =
  'As faixas indicam por onde começar a conversa na empresa; não são um diagnóstico de pessoas.';

function numero(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function data(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia ?? ''}/${mes ?? ''}/${ano ?? ''}`;
}

function dataHora(iso: string): string {
  const formato = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return formato.format(new Date(iso)).replace(', ', ' às ');
}

/**
 * Relatório COPSOQ de um projeto (issue #5), para o admin
 * (`/sistema/admin/empresas/:empresaId/projetos/:projetoId/relatorio`) e para a empresa
 * (`/sistema/empresa/projetos/:projetoId/relatorio`). Só mostra dados agregados.
 */
@Component({
  selector: 'app-relatorio-pagina',
  imports: [RouterLink, Espiral],
  template: `
    <div class="text-tinta">
      <section
        aria-labelledby="titulo-relatorio"
        class="escuro relative rounded-tela bg-verde-profundo text-creme-claro shadow-tela"
      >
        <app-espiral
          class="pointer-events-none absolute top-8 right-8 hidden w-36 opacity-[0.16] desktop:block"
        />
        <div class="relative p-6 tablet:p-10">
          <a
            [routerLink]="voltar()"
            class="inline-flex min-h-11 items-center gap-2 text-[0.95rem] text-creme-claro underline underline-offset-4"
            ><span aria-hidden="true">←</span> Voltar ao projeto</a
          >
          <!-- Creme sobre verde-profundo: 7,77:1 (o caramelo dava 3,55:1, abaixo do AA). -->
          <p class="mt-3 text-sm font-bold tracking-[0.1em] text-creme uppercase">
            Relatório COPSOQ II
          </p>
          @if (relatorio(); as r) {
            <h1 id="titulo-relatorio" class="mt-1 text-[2rem] break-words tablet:text-[2.75rem]">
              {{ r.projeto.nome }}
            </h1>
            <p class="mt-1 text-lg text-creme">{{ r.empresa.nomeFantasia }}</p>
            <ul class="mt-5 flex flex-wrap gap-2 text-[0.95rem]" aria-label="Dados do projeto">
              <li class="rounded-full bg-creme-claro/12 px-3.5 py-1.5">
                <span class="sr-only">Período de coleta: </span>
                {{ periodo() }}
              </li>
              <li class="rounded-full bg-creme-claro/12 px-3.5 py-1.5">
                {{ respondentes() }}
              </li>
              <li
                class="rounded-full px-3.5 py-1.5"
                [class]="
                  r.projeto.situacao === 'encerrado'
                    ? 'bg-creme-claro/12 text-creme-claro'
                    : 'bg-caramelo text-tinta'
                "
              >
                {{ etiquetaColeta() }}
              </li>
            </ul>
          } @else {
            <h1 id="titulo-relatorio" class="mt-1 text-[2rem] tablet:text-[2.75rem]">
              Relatório do projeto
            </h1>
          }
        </div>
      </section>

      <div class="mt-8">
        @switch (estado().tipo) {
          @case ('carregando') {
            <div role="status" aria-busy="true" class="grid gap-4">
              <span class="sr-only">Carregando relatório…</span>
              <div class="grid grid-cols-3 gap-3" aria-hidden="true">
                @for (i of [1, 2, 3]; track i) {
                  <div class="h-24 animate-pulse rounded-folha bg-branco/70"></div>
                }
              </div>
              <div class="h-72 animate-pulse rounded-tela bg-branco/70" aria-hidden="true"></div>
              <p class="text-suave" aria-hidden="true">Carregando relatório…</p>
            </div>
          }
          @case ('erro') {
            <div role="alert" class="rounded-tela bg-branco p-6 shadow-tela tablet:p-10">
              <h2 class="text-2xl text-verde-texto">{{ mensagemErro().titulo }}</h2>
              <p class="mt-2 max-w-[60ch] text-suave">{{ mensagemErro().texto }}</p>
              @if (mensagemErro().repetir) {
                <button
                  #repetir
                  type="button"
                  class="mt-5 inline-flex min-h-11 items-center rounded-full bg-verde-profundo px-5 font-bold text-creme-claro"
                  (click)="tentarDeNovo()"
                >
                  Tentar de novo
                </button>
              }
            </div>
          }
          @case ('pronto') {
            @if (relatorio(); as r) {
              @if (r.resultado.status === 'bloqueado') {
                <section
                  class="rounded-tela bg-branco p-6 shadow-tela tablet:p-10"
                  aria-labelledby="titulo-bloqueado"
                >
                  <div class="flex flex-col gap-6 tablet:flex-row tablet:items-start">
                    <span class="block w-fit shrink-0 rounded-full bg-verde-profundo p-4">
                      <app-espiral class="w-12" />
                    </span>
                    <div class="max-w-[62ch]">
                      <h2 id="titulo-bloqueado" class="text-[1.75rem] text-verde-texto">
                        Relatório ainda não disponível
                      </h2>
                      @if (r.resultado.motivo === 'coleta_pausada') {
                        <!-- Empresa encerrada: a empresa vê só a contagem, sem datas da coleta. -->
                        <p class="mt-2 font-bold">{{ coletaPausada }}.</p>
                        <p class="mt-2">
                          Para proteger o anonimato de quem respondeu, o relatório só aparece com o
                          projeto encerrado.
                        </p>
                        <p class="mt-5 text-lg font-bold">
                          {{ r.resultado.totalRespondentes }}
                          {{
                            r.resultado.totalRespondentes === 1
                              ? 'resposta recebida'
                              : 'respostas recebidas'
                          }}
                          até agora
                        </p>
                      } @else if (r.resultado.motivo === 'coleta_em_andamento') {
                        <!-- Decidido pelo Vinicius: durante a coleta a empresa vê só a contagem. -->
                        @if (r.projeto.situacao === 'agendado') {
                          <p class="mt-2">A coleta começa em {{ data(r.projeto.inicioColeta) }}.</p>
                        }
                        <p class="mt-2">
                          Para proteger o anonimato de quem respondeu, o relatório só aparece quando
                          a coleta terminar, em {{ data(r.projeto.fimColeta) }}. Assim ninguém
                          consegue comparar dois relatórios para descobrir as respostas de uma
                          pessoa.
                        </p>
                        <p class="mt-5 text-lg font-bold">
                          {{ r.resultado.totalRespondentes }}
                          {{
                            r.resultado.totalRespondentes === 1
                              ? 'resposta recebida'
                              : 'respostas recebidas'
                          }}
                          até agora
                        </p>
                        <p class="mt-1 text-suave">
                          Enquanto isso, você pode acompanhar a contagem aqui.
                        </p>
                      } @else {
                        <p class="mt-2">
                          Para proteger o anonimato de quem respondeu, os resultados só aparecem
                          quando pelo menos {{ r.resultado.limiarMinimo }} pessoas responderem.
                        </p>
                        <div class="mt-6">
                          <p
                            id="progresso-respostas"
                            class="flex justify-between text-sm font-bold"
                          >
                            <span
                              >{{ r.resultado.totalRespondentes }} de
                              {{ r.resultado.limiarMinimo }} respostas mínimas</span
                            >
                          </p>
                          <div
                            role="progressbar"
                            aria-labelledby="progresso-respostas"
                            aria-valuemin="0"
                            [attr.aria-valuemax]="r.resultado.limiarMinimo"
                            [attr.aria-valuenow]="r.resultado.totalRespondentes"
                            class="mt-2 h-3 overflow-hidden rounded-full bg-creme"
                          >
                            <div
                              class="h-full rounded-full bg-verde"
                              [style.width.%]="progresso()"
                            ></div>
                          </div>
                        </div>
                        <p class="mt-5 text-suave">
                          {{ explicacaoLimiar(r) }}
                        </p>
                      }
                    </div>
                  </div>
                </section>
              } @else {
                <div
                  class="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between"
                >
                  <p class="text-suave">Gerado em {{ geradoEm() }}</p>
                  <div class="flex flex-col items-start gap-2 tablet:items-end">
                    <button
                      type="button"
                      class="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-verde-profundo px-6 font-bold text-creme-claro shadow-tela disabled:opacity-70"
                      [disabled]="baixando()"
                      (click)="baixarPdf()"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        class="h-5 w-5"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" />
                      </svg>
                      {{ baixando() ? 'Gerando PDF…' : 'Baixar PDF' }}
                    </button>
                    <p data-anuncio-pdf role="status" class="sr-only">{{ anuncioPdf() }}</p>
                    @if (erroPdf()) {
                      <p role="alert" class="text-[0.95rem] font-bold text-vinho">
                        {{ erroPdf() }}
                      </p>
                    }
                  </div>
                </div>

                <section aria-labelledby="titulo-resumo" class="mt-6">
                  <h2 id="titulo-resumo" class="sr-only">Resumo por faixa</h2>
                  <ul class="grid gap-2.5 tablet:grid-cols-3 tablet:gap-4">
                    @for (faixa of ordemResumo; track faixa) {
                      <li
                        [attr.data-resumo]="faixa"
                        class="relative flex items-center gap-4 overflow-hidden rounded-folha bg-branco px-5 py-3 shadow-tela tablet:gap-5 tablet:px-6 tablet:py-5"
                      >
                        <span
                          class="absolute top-3 bottom-3 left-0 w-1 rounded-r-full tablet:top-5 tablet:bottom-5"
                          [class]="faixas[faixa].barra"
                          aria-hidden="true"
                        ></span>
                        <span
                          class="block w-9 text-center text-[2.25rem] leading-none font-light tablet:w-auto tablet:text-[3rem]"
                          [class]="faixas[faixa].texto"
                          >{{ r.resultado.resumo[faixa] }}</span>{{ ' ' }}
                        <span class="block">
                          <span
                            class="block font-bold tablet:text-lg"
                            [class]="faixas[faixa].texto"
                            >{{ r.configuracao.rotulosFaixas[faixa] }}</span>{{ ' ' }}
                          <span class="block text-sm text-suave">{{
                            r.resultado.resumo[faixa] === 1 ? 'dimensão' : 'dimensões'
                          }}</span>
                        </span>
                      </li>
                    }
                  </ul>
                </section>

                <section
                  aria-labelledby="titulo-dimensoes"
                  class="mt-8 rounded-tela bg-branco p-5 shadow-tela tablet:p-8"
                >
                  <div
                    class="flex flex-col gap-3 tablet:flex-row tablet:items-center tablet:justify-between"
                  >
                    <h2 id="titulo-dimensoes" class="text-[1.6rem] text-verde-texto">
                      Resultados por dimensão
                    </h2>
                    <div
                      class="flex w-full rounded-full bg-creme p-1 tablet:inline-flex tablet:w-auto tablet:self-start"
                      role="group"
                      aria-label="Ordenar dimensões"
                    >
                      <button
                        type="button"
                        class="min-h-10 flex-1 rounded-full px-4 text-[0.95rem] whitespace-nowrap"
                        [class]="
                          ordem() === 'questionario'
                            ? 'bg-verde-profundo font-bold text-creme-claro'
                            : 'text-tinta'
                        "
                        [attr.aria-pressed]="ordem() === 'questionario'"
                        (click)="ordenar('questionario')"
                      >
                        Ordem original
                      </button>
                      <button
                        type="button"
                        class="min-h-10 flex-1 rounded-full px-4 text-[0.95rem] whitespace-nowrap"
                        [class]="
                          ordem() === 'atencao'
                            ? 'bg-verde-profundo font-bold text-creme-claro'
                            : 'text-tinta'
                        "
                        [attr.aria-pressed]="ordem() === 'atencao'"
                        (click)="ordenar('atencao')"
                      >
                        {{ r.configuracao.rotulosFaixas.risco }} primeiro
                      </button>
                    </div>
                  </div>
                  <p data-anuncio-ordem role="status" class="sr-only">{{ anuncioOrdem() }}</p>

                  <div
                    data-legenda-faixas
                    class="mt-5 rounded-folha bg-creme-claro px-4 py-3 tablet:px-5"
                  >
                    <p class="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
                      <span class="font-bold">Legenda:</span>
                      @for (faixa of ordemResumo; track faixa) {
                        <span
                          class="inline-flex items-center gap-1.5 font-bold"
                          [class]="faixas[faixa].texto"
                        >
                          <span data-icone-faixa aria-hidden="true">{{ faixas[faixa].icone }}</span>
                          {{ r.configuracao.rotulosFaixas[faixa] }}
                        </span>
                      }
                    </p>
                    <p class="mt-1.5 text-sm">{{ fraseFaixas }}</p>
                  </div>

                  <div
                    class="mt-6 hidden grid-cols-[minmax(0,17rem)_1fr_8.5rem] gap-6 text-sm font-bold tracking-[0.06em] text-suave uppercase desktop:grid"
                    aria-hidden="true"
                  >
                    <span>Dimensão</span>
                    <span class="relative h-4">
                      @for (marca of marcasEixo(); track marca.valor) {
                        <span
                          class="absolute top-0 -translate-x-1/2 tracking-normal normal-case first:translate-x-0 last:-translate-x-full"
                          [style.left.%]="marca.valor"
                          >{{ marca.rotulo }}</span
                        >
                      }
                    </span>
                    <span>Pontuação</span>
                  </div>

                  <ol class="mt-3">
                    @for (d of dimensoesOrdenadas(); track d.id) {
                      <li
                        [attr.data-dimensao]="d.id"
                        class="grid grid-cols-[1fr_3.5rem] gap-x-4 gap-y-2.5 border-b border-veu py-4 last:border-b-0 desktop:grid-cols-[minmax(0,17rem)_1fr_8.5rem] desktop:gap-x-6 desktop:gap-y-1"
                      >
                        <div
                          class="col-start-1 row-start-1 min-w-0 desktop:row-span-2 desktop:self-center"
                        >
                          <p class="font-bold">{{ d.nome }}</p>
                          <p
                            data-direcao
                            class="mt-0.5 flex items-center gap-1.5 text-sm text-tinta"
                          >
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 16 16"
                              class="h-4 w-4 shrink-0"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            >
                              <path d="M8 13V3m0 0L4 7m4-4 4 4" />
                            </svg>
                            <span>
                              {{ d.sentido === 'maior-melhor' ? 'maior é melhor' : 'maior é pior' }}
                              · {{ d.respondentes }}
                              {{ d.respondentes === 1 ? 'respondente' : 'respondentes' }}
                            </span>
                          </p>
                          @if (d.faixa) {
                            <p
                              data-selo-faixa
                              class="mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold desktop:hidden"
                              [class]="faixas[d.faixa].selo"
                            >
                              <span aria-hidden="true" class="text-[0.7em]">{{
                                faixas[d.faixa].icone
                              }}</span>
                              {{ r.configuracao.rotulosFaixas[d.faixa] }}
                            </p>
                          }
                        </div>
                        @if (d.pontuacao !== null && d.faixa !== null) {
                          <p
                            data-selo-faixa
                            class="col-start-3 row-start-2 hidden items-center gap-1 self-start justify-self-start rounded-full px-2.5 py-0.5 text-sm font-bold desktop:inline-flex"
                            [class]="faixas[d.faixa].selo"
                          >
                            <span aria-hidden="true" class="text-[0.7em]">{{
                              faixas[d.faixa].icone
                            }}</span>
                            {{ r.configuracao.rotulosFaixas[d.faixa] }}
                          </p>
                          <div
                            role="img"
                            [attr.aria-label]="rotuloBarra(d)"
                            class="relative col-start-1 row-start-2 h-3.5 self-center rounded-full bg-creme-claro ring-1 ring-veu desktop:col-start-2 desktop:row-span-2 desktop:row-start-1"
                          >
                            <div
                              class="h-full rounded-full"
                              [class]="faixas[d.faixa].barra"
                              [style.width.%]="largura(d.pontuacao)"
                            ></div>
                            @for (marca of cortes(); track marca) {
                              <span
                                class="absolute -top-1 -bottom-1 w-px bg-suave/70"
                                [style.left.%]="marca"
                              ></span>
                            }
                          </div>
                          <p
                            class="col-start-2 row-start-2 self-center text-right text-xl leading-tight font-bold desktop:col-start-3 desktop:row-start-1 desktop:w-auto desktop:text-left"
                          >
                            {{ numero(d.pontuacao) }}
                          </p>
                        } @else {
                          <p
                            class="col-span-2 col-start-1 row-start-2 rounded-gota bg-creme-claro desktop:col-span-2 desktop:col-start-2 desktop:row-span-2 desktop:row-start-1 px-4 py-2.5 text-[0.95rem] text-suave"
                          >
                            Dados insuficientes para preservar o anonimato (menos de
                            {{ r.configuracao.limiarMinimoRespondentes }} respondentes).
                          </p>
                        }
                      </li>
                    }
                  </ol>
                </section>

                <section
                  data-como-ler
                  aria-labelledby="titulo-leitura"
                  class="mt-8 grid gap-6 desktop:grid-cols-[1.4fr_1fr]"
                >
                  <div>
                    <h2 id="titulo-leitura" class="text-[1.6rem] text-verde-texto">
                      Como ler este relatório
                    </h2>
                    <p class="mt-2 max-w-[70ch]">
                      Cada dimensão recebe uma pontuação de 0 a 100: a média das respostas de cada
                      pessoa, levadas para a mesma régua. Em dimensões “quanto maior, melhor”, a
                      partir de {{ numero(r.configuracao.faixas.corteSuperior) }} é favorável e até
                      {{ numero(r.configuracao.faixas.corteInferior) }} é risco (faixa “{{
                        r.configuracao.rotulosFaixas.risco
                      }}”); em “quanto maior, pior”, vale o contrário. Entre os dois cortes,
                      intermediário.
                    </p>
                    <p class="mt-2 max-w-[70ch]">
                      As respostas são anônimas e só aparecem agregadas: dimensões com menos de
                      {{ r.configuracao.limiarMinimoRespondentes }} respondentes não são exibidas.
                    </p>
                  </div>
                  <p class="self-start rounded-folha-invertida bg-creme-claro p-5 text-[0.95rem]">
                    <strong class="text-vinho">PENDENTE</strong>
                    Fórmula, faixas e questionário provisórios, até a validação oficial do COPSOQ II
                    com a Voir arteterapia.
                  </p>
                </section>
              }
            }
          }
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RelatorioPagina {
  private readonly rota = inject(ActivatedRoute);
  private readonly papel: 'admin' | 'empresa' =
    this.rota.snapshot.data['papel'] === 'admin' ? 'admin' : 'empresa';

  private readonly servico = inject(RelatorioService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly recarregar = new Subject<void>();

  private readonly titulo = inject(Title);
  private readonly injector = inject(Injector);
  private readonly botaoRepetir = viewChild<ElementRef<HTMLButtonElement>>('repetir');

  protected readonly faixas = FAIXAS;
  protected readonly fraseFaixas = FRASE_FAIXAS;
  protected readonly coletaPausada = COLETA_PAUSADA;
  protected readonly ordemResumo = ORDEM_RESUMO;
  protected readonly numero = numero;
  protected readonly data = data;

  protected readonly estado = signal<Estado>({ tipo: 'carregando' });
  protected readonly ordem = signal<Ordem>('questionario');
  protected readonly baixando = signal(false);
  /** Mensagem de falha do PDF ('' sem falha). */
  protected readonly erroPdf = signal('');
  /** Dispara na troca de projeto/empresa: cancela o download pendente do alvo anterior. */
  private readonly trocaDeAlvo = new Subject<void>();
  protected readonly anuncioOrdem = signal('');
  protected readonly anuncioPdf = signal('');

  /** Alvo vindo de `paramMap`: o componente é reaproveitado quando só os IDs mudam. */
  private readonly alvo = signal<AlvoRelatorio>({ papel: 'empresa', projetoId: '' });

  protected readonly relatorio = computed(() => {
    const estado = this.estado();
    return estado.tipo === 'pronto' ? estado.relatorio : null;
  });

  protected readonly voltar = computed(() => {
    const alvo = this.alvo();
    return alvo.papel === 'admin'
      ? ['/sistema/admin/empresas', alvo.empresaId, 'projetos', alvo.projetoId]
      : ['/sistema/empresa/projetos', alvo.projetoId];
  });

  protected readonly etiquetaColeta = computed(() => {
    const situacao = this.relatorio()?.projeto.situacao ?? 'em-coleta';
    return ETIQUETAS_COLETA[situacao];
  });

  protected readonly periodo = computed(() => {
    const r = this.relatorio();
    return r ? `${data(r.projeto.inicioColeta)} a ${data(r.projeto.fimColeta)}` : '';
  });

  protected readonly respondentes = computed(() => {
    const total = this.relatorio()?.resultado.totalRespondentes ?? 0;
    return `${String(total)} ${total === 1 ? 'respondente' : 'respondentes'}`;
  });

  protected readonly geradoEm = computed(() => {
    const r = this.relatorio();
    return r ? dataHora(r.geradoEm) : '';
  });

  protected readonly progresso = computed(() => {
    const resultado = this.relatorio()?.resultado;
    if (resultado?.status !== 'bloqueado') return 0;
    return Math.min(100, (resultado.totalRespondentes / resultado.limiarMinimo) * 100);
  });

  protected readonly cortes = computed(() => {
    const faixas = this.relatorio()?.configuracao.faixas;
    return faixas ? [faixas.corteInferior, faixas.corteSuperior] : [];
  });

  protected readonly marcasEixo = computed(() =>
    [0, ...this.cortes(), 100].map((valor) => ({
      valor,
      rotulo: valor === 0 || valor === 100 ? String(valor) : numero(valor),
    })),
  );

  protected readonly dimensoesOrdenadas = computed(() => {
    const resultado = this.relatorio()?.resultado;
    if (resultado?.status !== 'liberado') return [];
    if (this.ordem() === 'questionario') return resultado.dimensoes;
    const peso = (d: ResultadoDimensao) => (d.faixa ? FAIXAS[d.faixa].peso : 3);
    return [...resultado.dimensoes].sort((a, b) => peso(a) - peso(b));
  });

  protected readonly mensagemErro = computed(() => {
    const estado = this.estado();
    const status = estado.tipo === 'erro' ? estado.status : 0;
    if (status === 404) {
      return {
        titulo: 'Projeto não encontrado',
        texto: 'Confira o endereço ou volte à lista de projetos.',
        repetir: false,
      };
    }
    if (status === 403) {
      return {
        titulo: 'Você não tem acesso a este relatório',
        texto: 'Cada empresa vê só os relatórios dos próprios projetos.',
        repetir: false,
      };
    }
    return {
      titulo: 'Não foi possível carregar o relatório',
      texto: 'Verifique a conexão e tente de novo em instantes.',
      repetir: true,
    };
  });

  constructor() {
    this.rota.paramMap
      .pipe(
        map((params): AlvoRelatorio => {
          const projetoId = params.get('projetoId') ?? '';
          return this.papel === 'admin'
            ? { papel: 'admin', empresaId: params.get('empresaId') ?? '', projetoId }
            : { papel: 'empresa', projetoId };
        }),
        switchMap((alvo) => {
          this.trocaDeAlvo.next();
          this.baixando.set(false);
          this.erroPdf.set('');
          this.anuncioPdf.set('');
          this.alvo.set(alvo);
          this.ordem.set('questionario');
          this.anuncioOrdem.set('');
          return merge(of(undefined), this.recarregar).pipe(
            switchMap(() =>
              this.servico.buscar(alvo).pipe(
                map((relatorio): Estado => ({ tipo: 'pronto', relatorio })),
                catchError((erro: unknown) =>
                  of<Estado>({
                    tipo: 'erro',
                    status: erro instanceof HttpErrorResponse ? erro.status : 0,
                  }),
                ),
                startWith<Estado>({ tipo: 'carregando' }),
              ),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((estado) => {
        this.estado.set(estado);
        this.titulo.setTitle(
          estado.tipo === 'pronto'
            ? `Relatório: ${estado.relatorio.projeto.nome} | Voir arteterapia`
            : 'Relatório do projeto | Voir arteterapia',
        );
        if (estado.tipo === 'erro') {
          afterNextRender(() => this.botaoRepetir()?.nativeElement.focus(), {
            injector: this.injector,
          });
        }
      });
  }

  /** Guarda contra duplo clique: só refaz a busca se não houver uma em andamento. */
  protected tentarDeNovo(): void {
    if (this.estado().tipo === 'carregando') return;
    this.recarregar.next();
  }

  protected baixarPdf(): void {
    // Guarda contra duplo clique antes de o botão ficar desabilitado na tela.
    if (this.baixando()) return;
    this.baixando.set(true);
    this.erroPdf.set('');
    this.anuncioPdf.set('Gerando o PDF…');
    this.servico
      .baixarPdf(this.alvo())
      .pipe(takeUntil(this.trocaDeAlvo), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ nome, blob }) => {
          const url = URL.createObjectURL(blob);
          try {
            const link = document.createElement('a');
            link.href = url;
            link.download = nome;
            link.click();
            this.anuncioPdf.set('Download do PDF iniciado.');
          } catch {
            this.anuncioPdf.set('');
            this.erroPdf.set(MENSAGEM_PDF_GENERICA);
          } finally {
            URL.revokeObjectURL(url);
            this.baixando.set(false);
          }
        },
        error: (erro: unknown) => {
          this.baixando.set(false);
          this.anuncioPdf.set('');
          this.erroPdf.set(
            MENSAGENS_PDF[erro instanceof HttpErrorResponse ? erro.status : 0] ??
              MENSAGEM_PDF_GENERICA,
          );
        },
      });
  }

  /** Texto do bloqueio por limiar conforme a situação (agendado não diz "segue aberta"). */
  protected explicacaoLimiar(r: RelatorioDoProjeto): string {
    if (r.projeto.situacao === 'encerrado') {
      return 'A coleta foi encerrada com menos respostas que o mínimo, então os resultados não podem ser mostrados.';
    }
    if (r.projeto.situacao === 'pausado') {
      return `${COLETA_PAUSADA}. A coleta volta se a empresa for reativada.`;
    }
    if (r.projeto.situacao === 'agendado') {
      return `A coleta começa em ${data(r.projeto.inicioColeta)} e vai até ${data(r.projeto.fimColeta)}.`;
    }
    return `A coleta segue aberta até ${data(r.projeto.fimColeta)}. Compartilhe o link com a equipe para alcançar o mínimo.`;
  }

  protected largura(pontuacao: number): number {
    return Math.max(2, Math.min(100, pontuacao));
  }

  protected ordenar(ordem: Ordem): void {
    this.ordem.set(ordem);
    const rotulo = this.relatorio()?.configuracao.rotulosFaixas.risco ?? '';
    this.anuncioOrdem.set(
      ordem === 'atencao'
        ? `Dimensões ordenadas com ${rotulo} primeiro.`
        : 'Dimensões na ordem original do questionário.',
    );
  }

  /** Nome acessível completo da barra: nome, nota, faixa, direção e respondentes. */
  protected rotuloBarra(d: ResultadoDimensao): string {
    const faixa = d.faixa ? (this.relatorio()?.configuracao.rotulosFaixas[d.faixa] ?? '') : '';
    const direcao = d.sentido === 'maior-melhor' ? 'quanto maior melhor' : 'quanto maior pior';
    const pessoas = `${String(d.respondentes)} ${d.respondentes === 1 ? 'respondente' : 'respondentes'}`;
    return `${d.nome}, ${numero(d.pontuacao ?? 0)} de 100, ${faixa.toLowerCase()}, ${direcao}, ${pessoas}`;
  }
}
