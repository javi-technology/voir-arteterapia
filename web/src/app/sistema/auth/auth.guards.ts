import { inject } from '@angular/core';
import { type CanActivateFn, Router, type UrlTree } from '@angular/router';
import { AuthService, type Papel } from './auth.service';

/** Guard que exige o papel: sem sessão vai ao login (com retorno); papel errado, acesso negado. */
function exigirPapel(papel: Papel): CanActivateFn {
  return async (_rota, estado): Promise<boolean | UrlTree> => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.pronto();
    const usuario = auth.usuario();
    if (!usuario) {
      return router.createUrlTree(['/sistema/entrar'], { queryParams: { retorno: estado.url } });
    }
    if (usuario.papel !== papel) return router.createUrlTree(['/sistema/acesso-negado']);
    return true;
  };
}

/** Área do admin (`/sistema/admin/**`). */
export const adminGuard = exigirPapel('admin');

/** Área da empresa (`/sistema/empresa/**`): só contas de empresa, nem o admin. */
export const empresaGuard = exigirPapel('empresa');

/** Login: quem já entrou com papel válido vai direto para a sua página. */
export const entradaGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.pronto();
  return auth.usuario()?.papel ? router.parseUrl(auth.paginaInicial()) : true;
};

/** Páginas abertas (ex.: acesso negado): só esperam a sessão ser conhecida, sem piscar. */
export const sessaoConhecidaGuard: CanActivateFn = async () => {
  await inject(AuthService).pronto();
  return true;
};

/** `/sistema`: redireciona para a página do papel (ou para o login). */
export const inicioSistemaGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.pronto();
  return router.parseUrl(auth.paginaInicial());
};
