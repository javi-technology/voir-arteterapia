import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Espiral } from './espiral';

/** Marca textual com a espiral, link para o topo da página. */
@Component({
  selector: 'app-logo',
  imports: [Espiral],
  template: `
    <a
      href="#topo"
      [attr.aria-label]="rotulo()"
      class="inline-flex items-center gap-2.5 text-creme-claro no-underline"
    >
      <app-espiral class="size-[34px] text-creme" />
      <span
        ><span class="font-extrabold">Voir</span>{{ ' '
        }}<span class="font-light">arteterapia</span></span
      >
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {
  readonly rotulo = input.required<string>();
}
