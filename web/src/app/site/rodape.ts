import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Espiral } from './espiral';
import { LINKS_PROVISORIOS } from './links';
import { Logo } from './logo';
import { PlaceholderTag } from './placeholder-tag';
import { Transicao } from './transicao';

@Component({
  selector: 'app-rodape',
  imports: [Espiral, Logo, PlaceholderTag, Transicao],
  template: `
    <footer id="contato" class="escuro relative overflow-hidden bg-verde-profundo text-creme-claro">
      <app-transicao class="absolute inset-x-0 -top-px -scale-y-100" />
      <app-espiral
        class="pointer-events-none absolute top-[56px] right-0 w-[180px] opacity-16 tablet:top-[88px]"
      />
      <div
        class="conteiner relative grid gap-[18px] pt-[76px] pb-[26px] tablet:grid-cols-[1.2fr_1fr] tablet:pt-[112px] tablet:pb-[30px]"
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
