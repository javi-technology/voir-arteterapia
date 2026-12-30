import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { ProvedorAuth } from './provedor-auth';
import { ADMIN_PROVEDOR, ProvedorAuthFalso } from './provedor-auth-falso';

function montar() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: ProvedorAuth, useClass: ProvedorAuthFalso },
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    controle: TestBed.inject(HttpTestingController),
    provedor: TestBed.inject(ProvedorAuth) as ProvedorAuthFalso,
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

    for (const url of ['https://exemplo.test/api/x', '/apix', '/outra']) {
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
