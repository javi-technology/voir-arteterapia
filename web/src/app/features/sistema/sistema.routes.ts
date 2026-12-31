import type { Routes } from '@angular/router';
import { ContasEmpresa } from './admin/contas-empresa';
import { PainelAdmin } from './admin/painel-admin';
import {
  adminGuard,
  empresaGuard,
  entradaGuard,
  inicioSistemaGuard,
  sessaoConhecidaGuard,
} from '../../core/auth/auth.guards';
import { ROTAS_ADMIN_EMPRESAS, ROTAS_EMPRESA_PROJETOS } from './empresas/empresas.routes';
import { CascaSistema } from './layout/casca-sistema';
import { AcessoNegado } from './paginas/acesso-negado';
import { Entrar } from './paginas/entrar';

const titulo = (pagina: string) => `${pagina} | Voir arteterapia`;

/**
 * Rotas filhas de `/sistema` (carregadas sob demanda). As próximas issues acrescentam as suas
 * dentro de `admin` (adminGuard) ou `empresa` (empresaGuard).
 */
export const SISTEMA_ROUTES: Routes = [
  { path: '', pathMatch: 'full', canActivate: [inicioSistemaGuard], children: [] },
  { path: 'entrar', component: Entrar, canActivate: [entradaGuard], title: titulo('Entrar') },
  {
    path: 'acesso-negado',
    component: CascaSistema,
    canActivate: [sessaoConhecidaGuard],
    children: [{ path: '', component: AcessoNegado, title: titulo('Acesso não permitido') }],
  },
  {
    path: 'admin',
    component: CascaSistema,
    canActivate: [adminGuard],
    canActivateChild: [adminGuard],
    children: [
      { path: '', component: PainelAdmin, title: titulo('Painel da equipe') },
      { path: 'contas', component: ContasEmpresa, title: titulo('Contas de acesso') },
      ...ROTAS_ADMIN_EMPRESAS,
      // Issue #5: relatório COPSOQ do projeto.
      {
        path: 'empresas/:empresaId/projetos/:projetoId/relatorio',
        loadComponent: () => import('./relatorio/relatorio-pagina'),
        data: { papel: 'admin' },
        title: titulo('Relatório do projeto'),
      },
    ],
  },
  {
    path: 'empresa',
    component: CascaSistema,
    canActivate: [empresaGuard],
    canActivateChild: [empresaGuard],
    // Issue #3: o painel da empresa lista os próprios projetos (substitui o provisório da #2).
    children: [
      ...ROTAS_EMPRESA_PROJETOS,
      // Issue #5: relatório COPSOQ do próprio projeto.
      {
        path: 'projetos/:projetoId/relatorio',
        loadComponent: () => import('./relatorio/relatorio-pagina'),
        data: { papel: 'empresa' },
        title: titulo('Relatório do projeto'),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
