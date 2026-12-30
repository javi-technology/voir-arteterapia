import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from './espiral';
import { LINKS_PROVISORIOS } from './links';
import { Logo } from './logo';
import { PlaceholderTag } from './placeholder-tag';

@Component({
  selector: 'app-rodape',
  imports: [Espiral, Logo, PlaceholderTag],
  template: `
    <footer id="contato" class="escuro relative overflow-hidden bg-verde-profundo text-creme-claro">
      <span class="onda absolute inset-x-0 top-0 -scale-y-100 bg-creme" aria-hidden="true"></span>
      <app-espiral
        class="pointer-events-none absolute top-2.5 -right-[3%] w-[180px] text-creme-claro/16"
      />
      <div
        class="conteiner relative grid gap-[18px] pt-11 pb-[26px] tablet:grid-cols-[1.2fr_1fr] tablet:pt-[60px] tablet:pb-[30px]"
      >
        <div>
          <app-logo class="text-[22px]" rotulo="Voir arteterapia, voltar ao topo" />
          <p class="mt-4 max-w-[34ch]">
            Vamos conversar? O contato é pelo WhatsApp, sem formulário.
          </p>
          <a class="btn btn-primario mt-4" [href]="links.whatsapp">Chamar no WhatsApp</a>
        </div>
        <div>
          <p>
            <a class="text-creme-claro underline" [href]="links.privacidade"
              >Política de privacidade</a
            ><br />
            <a class="text-creme-claro underline" data-placeholder [href]="links.sistema"
              >Acessar o sistema</a
            >
            <small class="text-[0.9rem] text-creme-claro/80"> (subdomínio separado)</small>
          </p>
          <p class="mt-4">
            <small class="text-[0.9rem] text-creme-claro/80">
              © Voir arteterapia. Nome e registro da profissional:
              <app-placeholder-tag>a definir</app-placeholder-tag>
            </small>
          </p>
        </div>
      </div>
    </footer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Rodape {
  protected readonly links = LINKS_PROVISORIOS;
}
