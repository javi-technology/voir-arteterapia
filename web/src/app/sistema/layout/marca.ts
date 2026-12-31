import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from '../../site/compartilhados/espiral';

/** Marca do sistema: espiral e nome, com link de volta ao site. */
@Component({
  selector: 'app-marca-sistema',
  imports: [Espiral],
  template: `
    <a
      href="/"
      aria-label="Voir arteterapia, voltar ao site"
      class="inline-flex items-center gap-2.5 text-inherit no-underline"
    >
      <app-espiral class="w-[30px]" />
      <span
        ><span class="font-extrabold">Voir</span>{{ ' '
        }}<span class="font-light">arteterapia</span></span
      >
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarcaSistema {}
