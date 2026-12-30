import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../auth/provedor-auth-falso';
import type { UsuarioProvedor } from '../auth/provedor-auth';
import { CascaSistema } from './casca-sistema';

async function abrir(sessao: UsuarioProvedor) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'sistema/entrar', children: [] },
        { path: 'sistema/area', component: CascaSistema, children: [] },
      ]),
      provideProvedorAuthFalso(),
    ],
  });
  const provedor = TestBed.inject(ProvedorAuthFalso);
  provedor.emitir(sessao);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/sistema/area', CascaSistema);
  harness.detectChanges();
  return { harness, provedor, el: harness.routeNativeElement as HTMLElement };
}

const texto = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('CascaSistema (cabeçalho das áreas logadas)', () => {
  it('tem link para pular ao conteúdo, cabeçalho e main', async () => {
    const { el } = await abrir(ADMIN_PROVEDOR);

    expect(texto(el.querySelector('a'))).toBe('Ir para o conteúdo');
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('main#principal router-outlet')).not.toBeNull();
  });

  it('mostra quem está conectado e o papel (admin)', async () => {
    const { el } = await abrir(ADMIN_PROVEDOR);

    expect(texto(el.querySelector('header'))).toContain('admin@voir.test');
    expect(texto(el.querySelector('header'))).toContain('Equipe Voir');
  });

  it('mostra o papel empresa', async () => {
    const { el } = await abrir(EMPRESA_A_PROVEDOR);

    expect(texto(el.querySelector('header'))).toContain('rh@empresa-a.test');
    expect(texto(el.querySelector('header'))).toContain('Empresa');
  });

  it('o admin tem navegação para Contas de acesso; a empresa não', async () => {
    const admin = await abrir(ADMIN_PROVEDOR);
    expect([...admin.el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))).toContain(
      '/sistema/admin/contas',
    );

    TestBed.resetTestingModule();
    const empresa = await abrir(EMPRESA_A_PROVEDOR);
    expect(empresa.el.querySelector('a[href="/sistema/admin/contas"]')).toBeNull();
  });

  it('o admin tem navegação para Empresas (issue #3); a empresa não', async () => {
    const admin = await abrir(ADMIN_PROVEDOR);
    const empresas = [...admin.el.querySelectorAll('nav a')].find(
      (a) => a.getAttribute('href') === '/sistema/admin/empresas',
    );
    expect(texto(empresas)).toBe('Empresas');

    TestBed.resetTestingModule();
    const empresa = await abrir(EMPRESA_A_PROVEDOR);
    expect(empresa.el.querySelector('a[href="/sistema/admin/empresas"]')).toBeNull();
  });

  it('Sair encerra a sessão e leva ao login com a confirmação', async () => {
    const { el, harness, provedor } = await abrir(ADMIN_PROVEDOR);
    const sair = [...el.querySelectorAll('button')].find((b) => texto(b) === 'Sair');

    sair?.click();
    await harness.fixture.whenStable();

    expect(provedor.saidas).toBe(1);
    expect(TestBed.inject(Router).url).toBe('/sistema/entrar?motivo=saiu');
  });
});
