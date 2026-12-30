import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Cabecalho } from './site/cabecalho';
import { Caminhos } from './site/caminhos';
import { Empresas } from './site/empresas';
import { FaixaPalavras } from './site/faixa-palavras';
import { Galeria } from './site/galeria';
import { Heroi } from './site/heroi';
import { Pessoas } from './site/pessoas';
import { Rodape } from './site/rodape';

/** Site institucional da Voir arteterapia (página única). */
@Component({
  selector: 'app-root',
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
export class App {}
