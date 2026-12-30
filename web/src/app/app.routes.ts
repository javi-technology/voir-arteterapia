import type { Routes } from '@angular/router';
import { SiteInstitucional } from './site/site-institucional';

/** STUB da issue #2 (dona do router do app); no merge vale a versão da #2. */
export const APP_ROUTES: Routes = [
  { path: '', component: SiteInstitucional, pathMatch: 'full' },
  { path: 'sistema', loadChildren: () => import('./sistema/sistema.routes') },
  { path: '**', redirectTo: '' },
];
