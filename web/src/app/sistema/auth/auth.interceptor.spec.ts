import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from './provedor-auth-falso';
import { REQUISICAO_PUBLICA } from './requisicao-publica';

function montar() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideProvedorAuthFalso(),
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    controle: TestBed.inject(HttpTestingController),
    provedor: TestBed.inject(ProvedorAuthFalso),
    router: TestBed.inject(Router),
  };
}

/** Espera o interceptor (assíncrono, busca o token) despachar a requisição. */
const esperar = () => new Promise((r) => setTimeout(r, 0));

describe('authInterceptor', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('anexa Authorization: Bearer <idToken> nas chamadas para /api', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);

    const resposta = firstValueFrom(http.get('/api/auth/eu'));
    await esperar();
    const req = controle.expectOne('/api/auth/eu');
    req.flush({ ok: true });
    await resposta;

    expect(req.request.headers.get('Authorization')).toBe('Bearer id-token-teste');
  });

  it('não anexa token fora de /api (nunca vaza para outros domínios)', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);

    for (const url of [
      'https://exemplo.test/api/x',
      '//exemplo.test/api/x',
      '/apix',
      '/api-falso',
      '/outra',
    ]) {
      const resposta = firstValueFrom(http.get(url));
      await esperar();
      const req = controle.expectOne(url);
      req.flush({});
      await resposta;
      expect(req.request.headers.has('Authorization')).toBe(false);
    }
  });

  it('não anexa nada sem sessão', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(null);

    const resposta = firstValueFrom(http.get('/api/health'));
    await esperar();
    const req = controle.expectOne('/api/health');
    req.flush({});
    await resposta;

    expect(req.request.headers.has('Authorization')).toBe(false);
  });

  it('em 401 da api encerra a sessão e leva ao login com aviso de sessão expirada', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    controle
      .expectOne('/api/admin/contas')
      .flush({ erro: 'token_invalido' }, { status: 401, statusText: 'Unauthorized' });

    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();
    expect(provedor.saidas).toBe(1);
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
  });

  it('em 403 não encerra a sessão (a tela trata o acesso negado)', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    controle
      .expectOne('/api/admin/contas')
      .flush({ erro: 'sem_permissao' }, { status: 403, statusText: 'Forbidden' });

    await expect(resposta).rejects.toMatchObject({ status: 403 });
    expect(provedor.saidas).toBe(0);
  });
});

describe('authInterceptor: falhas de sessão (I1)', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('se renovar o token falha com sessão ativa, encerra a sessão e avisa sessão expirada', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.obterToken = () => Promise.reject(new Error('auth/user-disabled'));
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await expect(firstValueFrom(http.get('/api/admin/contas'))).rejects.toThrow();
    await esperar();

    controle.expectNone('/api/admin/contas');
    expect(provedor.saidas).toBe(1);
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
  });

  it('se o token falha sem sessão ativa, não mexe na navegação', async () => {
    const { http, provedor, router } = montar();
    provedor.emitir(null);
    provedor.obterToken = () => Promise.reject(new Error('sem sessão'));
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await expect(firstValueFrom(http.get('/api/auth/eu'))).rejects.toThrow();
    await esperar();

    expect(provedor.saidas).toBe(0);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('em 401, redireciona mesmo se encerrar a sessão falhar', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.sair = () => {
      provedor.saidas++;
      return Promise.reject(new Error('falhou'));
    };
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    controle
      .expectOne('/api/admin/contas')
      .flush({ erro: 'token_invalido' }, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    expect(provedor.saidas).toBe(1);
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
  });

  it('401 que chega depois de a pessoa sair não sobrescreve o aviso de saída', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    await TestBed.inject(AuthService).sair();
    controle
      .expectOne('/api/admin/contas')
      .flush({ erro: 'token_invalido' }, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    expect(provedor.saidas).toBe(1);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('dois 401 em paralelo encerram a sessão e redirecionam uma vez só', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const r1 = firstValueFrom(http.get('/api/a'));
    const r2 = firstValueFrom(http.get('/api/b'));
    await esperar();
    for (const url of ['/api/a', '/api/b']) {
      controle.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    }
    await Promise.allSettled([r1, r2]);
    await esperar();

    expect(provedor.saidas).toBe(1);
    expect(navegar).toHaveBeenCalledTimes(1);
  });
});

describe('authInterceptor: respostas atrasadas de uma sessão anterior', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('401 tardio da conta A depois de trocar para a conta B mantém a sessão B e não redireciona', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    provedor.emitir(EMPRESA_A_PROVEDOR);
    controle
      .expectOne('/api/admin/contas')
      .flush({ erro: 'token_invalido' }, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    const auth = TestBed.inject(AuthService);
    expect(provedor.saidas).toBe(0);
    expect(auth.usuario()?.uid).toBe('uid-a');
    expect(auth.estado()).toBe('autenticado');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('401 tardio de um login anterior da mesma conta (saiu e entrou de novo) também é ignorado', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    provedor.emitir(null);
    provedor.emitir(ADMIN_PROVEDOR);
    controle.expectOne('/api/admin/contas').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    expect(provedor.saidas).toBe(0);
    expect(TestBed.inject(AuthService).estado()).toBe('autenticado');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('erro tardio ao obter o token da sessão anterior é ignorado', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    let falhar: (erro: unknown) => void = () => undefined;
    provedor.obterToken = () =>
      new Promise<string | null>((_resolver, rejeitar) => {
        falhar = rejeitar;
      });
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    provedor.emitir(EMPRESA_A_PROVEDOR);
    falhar(new Error('auth/user-token-expired'));
    await expect(resposta).rejects.toThrow();
    await esperar();

    controle.expectNone('/api/admin/contas');
    expect(provedor.saidas).toBe(0);
    expect(TestBed.inject(AuthService).usuario()?.uid).toBe('uid-a');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('401 da sessão atual (depois de uma troca) continua encerrando e redirecionando uma vez', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.emitir(EMPRESA_A_PROVEDOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/empresa/x'));
    await esperar();
    controle.expectOne('/api/empresa/x').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    expect(provedor.saidas).toBe(1);
    expect(navegar).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
  });
});

describe('authInterceptor: sessão atual falhando enquanto uma saída anterior está em voo', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('401 da sessão B enquanto a expiração de A ainda está em voo encerra B e redireciona', async () => {
    const { http, controle, provedor, router } = montar();
    const auth = TestBed.inject(AuthService);
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    void auth.expirarSessao(auth.geracaoSessao()); // A expirando (provedor.sair() pendente)
    provedor.emitir(EMPRESA_A_PROVEDOR);

    const resposta = firstValueFrom(http.get('/api/empresa/x'));
    await esperar();
    controle.expectOne('/api/empresa/x').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    expect(provedor.saidas).toBe(2);
    provedor.concluirSaida(1); // só a saída de B conclui; a de A continua pendente
    await esperar();

    expect(auth.usuario()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
    provedor.concluirSaida();
  });

  it('erro de token da sessão B enquanto a expiração de A ainda está em voo encerra B e redireciona', async () => {
    const { http, controle, provedor, router } = montar();
    const auth = TestBed.inject(AuthService);
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    void auth.expirarSessao(auth.geracaoSessao());
    provedor.emitir(EMPRESA_A_PROVEDOR);
    provedor.obterToken = () => Promise.reject(new Error('auth/user-token-expired'));

    await expect(firstValueFrom(http.get('/api/empresa/x'))).rejects.toThrow();
    provedor.concluirSaida(1);
    await esperar();

    controle.expectNone('/api/empresa/x');
    expect(auth.usuario()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
    provedor.concluirSaida();
  });

  it('401 que chega enquanto a pessoa está saindo não redireciona para sessão expirada', async () => {
    const { http, controle, provedor, router } = montar();
    const auth = TestBed.inject(AuthService);
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    const saindo = auth.sair();
    controle.expectOne('/api/admin/contas').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();
    provedor.concluirSaida();
    await saindo;
    await esperar();

    expect(provedor.saidas).toBe(1);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('401 de uma requisição feita sem sessão não encerra a sessão B que entrou depois', async () => {
    const { http, controle, provedor, router } = montar();
    provedor.emitir(null);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/publica'));
    await esperar();
    provedor.emitir(EMPRESA_A_PROVEDOR);
    controle.expectOne('/api/publica').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    await esperar();

    expect(provedor.saidas).toBe(0);
    expect(TestBed.inject(AuthService).usuario()?.uid).toBe('uid-a');
    expect(navegar).not.toHaveBeenCalled();
  });
});

describe('authInterceptor: logout voluntário de B durante a expiração de A (Lupa)', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('401 de A, B entra e sai pelo Sair, e só depois a saída de A conclui: não redireciona para sessão expirada', async () => {
    const { http, controle, provedor, router } = montar();
    const auth = TestBed.inject(AuthService);
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas(1); // só a saída de A fica pendente
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const resposta = firstValueFrom(http.get('/api/admin/contas'));
    await esperar();
    controle.expectOne('/api/admin/contas').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(resposta).rejects.toMatchObject({ status: 401 });
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
    await auth.entrar('rh@empresa-a.test', 'x');
    await esperar();
    await auth.sair(); // a casca leva a ?motivo=saiu
    provedor.concluirSaida();
    await esperar();

    expect(auth.estado()).toBe('anonimo');
    expect(navegar).not.toHaveBeenCalledWith(['/sistema/entrar'], {
      queryParams: { motivo: 'sessao-expirada' },
    });
  });
});

describe('authInterceptor: rotas públicas da coleta (B1)', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  const publicas = [
    { metodo: 'GET', url: '/api/coleta/tk-1' },
    { metodo: 'POST', url: '/api/coleta/tk-1/respostas' },
  ] as const;

  for (const { metodo, url } of publicas) {
    it(`${metodo} ${url}: com sessão ativa, não anexa Authorization nem busca token`, async () => {
      const { http, controle, provedor } = montar();
      provedor.emitir(ADMIN_PROVEDOR);
      const obterToken = vi.spyOn(provedor, 'obterToken');
      const observar = vi.spyOn(provedor, 'observar');

      const resposta = firstValueFrom(http.request(metodo, url, { body: {} }));
      await esperar();
      const req = controle.expectOne(url);
      req.flush({});
      await resposta;

      expect(req.request.headers.has('Authorization')).toBe(false);
      expect(obterToken).not.toHaveBeenCalled();
      // Nem chega a criar o AuthService (o respondente não carrega o SDK do Auth).
      expect(observar).not.toHaveBeenCalled();
    });

    it(`${metodo} ${url}: se obterToken falha, a requisição sai e ninguém é levado ao login`, async () => {
      const { http, controle, provedor, router } = montar();
      provedor.emitir(ADMIN_PROVEDOR);
      TestBed.inject(AuthService);
      const obterToken = vi.fn(() => Promise.reject(new Error('auth/user-disabled')));
      provedor.obterToken = obterToken;
      const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const resposta = firstValueFrom(http.request(metodo, url, { body: {} }));
      await esperar();
      controle.expectOne(url).flush({ erro: 'x' }, { status: 401, statusText: 'Unauthorized' });
      await expect(resposta).rejects.toMatchObject({ status: 401 });
      await esperar();

      expect(obterToken).not.toHaveBeenCalled();
      expect(provedor.saidas).toBe(0);
      expect(navegar).not.toHaveBeenCalled();
    });
  }

  it('requisição marcada com REQUISICAO_PUBLICA passa sem token, mesmo fora de /api/coleta/', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const obterToken = vi.spyOn(provedor, 'obterToken');

    const resposta = firstValueFrom(
      http.get('/api/outra', { context: new HttpContext().set(REQUISICAO_PUBLICA, true) }),
    );
    await esperar();
    const req = controle.expectOne('/api/outra');
    req.flush({});
    await resposta;

    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(obterToken).not.toHaveBeenCalled();
  });

  it('rotas autenticadas da coleta (admin e empresa) continuam levando o token', async () => {
    const { http, controle, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);

    for (const url of [
      '/api/admin/empresas/e/projetos/p/coleta',
      '/api/empresa/projetos/p/coleta',
      '/api/coletas',
    ]) {
      const resposta = firstValueFrom(http.get(url));
      await esperar();
      const req = controle.expectOne(url);
      req.flush({});
      await resposta;
      expect(req.request.headers.get('Authorization')).toBe('Bearer id-token-teste');
    }
  });
});
