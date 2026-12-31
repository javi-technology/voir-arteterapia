import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ContasApi } from './contas.api';

const CONTA = { uid: 'c1', email: 'rh@a.test', empresaId: 'emp-a', ativa: true };

function montar() {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  return { api: TestBed.inject(ContasApi), controle: TestBed.inject(HttpTestingController) };
}

describe('ContasApi', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  it('lista as contas', async () => {
    const { api, controle } = montar();

    const resposta = firstValueFrom(api.listar());
    controle.expectOne({ method: 'GET', url: '/api/admin/contas' }).flush({ contas: [CONTA] });

    expect(await resposta).toEqual([CONTA]);
  });

  it('cria conta de empresa', async () => {
    const { api, controle } = montar();

    const resposta = firstValueFrom(api.criar({ email: 'rh@a.test', empresaId: 'emp-a' }));
    const req = controle.expectOne({ method: 'POST', url: '/api/admin/contas' });
    req.flush({ conta: CONTA, linkDefinicaoSenha: 'https://link' });

    expect(req.request.body).toEqual({ email: 'rh@a.test', empresaId: 'emp-a' });
    expect(await resposta).toEqual({ conta: CONTA, linkDefinicaoSenha: 'https://link' });
  });

  it('ativa ou desativa', async () => {
    const { api, controle } = montar();

    const resposta = firstValueFrom(api.definirAtiva('c1', false));
    const req = controle.expectOne({ method: 'PATCH', url: '/api/admin/contas/c1' });
    req.flush({ conta: { ...CONTA, ativa: false } });

    expect(req.request.body).toEqual({ ativa: false });
    expect((await resposta).ativa).toBe(false);
  });

  it('gera novo link de senha (uid codificado na URL)', async () => {
    const { api, controle } = montar();

    const resposta = firstValueFrom(api.gerarLink('c/1'));
    controle
      .expectOne({ method: 'POST', url: '/api/admin/contas/c%2F1/link-senha' })
      .flush({ linkDefinicaoSenha: 'https://novo', validadeLinkHoras: 1, linkUsoUnico: true });

    expect(await resposta).toEqual({
      linkDefinicaoSenha: 'https://novo',
      validadeLinkHoras: 1,
      linkUsoUnico: true,
    });
  });
});
