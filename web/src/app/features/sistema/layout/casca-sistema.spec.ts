import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../../../core/auth/provedor-auth-falso';
import type { UsuarioProvedor } from '../../../core/auth/provedor-auth';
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

describe('CascaSistema: navegação e marca', () => {
  it('marca o item atual do menu com aria-current="page"', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'sistema/admin',
            component: CascaSistema,
            children: [
              { path: '', children: [] },
              { path: 'contas', children: [] },
            ],
          },
        ]),
        provideProvedorAuthFalso(),
      ],
    });
    TestBed.inject(ProvedorAuthFalso).emitir(ADMIN_PROVEDOR);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/sistema/admin/contas');
    harness.detectChanges();
    const el = harness.fixture.nativeElement as HTMLElement;

    const atuais = [...el.querySelectorAll('nav a[aria-current="page"]')];
    expect(atuais.map((a) => a.getAttribute('href'))).toEqual(['/sistema/admin/contas']);
    expect(el.querySelector('nav a[href="/sistema/admin"]')?.hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it('esconde o menu enquanto houver um item só (empresa)', async () => {
    const { el } = await abrir(EMPRESA_A_PROVEDOR);

    expect(el.querySelector('nav')).toBeNull();
  });

  it('a marca leva ao site institucional com rótulo acessível', async () => {
    const { el } = await abrir(ADMIN_PROVEDOR);
    const marca = el.querySelector('header a[href="/"]');

    expect(marca?.getAttribute('aria-label')).toBe('Voir arteterapia, voltar ao site');
  });
});

describe('CascaSistema sem sessão', () => {
  it('não mostra Sair nem identificação quando ninguém está conectado', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sistema/area', component: CascaSistema, children: [] }]),
        provideProvedorAuthFalso(),
      ],
    });
    TestBed.inject(ProvedorAuthFalso).emitir(null);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/sistema/area', CascaSistema);
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;

    expect([...el.querySelectorAll('button')].map((b) => texto(b))).not.toContain('Sair');
    expect(texto(el.querySelector('header'))).not.toContain('Sem acesso');
  });
});
