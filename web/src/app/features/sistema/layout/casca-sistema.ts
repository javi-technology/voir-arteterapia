import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { MarcaSistema } from '../../../shared/marca';

interface ItemMenu {
  rotulo: string;
  destino: string;
}

const MENUS: Record<'admin' | 'empresa', ItemMenu[]> = {
  admin: [
    { rotulo: 'Início', destino: '/sistema/admin' },
    { rotulo: 'Empresas', destino: '/sistema/admin/empresas' },
    { rotulo: 'Contas de acesso', destino: '/sistema/admin/contas' },
  ],
  empresa: [{ rotulo: 'Início', destino: '/sistema/empresa' }],
};

/** Casca das áreas logadas: cabeçalho com marca, menu do papel, quem está conectado e Sair. */
@Component({
  selector: 'app-casca-sistema',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MarcaSistema],
  template: `
    <div class="flex min-h-dvh flex-col bg-creme">
      <a
        href="#principal"
        class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-branco focus:px-3 focus:py-2 focus:text-tinta"
        >Ir para o conteúdo</a
      >
      <header class="escuro bg-verde-profundo text-creme-claro">
        <div class="conteiner flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <app-marca-sistema class="text-xl" />
          @if (menu().length > 1) {
            <nav
              aria-label="Sistema"
              class="order-3 flex w-full flex-wrap gap-x-1 tablet:order-none tablet:w-auto"
            >
              @for (item of menu(); track item.destino) {
                <a
                  [routerLink]="item.destino"
                  routerLinkActive="bg-creme-claro/15 font-bold"
                  ariaCurrentWhenActive="page"
                  [routerLinkActiveOptions]="{ exact: true }"
                  class="inline-flex min-h-11 items-center rounded-full px-3.5 text-creme-claro underline-offset-4 hover:underline"
                  >{{ item.rotulo }}</a
                >
              }
            </nav>
          }
          @if (auth.usuario()) {
            <div class="flex items-center gap-3">
              <p class="hidden text-right text-sm leading-tight tablet:block">
                <span class="block font-bold">{{ papel() }}</span>
                <span class="block break-all opacity-90">{{ auth.usuario()?.email }}</span>
              </p>
              <button
                type="button"
                class="inline-flex min-h-11 items-center rounded-full border-2 border-creme-claro/70 px-4 font-bold text-creme-claro hover:bg-creme-claro hover:text-verde-profundo"
                (click)="sair()"
              >
                Sair
              </button>
            </div>
            <p class="w-full text-sm tablet:hidden">
              <span class="font-bold">{{ papel() }}</span> ·
              <span class="break-all">{{ auth.usuario()?.email }}</span>
            </p>
          }
        </div>
      </header>
      <main id="principal" tabindex="-1" class="conteiner flex-1 py-8 tablet:py-12">
        <router-outlet />
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CascaSistema {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly menu = computed(() => {
    const papel = this.auth.usuario()?.papel;
    return papel ? MENUS[papel] : [];
  });
  protected readonly papel = computed(() => {
    const papel = this.auth.usuario()?.papel;
    return papel === 'admin' ? 'Equipe Voir' : papel === 'empresa' ? 'Empresa' : 'Sem acesso';
  });

  protected async sair(): Promise<void> {
    await this.auth.sair();
    await this.router.navigate(['/sistema/entrar'], { queryParams: { motivo: 'saiu' } });
  }
}
