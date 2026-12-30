import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Espiral da marca, decorativa. Usa o arquivo PLACEHOLDER public/marca/espiral-placeholder.svg
 * como máscara (utility `marca-espiral`), então a cor vem do `text-*` de quem usa.
 */
@Component({
  selector: 'app-espiral',
  template: '',
  host: { 'aria-hidden': 'true', class: 'marca-espiral block aspect-square' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Espiral {}
