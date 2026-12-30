import type { Routes } from '@angular/router';
import { adminGuard, empresaGuard } from './auth/auth.guards';

/** Rotas filhas de /sistema. Cada issue acrescenta as suas aqui. */
const SISTEMA_ROUTES: Routes = [
  // Issue #5: relatório COPSOQ do projeto.
  {
    path: 'admin/empresas/:empresaId/projetos/:projetoId/relatorio',
    canActivate: [adminGuard],
    loadComponent: () => import('./relatorio/relatorio-pagina'),
    data: { papel: 'admin' },
  },
  {
    path: 'empresa/projetos/:projetoId/relatorio',
    canActivate: [empresaGuard],
    loadComponent: () => import('./relatorio/relatorio-pagina'),
    data: { papel: 'empresa' },
  },
];

export default SISTEMA_ROUTES;
