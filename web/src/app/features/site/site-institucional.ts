import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Cabecalho } from './cabecalho/cabecalho';
import { Caminhos } from './caminhos/caminhos';
import { Empresas } from './empresas/empresas';
import { FaixaPalavras } from './faixa-palavras/faixa-palavras';
import { Galeria } from './galeria/galeria';
import { Heroi } from './heroi/heroi';
import { Pessoas } from './pessoas/pessoas';
import { Rodape } from './rodape/rodape';

/** Site institucional da Voir arteterapia (página única). */
@Component({
  selector: 'app-site-institucional',
  imports: [Cabecalho, Heroi, Caminhos, FaixaPalavras, Pessoas, Empresas, Galeria, Rodape],
  template: `
    <div class="relative overflow-x-clip">
      <a
        href="#principal"
        class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-branco focus:px-3 focus:py-2 focus:text-tinta"
        >Ir para o conteúdo</a
      >
      <app-cabecalho />
      <main id="principal" tabindex="-1">
        <app-heroi />
        <app-caminhos />
        <app-faixa-palavras />
        <app-empresas />
        <app-pessoas />
        <app-galeria />
      </main>
      <app-rodape />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SiteInstitucional {}
