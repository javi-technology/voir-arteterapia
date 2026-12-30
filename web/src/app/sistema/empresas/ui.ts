import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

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
