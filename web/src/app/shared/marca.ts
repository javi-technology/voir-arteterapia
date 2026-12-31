import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from './espiral';

/** Marca do sistema: espiral e nome, com link de volta ao site. */
@Component({
  selector: 'app-marca-sistema',
  imports: [Espiral],
  template: `
    <a
      href="/"
      aria-label="Voir arteterapia, voltar ao site"
      class="inline-flex min-h-11 items-center gap-2.5 text-inherit no-underline"
    >
      <app-espiral class="w-[44px]" />
      <span
        ><span class="font-extrabold">Voir</span>{{ ' '
        }}<span class="font-light">arteterapia</span></span
      >
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarcaSistema {}
