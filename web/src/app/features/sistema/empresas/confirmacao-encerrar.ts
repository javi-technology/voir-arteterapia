import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

let proximoId = 0;

/**
 * Confirmação inline de encerramento (empresa e projeto): `role="group"` nomeado pela pergunta
 * e foco inicial no Cancelar, a escolha segura. Escape cancela. Enquanto `ocupado`, nada fecha
 * nem confirma de novo. Quem usa devolve o foco ao botão de origem.
 */
@Component({
  selector: 'app-confirmacao-encerrar',
  template: `
    <div
      role="group"
      [attr.aria-labelledby]="idPergunta"
      (keydown.escape)="aoEscape($event)"
      class="flex flex-col gap-3 rounded-xl border-2 border-vinho bg-branco p-4"
    >
      <p [id]="idPergunta" class="m-0">{{ pergunta() }}</p>
      <div class="flex flex-wrap gap-3">
        <button
          type="button"
          class="btn btn-primario"
          [disabled]="ocupado()"
          (click)="confirmar.emit()"
        >
          Confirmar encerramento
        </button>
        <button
          #botaoCancelar
          type="button"
          class="btn btn-secundario"
          [disabled]="ocupado()"
          (click)="cancelar.emit()"
        >
          Cancelar
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmacaoEncerrar {
  readonly pergunta = input.required<string>();
  readonly ocupado = input(false);
  readonly confirmar = output();
  readonly cancelar = output();
  protected readonly idPergunta = `confirmacao-encerrar-${String(++proximoId)}`;
  private readonly botaoCancelar =
    viewChild.required<ElementRef<HTMLButtonElement>>('botaoCancelar');

  constructor() {
    afterNextRender(() => {
      this.botaoCancelar().nativeElement.focus();
    });
  }

  protected aoEscape(evento: Event): void {
    evento.preventDefault();
    if (!this.ocupado()) this.cancelar.emit();
  }
}
