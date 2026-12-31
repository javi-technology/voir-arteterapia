import type { Routes } from '@angular/router';
import { SiteInstitucional } from './features/site/site-institucional';

export const APP_ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: SiteInstitucional },
  {
    path: 'sistema',
    loadChildren: () => import('./features/sistema/sistema.routes').then((m) => m.SISTEMA_ROUTES),
  },
  {
    // Issue #4: questionário público por link, sem login (anônimo).
    path: 'responder/:token',
    title: 'Pesquisa | Voir arteterapia',
    loadComponent: () => import('./features/coleta/responder').then((m) => m.Responder),
  },
  { path: '**', redirectTo: '' },
];
