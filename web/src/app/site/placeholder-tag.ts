import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Etiqueta visível que marca conteúdo provisório (texto, nome, obra) a trocar. */
@Component({
  selector: 'app-placeholder-tag',
  template: '<ng-content />',
  host: {
    'data-placeholder': '',
    class:
      'inline-block rounded-full border border-dashed border-caramelo-escuro bg-branco px-2 text-xs font-bold tracking-wider text-caramelo-escuro uppercase',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlaceholderTag {}
