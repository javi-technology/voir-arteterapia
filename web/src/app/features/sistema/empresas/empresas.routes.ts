import type { Routes } from '@angular/router';

const titulo = (pagina: string) => `${pagina} | Voir arteterapia`;

/** Filhas de `/sistema/admin` (sob adminGuard): empresas clientes e projetos. */
export const ROTAS_ADMIN_EMPRESAS: Routes = [
  {
    path: 'empresas',
    title: titulo('Empresas clientes'),
    loadComponent: () => import('./admin-empresas-lista').then((m) => m.AdminEmpresasLista),
  },
  {
    path: 'empresas/nova',
    title: titulo('Cadastrar empresa'),
    loadComponent: () => import('./empresa-formulario').then((m) => m.EmpresaFormulario),
  },
  {
    path: 'empresas/:empresaId',
    title: titulo('Empresa'),
    loadComponent: () => import('./admin-empresa-detalhe').then((m) => m.AdminEmpresaDetalhe),
  },
  {
    path: 'empresas/:empresaId/editar',
    title: titulo('Editar empresa'),
    loadComponent: () => import('./empresa-formulario').then((m) => m.EmpresaFormulario),
  },
  {
    path: 'empresas/:empresaId/projetos/novo',
    title: titulo('Novo projeto'),
    loadComponent: () => import('./projeto-formulario').then((m) => m.ProjetoFormulario),
  },
  {
    path: 'empresas/:empresaId/projetos/:projetoId',
    title: titulo('Projeto'),
    loadComponent: () => import('./projeto-detalhe').then((m) => m.ProjetoDetalhe),
  },
  {
    path: 'empresas/:empresaId/projetos/:projetoId/editar',
    title: titulo('Editar projeto'),
    loadComponent: () => import('./projeto-formulario').then((m) => m.ProjetoFormulario),
  },
];

/** Filhas de `/sistema/empresa` (sob empresaGuard): só leitura dos próprios dados. */
export const ROTAS_EMPRESA_PROJETOS: Routes = [
  {
    path: '',
    title: titulo('Painel da empresa'),
    loadComponent: () => import('./empresa-painel').then((m) => m.EmpresaPainel),
  },
  {
    path: 'projetos/:projetoId',
    title: titulo('Projeto'),
    data: { area: 'empresa' },
    loadComponent: () => import('./projeto-detalhe').then((m) => m.ProjetoDetalhe),
  },
];
