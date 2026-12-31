import type { Routes } from '@angular/router';
import { SiteInstitucional } from './site/site-institucional';

export const APP_ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: SiteInstitucional },
  {
    path: 'sistema',
    loadChildren: () => import('./sistema/sistema.routes').then((m) => m.SISTEMA_ROUTES),
  },
  { path: '**', redirectTo: '' },
];
