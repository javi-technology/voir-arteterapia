import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { appConfig } from './app.config';
import { Responder } from './features/coleta/responder';
import { APP_ROUTES } from './app.routes';
import { SiteInstitucional } from './features/site/site-institucional';
import {
  ADMIN_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from './core/auth/provedor-auth-falso';

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function configurar() {
  TestBed.configureTestingModule({
    providers: [provideRouter(APP_ROUTES), provideProvedorAuthFalso()],
  });
}

describe('rotas do app', () => {
  it('a raiz mostra o site institucional', async () => {
    configurar();
    const harness = await RouterTestingHarness.create();

    const pagina = await harness.navigateByUrl('/', SiteInstitucional);

    expect(pagina).toBeInstanceOf(SiteInstitucional);
  });

  it('/sistema carrega as rotas do sistema sob demanda (lazy)', () => {
    const sistema = APP_ROUTES.find((r) => r.path === 'sistema');

    expect(sistema?.loadChildren).toBeTypeOf('function');
    expect(sistema?.component).toBeUndefined();
  });

  it('/sistema sem sessão leva ao login', async () => {
    configurar();
    const harness = await RouterTestingHarness.create();
    const provedor = TestBed.inject(ProvedorAuthFalso);
    provedor.emitir(null);

    await harness.navigateByUrl('/sistema');

    expect(TestBed.inject(Router).url).toBe('/sistema/entrar');
  });

  it('/responder/:token abre o questionário público, sem guard de login (issue #4)', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(APP_ROUTES),
        provideProvedorAuthFalso(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(ProvedorAuthFalso).emitir(null);
    const harness = await RouterTestingHarness.create();

    const pagina = await harness.navigateByUrl('/responder/tk-1', Responder);

    expect(pagina).toBeInstanceOf(Responder);
    expect(TestBed.inject(Router).url).toBe('/responder/tk-1');
    TestBed.inject(HttpTestingController).expectOne('/api/coleta/tk-1');
    const rota = APP_ROUTES.find((r) => r.path === 'responder/:token');
    expect(rota?.canActivate).toBeUndefined();
    expect(rota?.loadComponent).toBeTypeOf('function');
  });

  it('caminho desconhecido volta para a raiz', async () => {
    configurar();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/nao-existe');

    expect(TestBed.inject(Router).url).toBe('/');
  });
});

describe('App (raiz)', () => {
  it('só hospeda o roteador', async () => {
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('router-outlet')).not.toBeNull();
  });

  it('a configuração do app liga o HttpClient ao interceptor de auth', async () => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting(), provideProvedorAuthFalso()],
    });
    TestBed.inject(ProvedorAuthFalso).emitir(ADMIN_PROVEDOR);

    const resposta = firstValueFrom(TestBed.inject(HttpClient).get('/api/auth/eu'));
    await new Promise((r) => setTimeout(r, 0));
    const req = TestBed.inject(HttpTestingController).expectOne('/api/auth/eu');
    req.flush({});
    await resposta;

    expect(req.request.headers.get('Authorization')).toBe('Bearer id-token-teste');
  });
});
