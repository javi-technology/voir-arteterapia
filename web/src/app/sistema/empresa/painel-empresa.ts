import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';

/** Página inicial da empresa. Projetos e relatórios chegam nas próximas entregas. */
@Component({
  selector: 'app-painel-empresa',
  template: `
    <span class="rotulo text-verde-texto">Empresa</span>
    <h1 class="titulo-secao text-tinta">Painel da empresa</h1>
    <p class="mt-2 max-w-[44rem] text-suave">
      Aqui você vai acompanhar os projetos e os relatórios de bem-estar da sua equipe.
    </p>
    <div class="mt-8 rounded-folha bg-creme-claro px-6 py-7">
      <h2 class="text-[1.35rem]">Seus projetos</h2>
      <p class="mt-1 text-suave">A equipe Voir vai liberar seus projetos aqui.</p>
    </div>
    <p class="sr-only">Conectado como {{ auth.usuario()?.email }}</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelEmpresa {
  protected readonly auth = inject(AuthService);
}
