import { inject } from '@angular/core';
import { type CanActivateFn, Router, type UrlTree } from '@angular/router';
import { AuthService, type Papel } from './auth.service';

/** STUB da issue #2 (dona deste arquivo); no merge vale a versão da #2. */
function exigirPapel(papel: Papel): CanActivateFn {
  return async (): Promise<boolean | UrlTree> => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.pronto();
    const usuario = auth.usuario();
    if (usuario?.papel === papel) return true;
    return router.createUrlTree(['/sistema/entrar']);
  };
}

export const adminGuard = exigirPapel('admin');
export const empresaGuard = exigirPapel('empresa');
