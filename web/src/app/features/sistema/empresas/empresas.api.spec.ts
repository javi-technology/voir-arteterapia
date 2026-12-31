import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { EmpresasApi, type Empresa, type Projeto } from './empresas.api';

const empresa: Empresa = {
  id: 'e1',
  nomeFantasia: 'Alfa',
  razaoSocial: 'Alfa Ltda',
  cnpj: null,
  contatoNome: 'Ana',
  contatoEmail: 'ana@alfa.com',
  ativa: true,
  criadaEm: '2027-01-15T12:00:00.000Z',
};
const projeto: Projeto = {
  id: 'p1',
  empresaId: 'e1',
  nome: 'Clima',
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
  status: 'ativo',
  criadoEm: '2027-01-15T12:00:00.000Z',
  situacao: 'agendado',
  motivoEncerramento: null,
  empresaAtiva: true,
};

describe('EmpresasApi', () => {
  let api: EmpresasApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(EmpresasApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('admin: lista, cria, consulta e altera empresas em /api/admin/empresas', async () => {
    const lista = firstValueFrom(api.listarEmpresas());
    http.expectOne({ method: 'GET', url: '/api/admin/empresas' }).flush({ empresas: [empresa] });
    expect(await lista).toEqual([empresa]);

    const criada = firstValueFrom(api.criarEmpresa({ nomeFantasia: 'Alfa' }));
    const post = http.expectOne({ method: 'POST', url: '/api/admin/empresas' });
    expect(post.request.body).toEqual({ nomeFantasia: 'Alfa' });
    post.flush({ empresa });
    expect(await criada).toEqual(empresa);

    const obtida = firstValueFrom(api.obterEmpresa('e/1'));
    http.expectOne('/api/admin/empresas/e%2F1').flush({ empresa });
    expect(await obtida).toEqual(empresa);

    const alterada = firstValueFrom(api.alterarEmpresa('e1', { ativa: false }));
    const patch = http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1' });
    expect(patch.request.body).toEqual({ ativa: false });
    patch.flush({ empresa: { ...empresa, ativa: false } });
    expect((await alterada).ativa).toBe(false);
  });

  it('admin: projetos ficam sob a empresa na rota', async () => {
    const lista = firstValueFrom(api.listarProjetos('e1'));
    http.expectOne({ method: 'GET', url: '/api/admin/empresas/e1/projetos' }).flush({
      projetos: [projeto],
    });
    expect(await lista).toEqual([projeto]);

    const criado = firstValueFrom(api.criarProjeto('e1', { nome: 'Clima' }));
    http.expectOne({ method: 'POST', url: '/api/admin/empresas/e1/projetos' }).flush({ projeto });
    expect(await criado).toEqual(projeto);

    const obtido = firstValueFrom(api.obterProjeto('e1', 'p1'));
    http.expectOne({ method: 'GET', url: '/api/admin/empresas/e1/projetos/p1' }).flush({ projeto });
    expect(await obtido).toEqual(projeto);

    const alterado = firstValueFrom(api.alterarProjeto('e1', 'p1', { status: 'encerrado' }));
    http
      .expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1/projetos/p1' })
      .flush({ projeto: { ...projeto, status: 'encerrado' } });
    expect((await alterado).status).toBe('encerrado');
  });

  it('empresa: lê só pela área própria, sem id de empresa na URL', async () => {
    const minha = firstValueFrom(api.minhaEmpresa());
    http.expectOne({ method: 'GET', url: '/api/empresa' }).flush({ empresa });
    expect(await minha).toEqual(empresa);

    const projetos = firstValueFrom(api.meusProjetos());
    http.expectOne({ method: 'GET', url: '/api/empresa/projetos' }).flush({ projetos: [projeto] });
    expect(await projetos).toEqual([projeto]);

    const um = firstValueFrom(api.meuProjeto('p1'));
    http.expectOne({ method: 'GET', url: '/api/empresa/projetos/p1' }).flush({ projeto });
    expect(await um).toEqual(projeto);
  });
});
