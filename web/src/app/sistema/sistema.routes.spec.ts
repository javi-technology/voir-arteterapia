import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ContasApi } from './admin/contas.api';
import { ProvedorAuth, type UsuarioProvedor } from './auth/provedor-auth';
import { ADMIN_PROVEDOR, EMPRESA_A_PROVEDOR, ProvedorAuthFalso } from './auth/provedor-auth-falso';
import { SISTEMA_ROUTES } from './sistema.routes';

async function navegar(url: string, sessao: UsuarioProvedor | null): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'sistema', children: SISTEMA_ROUTES }]),
      { provide: ProvedorAuth, useClass: ProvedorAuthFalso },
      { provide: ContasApi, useValue: { listar: () => of([]) } },
    ],
  });
  (TestBed.inject(ProvedorAuth) as ProvedorAuthFalso).emitir(sessao);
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
