import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ContasApi } from './admin/contas.api';
import type { UsuarioProvedor } from './auth/provedor-auth';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from './auth/provedor-auth-falso';
import { EmpresasApi } from './empresas/empresas.api';
import { EMPRESA, PROJETO } from './empresas/testes';
import { SISTEMA_ROUTES } from './sistema.routes';

async function navegar(url: string, sessao: UsuarioProvedor | null): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'sistema', children: SISTEMA_ROUTES }]),
      provideProvedorAuthFalso(),
      { provide: ContasApi, useValue: { listar: () => of([]) } },
      {
        provide: EmpresasApi,
        useValue: {
          listarEmpresas: () => of([EMPRESA]),
          obterEmpresa: () => of(EMPRESA),
          listarProjetos: () => of([PROJETO]),
          obterProjeto: () => of(PROJETO),
          minhaEmpresa: () => of(EMPRESA),
          meusProjetos: () => of([PROJETO]),
          meuProjeto: () => of(PROJETO),
        },
      },
    ],
  });
  TestBed.inject(ProvedorAuthFalso).emitir(sessao);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return TestBed.inject(Router).url;
}

describe('rotas do sistema (proteção por papel)', () => {
  it.each([
    ['/sistema/admin', null, '/sistema/entrar?retorno=%2Fsistema%2Fadmin'],
    ['/sistema/admin', EMPRESA_A_PROVEDOR, '/sistema/acesso-negado'],
    ['/sistema/admin', ADMIN_PROVEDOR, '/sistema/admin'],
    ['/sistema/admin/contas', ADMIN_PROVEDOR, '/sistema/admin/contas'],
    ['/sistema/admin/contas', EMPRESA_A_PROVEDOR, '/sistema/acesso-negado'],
    ['/sistema/empresa', null, '/sistema/entrar?retorno=%2Fsistema%2Fempresa'],
    ['/sistema/empresa', ADMIN_PROVEDOR, '/sistema/acesso-negado'],
    ['/sistema/empresa', EMPRESA_A_PROVEDOR, '/sistema/empresa'],
    ['/sistema', ADMIN_PROVEDOR, '/sistema/admin'],
    ['/sistema/entrar', EMPRESA_A_PROVEDOR, '/sistema/empresa'],
    // Issue #3: empresas e projetos sob os guards de papel.
    ['/sistema/admin/empresas', ADMIN_PROVEDOR, '/sistema/admin/empresas'],
    ['/sistema/admin/empresas', EMPRESA_A_PROVEDOR, '/sistema/acesso-negado'],
    ['/sistema/admin/empresas', null, '/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fempresas'],
    ['/sistema/admin/empresas/e1/projetos/p1', EMPRESA_A_PROVEDOR, '/sistema/acesso-negado'],
    [
      '/sistema/admin/empresas/e1/projetos/p1',
      ADMIN_PROVEDOR,
      '/sistema/admin/empresas/e1/projetos/p1',
    ],
    ['/sistema/empresa/projetos/p1', EMPRESA_A_PROVEDOR, '/sistema/empresa/projetos/p1'],
    ['/sistema/empresa/projetos/p1', ADMIN_PROVEDOR, '/sistema/acesso-negado'],
    ['/sistema/qualquer', null, '/sistema/entrar'],
  ] as const)('%s com sessão %# termina em %s', async (url, sessao, destino) => {
    expect(await navegar(url, sessao)).toBe(destino);
  });

  it('todas as páginas têm título', () => {
    const semTitulo = SISTEMA_ROUTES.flatMap((r) => [r, ...(r.children ?? [])]).filter(
      (r) => (r.component ?? r.loadComponent) && !r.children && !r.title,
    );

    expect(semTitulo).toEqual([]);
  });
});
