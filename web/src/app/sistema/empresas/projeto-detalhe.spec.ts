import { ProjetoDetalhe } from './projeto-detalhe';
import { montar, paresDl, porTexto, PROJETO, texto } from './testes';

const rotas = [
  { path: 'sistema/admin/empresas/:empresaId/projetos/:projetoId', component: ProjetoDetalhe },
  {
    path: 'sistema/empresa/projetos/:projetoId',
    component: ProjetoDetalhe,
    data: { area: 'empresa' },
  },
];
const URL_ADMIN = '/api/admin/empresas/e1/projetos/p1';

async function abrirAdmin(projeto = PROJETO) {
  const m = await montar(rotas, '/sistema/admin/empresas/e1/projetos/p1');
  m.http.expectOne(URL_ADMIN).flush({ projeto });
  await m.harness.fixture.whenStable();
  return m;
}

const botoes = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => texto(b));

describe('ProjetoDetalhe (admin)', () => {
  it('mostra nome, status, período e criação', async () => {
    const { el } = await abrirAdmin();

    expect(texto(el.querySelector('h1'))).toBe('Clima 2027');
    expect(texto(el)).toContain('Ativo');
    expect(paresDl(el)).toEqual({
      'Período de coleta': '01/03/2027 a 31/03/2027',
      'Criado em': '16/01/2027',
    });
    expect(porTexto(el, 'a', '← Voltar para a empresa').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1',
    );
    expect(porTexto(el, 'a', 'Editar projeto').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1/projetos/p1/editar',
    );
  });

  it('encerrar pede confirmação e envia status encerrado', async () => {
    const { harness, http, el } = await abrirAdmin();

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    http.expectNone(URL_ADMIN);
    porTexto(el, 'button', 'Confirmar encerramento').click();

    const req = http.expectOne({ method: 'PATCH', url: URL_ADMIN });
    expect(req.request.body).toEqual({ status: 'encerrado' });
    req.flush({ projeto: { ...PROJETO, status: 'encerrado' } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Projeto encerrado.');
    expect(botoes(el)).toContain('Reabrir projeto');
  });

  it('reabrir recusado por empresa encerrada mostra o motivo', async () => {
    const { harness, http, el } = await abrirAdmin({ ...PROJETO, status: 'encerrado' });

    porTexto(el, 'button', 'Reabrir projeto').click();
    const req = http.expectOne({ method: 'PATCH', url: URL_ADMIN });
    expect(req.request.body).toEqual({ status: 'ativo' });
    req.flush({ erro: 'empresa_inativa' }, { status: 409, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/empresa está encerrada/);
  });
});

describe('ProjetoDetalhe (empresa)', () => {
  it('lê pela área da empresa e não oferece ações de gestão', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa/projetos/p1');
    http.expectOne({ method: 'GET', url: '/api/empresa/projetos/p1' }).flush({ projeto: PROJETO });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Clima 2027');
    expect(botoes(el)).toEqual([]);
    expect([...el.querySelectorAll('a')].map((a) => texto(a))).toEqual(['← Seus projetos']);
    expect(porTexto(el, 'a', '← Seus projetos').getAttribute('href')).toBe('/sistema/empresa');
  });

  it('projeto de outra empresa (404 da api) mostra não encontrado', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa/projetos/p9');
    http
      .expectOne('/api/empresa/projetos/p9')
      .flush({ erro: 'nao_encontrado' }, { status: 404, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/Não encontrado/);
  });
});
