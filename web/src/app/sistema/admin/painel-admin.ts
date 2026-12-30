import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Página inicial do admin. As próximas entregas acrescentam empresas, projetos e relatórios. */
@Component({
  selector: 'app-painel-admin',
  imports: [RouterLink],
  template: `
    <span class="rotulo text-verde-texto">Equipe Voir</span>
    <h1 class="titulo-secao text-tinta">Painel da equipe Voir</h1>
    <p class="mt-2 max-w-[44rem] text-suave">
      Gerencie as empresas parceiras, os projetos e o acesso ao sistema.
    </p>
    <ul class="mt-8 grid gap-5 tablet:grid-cols-2 desktop:grid-cols-3">
      <li class="cartao rounded-folha">
        <h2 class="text-[1.35rem]">Empresas clientes</h2>
        <p class="text-suave">Cadastre empresas e organize os projetos de cada uma.</p>
        <a routerLink="/sistema/admin/empresas" class="link-cartao mt-auto text-vinho"
          ><span>Abrir empresas</span></a
        >
      </li>
      <li class="cartao rounded-folha">
        <h2 class="text-[1.35rem]">Contas de acesso</h2>
        <p class="text-suave">Crie, desative e reative os logins das empresas.</p>
        <a routerLink="/sistema/admin/contas" class="link-cartao mt-auto text-vinho"
          ><span>Abrir contas de acesso</span></a
        >
      </li>
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelAdmin {}
