import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { SituacaoProjeto } from './empresas.api';
import { rotuloSituacao } from './formatos';

/** Selo de situação (ativa/encerrada, ativo/encerrado): texto sempre visível, cor só reforça. */
@Component({
  selector: 'app-selo-status',
  template: `
    <span
      class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold"
      [class]="ativo() ? 'bg-verde-profundo text-creme-claro' : 'bg-veu text-tinta'"
    >
      <span aria-hidden="true">{{ ativo() ? '●' : '○' }}</span>
      {{ ativo() ? rotuloAtivo() : rotuloEncerrado() }}
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeloStatus {
  readonly ativo = input.required<boolean>();
  readonly rotuloAtivo = input('Ativa');
  readonly rotuloEncerrado = input('Encerrada');
}

/** Estado de carregamento e de erro padrão das telas, com "Tentar de novo". */
@Component({
  selector: 'app-aviso-carga',
  template: `
    @if (erro(); as mensagem) {
      <div
        role="alert"
        class="rounded-folha border-2 border-vinho bg-branco p-5 text-tinta flex flex-col gap-3 items-start"
      >
        <p class="m-0">{{ mensagem }}</p>
        <button type="button" class="btn btn-secundario text-vinho" (click)="tentarDeNovo.emit()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <p aria-busy="true" class="text-suave">{{ textoCarregando() }}</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvisoCarga {
  readonly erro = input<string | null>(null);
  readonly textoCarregando = input('Carregando…');
  readonly tentarDeNovo = output();
}

const ICONES_SITUACAO: Record<SituacaoProjeto, string> = {
  agendado: '◷',
  'em-coleta': '●',
  encerrado: '■',
  pausado: '❚❚',
};
const CORES_SITUACAO: Record<SituacaoProjeto, string> = {
  agendado: 'bg-azul-claro text-tinta',
  'em-coleta': 'bg-verde-profundo text-creme-claro',
  encerrado: 'bg-veu text-tinta',
  pausado: 'bg-caramelo-escuro text-creme-claro',
};

/** Selo da situação derivada do projeto: ícone e texto próprios (a cor só reforça). */
@Component({
  selector: 'app-selo-situacao',
  template: `
    <span
      data-situacao
      class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold"
      [class]="cor()"
    >
      <span aria-hidden="true">{{ icone() }}</span>
      {{ rotulo() }}
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeloSituacao {
  readonly situacao = input.required<SituacaoProjeto>();
  protected readonly rotulo = computed(() => rotuloSituacao(this.situacao()));
  protected readonly icone = computed(() => ICONES_SITUACAO[this.situacao()]);
  protected readonly cor = computed(() => CORES_SITUACAO[this.situacao()]);
}
