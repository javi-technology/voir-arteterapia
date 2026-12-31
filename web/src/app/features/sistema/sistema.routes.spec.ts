import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ContasApi } from './admin/contas.api';
import type { UsuarioProvedor } from '../../core/auth/provedor-auth';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../../core/auth/provedor-auth-falso';
import { EmpresasApi } from './empresas/empresas.api';
import { EMPRESA, PROJETO } from './empresas/testes';
import { SISTEMA_ROUTES } from './sistema.routes';

/** Issue #3: telas de empresas e projetos leem a api; nos testes de rota, uma falsa. */
const EMPRESAS_API_FALSA = {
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
};

async function navegar(url: string, sessao: UsuarioProvedor | null): Promise<string> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'sistema', children: SISTEMA_ROUTES }]),
      provideProvedorAuthFalso(),
      { provide: ContasApi, useValue: { listar: () => of([]) } },
      EMPRESAS_API_FALSA,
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

async function abrirTela(url: string, sessao: UsuarioProvedor | null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'sistema', children: SISTEMA_ROUTES }]),
      provideProvedorAuthFalso(),
      { provide: ContasApi, useValue: { listar: () => of([]) } },
      EMPRESAS_API_FALSA,
    ],
  });
  TestBed.inject(ProvedorAuthFalso).emitir(sessao);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  harness.detectChanges();
  await harness.fixture.whenStable();
  return {
    el: harness.fixture.nativeElement as HTMLElement,
    titulo: TestBed.inject(Title).getTitle(),
    url: TestBed.inject(Router).url,
  };
}

const textoDe = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('cada tela do sistema: um único h1 e título de aba próprio', () => {
  it.each([
    ['/sistema/entrar', null, 'Entrar | Voir arteterapia', 'Entrar no sistema'],
    [
      '/sistema/admin',
      ADMIN_PROVEDOR,
      'Painel da equipe | Voir arteterapia',
      'Painel da equipe Voir',
    ],
    [
      '/sistema/admin/contas',
      ADMIN_PROVEDOR,
      'Contas de acesso | Voir arteterapia',
      'Contas de acesso das empresas',
    ],
    [
      '/sistema/empresa',
      EMPRESA_A_PROVEDOR,
      'Painel da empresa | Voir arteterapia',
      // Issue #3: o painel da empresa tem o nome da empresa como h1.
      'Alfa Cuidados',
    ],
    [
      '/sistema/admin/empresas',
      ADMIN_PROVEDOR,
      'Empresas clientes | Voir arteterapia',
      'Empresas clientes',
    ],
    [
      '/sistema/admin/empresas/e1',
      ADMIN_PROVEDOR,
      'Alfa Cuidados | Voir arteterapia',
      'Alfa Cuidados',
    ],
    [
      '/sistema/admin/empresas/nova',
      ADMIN_PROVEDOR,
      'Cadastrar empresa | Voir arteterapia',
      'Cadastrar empresa',
    ],
    [
      '/sistema/admin/empresas/e1/editar',
      ADMIN_PROVEDOR,
      'Editar Alfa Cuidados | Voir arteterapia',
      'Editar Alfa Cuidados',
    ],
    [
      '/sistema/admin/empresas/e1/projetos/novo',
      ADMIN_PROVEDOR,
      'Novo projeto | Voir arteterapia',
      'Novo projeto',
    ],
    [
      '/sistema/admin/empresas/e1/projetos/p1',
      ADMIN_PROVEDOR,
      'Clima 2027 | Voir arteterapia',
      'Clima 2027',
    ],
    [
      '/sistema/admin/empresas/e1/projetos/p1/editar',
      ADMIN_PROVEDOR,
      'Editar Clima 2027 | Voir arteterapia',
      'Editar Clima 2027',
    ],
    [
      '/sistema/empresa/projetos/p1',
      EMPRESA_A_PROVEDOR,
      'Clima 2027 | Voir arteterapia',
      'Clima 2027',
    ],
    [
      '/sistema/acesso-negado',
      EMPRESA_A_PROVEDOR,
      'Acesso não permitido | Voir arteterapia',
      'Acesso não permitido',
    ],
  ] as const)('%s', async (url, sessao, titulo, h1) => {
    const tela = await abrirTela(url, sessao);

    expect(tela.url).toBe(url);
    expect(tela.titulo).toBe(titulo);
    const titulos = tela.el.querySelectorAll('h1');
    expect(titulos).toHaveLength(1);
    expect(textoDe(titulos[0])).toBe(h1);
  });
});

describe('acesso negado com o cabeçalho da área da pessoa logada', () => {
  it('admin na área da empresa vê o próprio cabeçalho: papel, e-mail, menu e Sair', async () => {
    const tela = await abrirTela('/sistema/empresa', ADMIN_PROVEDOR);
    const cabecalho = tela.el.querySelector('header');

    expect(tela.url).toBe('/sistema/acesso-negado');
    expect(textoDe(cabecalho)).toContain('Equipe Voir');
    expect(textoDe(cabecalho)).toContain('admin@voir.test');
    expect(cabecalho?.querySelector('a[href="/sistema/admin/contas"]')).not.toBeNull();
    expect([...(cabecalho?.querySelectorAll('button') ?? [])].map(textoDe)).toContain('Sair');
    expect(tela.el.querySelector('main#principal h1')).not.toBeNull();
  });

  it('empresa na área do admin vê o cabeçalho da empresa', async () => {
    const tela = await abrirTela('/sistema/admin/contas', EMPRESA_A_PROVEDOR);
    const cabecalho = tela.el.querySelector('header');

    expect(tela.url).toBe('/sistema/acesso-negado');
    expect(textoDe(cabecalho)).toContain('Empresa');
    expect(textoDe(cabecalho)).toContain('rh@empresa-a.test');
    expect([...(cabecalho?.querySelectorAll('button') ?? [])].map(textoDe)).toContain('Sair');
  });
});

describe('acesso negado sem sessão', () => {
  it('espera a sessão ser conhecida e não mostra Sair para quem não entrou', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'sistema', children: SISTEMA_ROUTES }]),
        provideProvedorAuthFalso(),
        { provide: ContasApi, useValue: { listar: () => of([]) } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    let terminou = false;
    const navegacao = harness.navigateByUrl('/sistema/acesso-negado').then(() => {
      terminou = true;
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(terminou).toBe(false);

    TestBed.inject(ProvedorAuthFalso).emitir(null);
    await navegacao;
    harness.detectChanges();
    const el = harness.fixture.nativeElement as HTMLElement;

    expect(textoDe(el.querySelector('h1'))).toBe('Acesso não permitido');
    expect([...el.querySelectorAll('button')].map(textoDe)).not.toContain('Sair');
  });
});
