import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { MarcaSistema } from '../layout/marca';

/** Estado de acesso negado: conta sem permissão para a página pedida. */
@Component({
  selector: 'app-acesso-negado',
  imports: [RouterLink, MarcaSistema],
  template: `
    <div class="flex min-h-dvh flex-col bg-creme">
      <header class="escuro bg-verde-profundo text-creme-claro">
        <div class="conteiner flex items-center py-3.5">
          <app-marca-sistema class="text-xl" />
        </div>
      </header>
      <main
        id="principal"
        class="conteiner flex flex-1 items-start justify-center py-10 tablet:py-16"
      >
        <div
          class="w-full max-w-[30rem] rounded-folha bg-creme-claro px-6 py-8 tablet:px-9 tablet:py-10"
        >
          <span class="rotulo text-vinho">Sem permissão</span>
          <h1 class="text-[2rem] text-tinta">Acesso não permitido</h1>
          @if (auth.usuario()?.papel) {
            <p class="mt-3 text-suave">
              Esta página não faz parte do seu acesso. Volte para a sua área para continuar.
            </p>
            <a class="btn btn-primario mt-6" [routerLink]="auth.paginaInicial()"
              >Ir para a minha área</a
            >
          } @else if (auth.usuario()) {
            <p class="mt-3 text-suave">
              Esta conta ainda não tem acesso ao sistema. Fale com a equipe Voir ou entre com outra
              conta.
            </p>
            <button type="button" class="btn btn-primario mt-6" (click)="trocarConta()">
              Entrar com outra conta
            </button>
          } @else {
            <p class="mt-3 text-suave">Entre com a sua conta para continuar.</p>
            <a class="btn btn-primario mt-6" routerLink="/sistema/entrar">Entrar</a>
          }
        </div>
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcessoNegado {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected async trocarConta(): Promise<void> {
    await this.auth.sair();
    await this.router.navigateByUrl('/sistema/entrar');
  }
}
