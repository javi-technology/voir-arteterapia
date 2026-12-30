import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  provideRouter,
  Router,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { adminGuard, empresaGuard, entradaGuard, inicioSistemaGuard } from './auth.guards';
import type { UsuarioProvedor } from './provedor-auth';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from './provedor-auth-falso';

const SEM_PAPEL: UsuarioProvedor = { uid: 'u', email: 'x@y.test', claims: {} };

async function rodar(
  guard: CanActivateFn,
  sessao: UsuarioProvedor | null,
  url = '/sistema/admin/contas',
): Promise<string | true> {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideProvedorAuthFalso()],
  });
  const provedor = TestBed.inject(ProvedorAuthFalso);
  const router = TestBed.inject(Router);
  const resultado = TestBed.runInInjectionContext(() =>
    // Os guards só leem `url` do estado; os snapshots completos não importam aqui.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
  );
  // A sessão chega depois: o guard precisa esperar o provedor responder.
  provedor.emitir(sessao);
  const valor = await (resultado as Promise<boolean | UrlTree>);
  if (valor instanceof UrlTree) return router.serializeUrl(valor);
  expect(valor).toBe(true);
  return true;
}

describe('adminGuard', () => {
  it('deixa o admin entrar', async () => {
    expect(await rodar(adminGuard, ADMIN_PROVEDOR)).toBe(true);
  });

  it('manda quem não entrou para o login, guardando para onde voltar', async () => {
    expect(await rodar(adminGuard, null)).toBe(
      '/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas',
    );
  });

  it('mostra acesso negado para a empresa', async () => {
    expect(await rodar(adminGuard, EMPRESA_A_PROVEDOR)).toBe('/sistema/acesso-negado');
  });

  it('mostra acesso negado para conta sem papel', async () => {
    expect(await rodar(adminGuard, SEM_PAPEL)).toBe('/sistema/acesso-negado');
  });
});

describe('empresaGuard', () => {
  it('deixa a empresa entrar', async () => {
    expect(await rodar(empresaGuard, EMPRESA_A_PROVEDOR, '/sistema/empresa')).toBe(true);
  });

  it('manda quem não entrou para o login', async () => {
    expect(await rodar(empresaGuard, null, '/sistema/empresa')).toBe(
      '/sistema/entrar?retorno=%2Fsistema%2Fempresa',
    );
  });

  it('mostra acesso negado para o admin (a área da empresa é só dela)', async () => {
    expect(await rodar(empresaGuard, ADMIN_PROVEDOR, '/sistema/empresa')).toBe(
      '/sistema/acesso-negado',
    );
  });
});

describe('entradaGuard (página de login)', () => {
  it('mostra o login para quem não entrou', async () => {
    expect(await rodar(entradaGuard, null, '/sistema/entrar')).toBe(true);
  });

  it('leva quem já entrou para a página do seu papel', async () => {
    expect(await rodar(entradaGuard, ADMIN_PROVEDOR, '/sistema/entrar')).toBe('/sistema/admin');
    TestBed.resetTestingModule();
    expect(await rodar(entradaGuard, EMPRESA_A_PROVEDOR, '/sistema/entrar')).toBe(
      '/sistema/empresa',
    );
  });

  it('mostra o login para conta sem papel (pode trocar de conta)', async () => {
    expect(await rodar(entradaGuard, SEM_PAPEL, '/sistema/entrar')).toBe(true);
  });
});

describe('inicioSistemaGuard (/sistema)', () => {
  it.each([
    [null, '/sistema/entrar'],
    [ADMIN_PROVEDOR, '/sistema/admin'],
    [EMPRESA_A_PROVEDOR, '/sistema/empresa'],
    [SEM_PAPEL, '/sistema/acesso-negado'],
  ])('redireciona conforme a sessão (%#)', async (sessao, destino) => {
    expect(await rodar(inicioSistemaGuard, sessao, '/sistema')).toBe(destino);
  });
});
