import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ColetaApi, erroDaColeta } from './coleta.api';
import { HttpErrorResponse } from '@angular/common/http';

describe('ColetaApi', () => {
  let api: ColetaApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ColetaApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('busca o questionário público pelo token, codificando o token na URL', async () => {
    const resposta = firstValueFrom(api.obterQuestionario('ab/c'));
    const req = http.expectOne('/api/coleta/ab%2Fc');
    expect(req.request.method).toBe('GET');
    req.flush({ empresa: 'E', projeto: 'P', questionario: {} });

    expect(await resposta).toEqual({ empresa: 'E', projeto: 'P', questionario: {} });
  });

  it('envia só { respostas } no corpo, sem nenhum outro campo', async () => {
    const enviado = firstValueFrom(api.enviarRespostas('tk', { a: 1 }));
    const req = http.expectOne('/api/coleta/tk/respostas');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ respostas: { a: 1 } });
    req.flush({ ok: true }, { status: 201, statusText: 'Created' });

    await enviado;
  });

  it('admin: consulta, abre e encerra o link do projeto da empresa', () => {
    const base = '/api/admin/empresas/e%201/projetos/p1/coleta';
    api.obterLinkAdmin('e 1', 'p1').subscribe();
    api.abrirColeta('e 1', 'p1').subscribe();
    api.encerrarColeta('e 1', 'p1').subscribe();

    expect(http.expectOne(base).request.method).toBe('GET');
    expect(http.expectOne(`${base}/abrir`).request.method).toBe('POST');
    expect(http.expectOne(`${base}/encerrar`).request.method).toBe('POST');
    http
      .match(() => true)
      .forEach((r) => {
        r.flush({});
      });
  });

  it('empresa: consulta o link do próprio projeto (sem empresaId na URL)', () => {
    api.obterLinkEmpresa('p1').subscribe();

    expect(http.expectOne('/api/empresa/projetos/p1/coleta').request.method).toBe('GET');
    http
      .match(() => true)
      .forEach((r) => {
        r.flush({});
      });
  });
});

describe('erroDaColeta', () => {
  const falha = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

  it('lê o código { erro } da api e os itens que faltam', () => {
    expect(erroDaColeta(falha(410, { erro: 'coleta_encerrada' }))).toEqual({
      codigo: 'coleta_encerrada',
      faltando: [],
    });
    expect(
      erroDaColeta(falha(400, { erro: 'respostas_incompletas', faltando: ['a', 'b'] })),
    ).toEqual({ codigo: 'respostas_incompletas', faltando: ['a', 'b'] });
  });

  it('sem resposta da api (rede) ou corpo inesperado vira falha_de_rede ou erro_inesperado', () => {
    expect(erroDaColeta(falha(0, null)).codigo).toBe('falha_de_rede');
    expect(erroDaColeta(falha(500, 'html')).codigo).toBe('erro_inesperado');
    expect(erroDaColeta(new Error('x')).codigo).toBe('erro_inesperado');
  });
});
