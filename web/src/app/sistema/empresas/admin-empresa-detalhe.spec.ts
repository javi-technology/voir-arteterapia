import { AdminEmpresaDetalhe } from './admin-empresa-detalhe';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  EMPRESA,
  montar,
  nomeAcessivel,
  nomeDoGrupo,
  paresDl,
  porTexto,
  PROJETO,
  texto,
} from './testes';

const rotas = [{ path: 'sistema/admin/empresas/:empresaId', component: AdminEmpresaDetalhe }];
const URL_EMPRESA = '/api/admin/empresas/e1';
const URL_PROJETOS = '/api/admin/empresas/e1/projetos';

async function abrir(empresa = EMPRESA, projetos = [PROJETO], estado?: Record<string, unknown>) {
  const m = await montar(rotas, '/sistema/admin/empresas/e1', estado);
  m.http.expectOne(URL_EMPRESA).flush({ empresa });
  m.http.expectOne(URL_PROJETOS).flush({ projetos });
  await m.harness.fixture.whenStable();
  return m;
}

describe('AdminEmpresaDetalhe', () => {
  it('mostra os dados da empresa com rótulos', async () => {
    const { el } = await abrir();

    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(texto(el.querySelector('h1'))).toBe('Alfa Cuidados');
    expect(TestBed.inject(Title).getTitle()).toBe('Alfa Cuidados | Voir arteterapia');
    expect(paresDl(el)).toEqual({
      'Razão social': 'Alfa Cuidados Ltda',
      CNPJ: '11.222.333/0001-81',
      Contato: 'Ana Lima',
      'E-mail do contato': 'ana@alfa.com',
      'Cadastrada em': '15/01/2027',
    });
    expect(texto(el)).toContain('Ativa');
    expect(porTexto(el, 'a', 'Editar dados').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1/editar',
    );
  });

  it('lista os projetos da empresa com período e status, e o atalho para criar', async () => {
    const { el } = await abrir(EMPRESA, [
      { ...PROJETO, situacao: 'em-coleta' },
      {
        ...PROJETO,
        id: 'p2',
        nome: 'Pulso',
        status: 'encerrado',
        situacao: 'encerrado',
        motivoEncerramento: 'equipe',
      },
    ]);

    const itens = el.querySelectorAll('section li');
    expect(itens).toHaveLength(2);
    expect(texto(itens[0])).toContain('01/03/2027 a 31/03/2027');
    expect(texto(itens[0])).toContain('Em coleta');
    expect(texto(itens[1])).toContain('Encerrado pela equipe');
    expect([...itens].map((i) => nomeAcessivel(i.querySelector('a')))).toEqual([
      'Clima 2027, em coleta',
      'Pulso, encerrado',
    ]);
    expect(porTexto(el, 'a', 'Clima 2027, em coleta').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1/projetos/p1',
    );
    expect(porTexto(el, 'a', 'Novo projeto').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1/projetos/novo',
    );
  });

  it('sem projetos mostra estado vazio com o próximo passo (4)', async () => {
    const { el } = await abrir(EMPRESA, []);

    expect(texto(el)).toContain('Nenhum projeto ainda. Crie o primeiro para preparar a coleta.');
  });

  it('confirmação inline de encerrar: role=group com nome e foco no Cancelar (3a, 3b)', async () => {
    const { harness, el } = await abrir();
    document.body.appendChild(el);

    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();

    expect(nomeDoGrupo(el.querySelector('[role="group"]'))).toMatch(
      /^Encerrar Alfa Cuidados\? A empresa continua vendo os próprios projetos/,
    );
    expect(document.activeElement).toBe(porTexto(el, 'button', 'Cancelar'));

    porTexto(el, 'button', 'Cancelar').click();
    await harness.fixture.whenStable();

    expect(el.querySelector('[role="group"]')).toBeNull();
    expect(document.activeElement).toBe(porTexto(el, 'button', 'Encerrar empresa'));
  });

  it('vindo do cadastro, anuncia "Empresa criada." em role=status (3e)', async () => {
    const { harness, el } = await abrir(EMPRESA, [PROJETO], { aviso: 'Empresa criada.' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Empresa criada.');
  });

  it('encerrar pede confirmação, envia ativa: false e anuncia o resultado', async () => {
    const { harness, http, el } = await abrir();

    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();
    http.expectNone(URL_EMPRESA);
    expect(texto(el)).toMatch(/continua vendo os próprios projetos/);

    porTexto(el, 'button', 'Cancelar').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Confirmar encerramento').click();

    const req = http.expectOne({ method: 'PATCH', url: URL_EMPRESA });
    expect(req.request.body).toEqual({ ativa: false });
    req.flush({ empresa: { ...EMPRESA, ativa: false } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Empresa encerrada.');
    expect(texto(el)).toContain('Encerrada');
    expect(porTexto(el, 'button', 'Reativar empresa')).toBeTruthy();
  });

  it('encerrar ou reativar recarrega os projetos: a situação muda para "pausado" e volta', async () => {
    const { harness, http, el } = await abrir(EMPRESA, [{ ...PROJETO, situacao: 'em-coleta' }]);

    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Confirmar encerramento').click();
    http.expectOne({ method: 'PATCH', url: URL_EMPRESA }).flush({
      empresa: { ...EMPRESA, ativa: false },
    });
    http.expectOne(URL_PROJETOS).flush({ projetos: [{ ...PROJETO, situacao: 'pausado' }] });
    await harness.fixture.whenStable();

    expect(nomeAcessivel(el.querySelector('li a'))).toBe(
      'Clima 2027, coleta pausada: empresa encerrada',
    );

    porTexto(el, 'button', 'Reativar empresa').click();
    http.expectOne({ method: 'PATCH', url: URL_EMPRESA }).flush({ empresa: EMPRESA });
    http.expectOne(URL_PROJETOS).flush({ projetos: [{ ...PROJETO, situacao: 'em-coleta' }] });
    await harness.fixture.whenStable();

    expect(nomeAcessivel(el.querySelector('li a'))).toBe('Clima 2027, em coleta');
  });

  it('empresa encerrada não oferece novo projeto e pode ser reativada', async () => {
    const { harness, http, el } = await abrir({ ...EMPRESA, ativa: false });

    expect([...el.querySelectorAll('a')].some((a) => texto(a) === 'Novo projeto')).toBe(false);
    expect(texto(el)).toContain(
      'Reative a empresa para editar os dados ou criar, editar e reabrir projetos.',
    );
    // B3, decidido pelo Vinicius: empresa inativa fica só leitura.
    expect([...el.querySelectorAll('a')].some((a) => texto(a) === 'Editar dados')).toBe(false);

    porTexto(el, 'button', 'Reativar empresa').click();
    const req = http.expectOne({ method: 'PATCH', url: URL_EMPRESA });
    expect(req.request.body).toEqual({ ativa: true });
    req.flush({ empresa: EMPRESA });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Empresa reativada.');
  });

  it('duplo clique em Confirmar envia um só PATCH; durante o envio Cancelar fica desabilitado (I4)', async () => {
    const { harness, http, el } = await abrir();
    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();

    const confirmar = porTexto(el, 'button', 'Confirmar encerramento');
    confirmar.click();
    confirmar.click();
    await harness.fixture.whenStable();

    const req = http.expectOne({ method: 'PATCH', url: URL_EMPRESA });
    expect((porTexto(el, 'button', 'Cancelar') as HTMLButtonElement).disabled).toBe(true);
    req.flush({ empresa: { ...EMPRESA, ativa: false } });
  });

  it('trocar :empresaId na mesma rota recarrega empresa e projetos e limpa a confirmação (I3)', async () => {
    const { harness, http, el } = await abrir();
    porTexto(el, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();

    await harness.navigateByUrl('/sistema/admin/empresas/e2');
    http
      .expectOne('/api/admin/empresas/e2')
      .flush({ empresa: { ...EMPRESA, id: 'e2', nomeFantasia: 'Beta Saúde' } });
    http.expectOne('/api/admin/empresas/e2/projetos').flush({ projetos: [] });
    await harness.fixture.whenStable();

    const atual = harness.routeNativeElement as HTMLElement;
    expect(atual).toBe(el);
    expect(texto(atual.querySelector('h1'))).toContain('Beta Saúde');
    expect(atual.querySelector('[role="group"]')).toBeNull();
    porTexto(atual, 'button', 'Encerrar empresa').click();
    await harness.fixture.whenStable();
    porTexto(atual, 'button', 'Confirmar encerramento').click();
    http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e2' });
  });

  it('falha ao alterar mostra alerta', async () => {
    const { harness, http, el } = await abrir({ ...EMPRESA, ativa: false });

    porTexto(el, 'button', 'Reativar empresa').click();
    http.expectOne(URL_EMPRESA).flush(null, { status: 403, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/não tem permissão/);
  });

  it('empresa inexistente mostra erro', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1');
    http.expectOne(URL_EMPRESA).flush({ erro: 'nao_encontrado' }, { status: 404, statusText: 'x' });
    http
      .expectOne(URL_PROJETOS)
      .flush({ erro: 'nao_encontrado' }, { status: 404, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/Não encontrado/);
  });
});
