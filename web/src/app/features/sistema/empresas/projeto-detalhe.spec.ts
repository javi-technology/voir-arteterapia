import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import type { Projeto } from './empresas.api';
import { ProjetoDetalhe } from './projeto-detalhe';
import { montar, nomeDoGrupo, paresDl, porTexto, PROJETO, texto, textoAcessivel } from './testes';

const rotas = [
  { path: 'sistema/admin/empresas/:empresaId/projetos/:projetoId', component: ProjetoDetalhe },
  {
    path: 'sistema/empresa/projetos/:projetoId',
    component: ProjetoDetalhe,
    data: { area: 'empresa' },
  },
];
const URL_ADMIN = '/api/admin/empresas/e1/projetos/p1';
const EM_COLETA: Projeto = { ...PROJETO, situacao: 'em-coleta' };
const ENCERRADO_PRAZO: Projeto = { ...PROJETO, situacao: 'encerrado', motivoEncerramento: 'prazo' };
const ENCERRADO_EQUIPE: Projeto = {
  ...PROJETO,
  status: 'encerrado',
  situacao: 'encerrado',
  motivoEncerramento: 'equipe',
};

async function abrirAdmin(projeto = PROJETO, estado?: Record<string, unknown>) {
  const m = await montar(rotas, '/sistema/admin/empresas/e1/projetos/p1', estado);
  m.http.expectOne(URL_ADMIN).flush({ projeto });
  await m.harness.fixture.whenStable();
  return m;
}

const botoes = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => texto(b));
const situacao = (el: HTMLElement) => textoAcessivel(el.querySelector('[data-situacao]'));

describe('ProjetoDetalhe (admin)', () => {
  it('mostra nome, situação, período e criação, e título de aba com o nome (3c)', async () => {
    const { el } = await abrirAdmin();

    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(texto(el.querySelector('h1'))).toBe('Clima 2027');
    expect(TestBed.inject(Title).getTitle()).toBe('Clima 2027 | Voir arteterapia');
    expect(situacao(el)).toBe('Agendado');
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

  it('situação "Em coleta" com ícone próprio', async () => {
    const { el } = await abrirAdmin(EM_COLETA);

    expect(situacao(el)).toBe('Em coleta');
    expect(el.querySelector('[data-situacao] [aria-hidden="true"]')).not.toBeNull();
  });

  it('encerrado mostra o motivo: pela equipe ou fim do prazo', async () => {
    const equipe = await abrirAdmin(ENCERRADO_EQUIPE);
    expect(situacao(equipe.el)).toBe('Encerrado');
    expect(texto(equipe.el)).toContain('Encerrado pela equipe');

    TestBed.resetTestingModule();
    const prazo = await abrirAdmin({
      ...PROJETO,
      situacao: 'encerrado',
      motivoEncerramento: 'prazo',
    });
    expect(texto(prazo.el)).toContain('Coleta terminou em 31/03/2027');
  });

  it('encerrar abre confirmação inline (role=group com nome) e o foco vai para Cancelar (2, 3a, 3b)', async () => {
    const { harness, http, el } = await abrirAdmin(EM_COLETA);
    document.body.appendChild(el);

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();

    http.expectNone(URL_ADMIN);
    const grupo = el.querySelector('[role="group"]');
    expect(nomeDoGrupo(grupo)).toBe(
      'Encerrar Clima 2027? A coleta também é encerrada: ninguém mais responde. Você pode reabrir depois.',
    );
    expect(document.activeElement).toBe(porTexto(el, 'button', 'Cancelar'));
  });

  it('cancelar fecha a confirmação e devolve o foco ao Encerrar projeto (3a)', async () => {
    const { harness, el } = await abrirAdmin(EM_COLETA);
    document.body.appendChild(el);

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Cancelar').click();
    await harness.fixture.whenStable();

    expect(el.querySelector('[role="group"]')).toBeNull();
    expect(document.activeElement).toBe(porTexto(el, 'button', 'Encerrar projeto'));
  });

  it('confirmar envia status encerrado e anuncia "Projeto encerrado." em role=status (3e)', async () => {
    const { harness, http, el } = await abrirAdmin(EM_COLETA);

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Confirmar encerramento').click();

    const req = http.expectOne({ method: 'PATCH', url: URL_ADMIN });
    expect(req.request.body).toEqual({ status: 'encerrado' });
    req.flush({ projeto: ENCERRADO_EQUIPE });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Projeto encerrado.');
    expect(botoes(el)).toContain('Reabrir projeto');
  });

  it('reabrir não pede confirmação; recusa por empresa encerrada mostra o motivo', async () => {
    const { harness, http, el } = await abrirAdmin(ENCERRADO_EQUIPE);

    porTexto(el, 'button', 'Reabrir projeto').click();
    const req = http.expectOne({ method: 'PATCH', url: URL_ADMIN });
    expect(req.request.body).toEqual({ status: 'ativo' });
    req.flush({ erro: 'empresa_inativa' }, { status: 409, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/empresa está encerrada/);
  });

  it('empresa encerrada: selo "Pausado" e "Coleta pausada: empresa encerrada" no detalhe', async () => {
    const { el } = await abrirAdmin({ ...PROJETO, situacao: 'pausado', empresaAtiva: false });

    expect(situacao(el)).toBe('Pausado');
    expect(texto(el)).toContain('Coleta pausada: empresa encerrada');
  });

  const REATIVE = 'Reative a empresa para editar o projeto ou retomar a coleta.';
  const links = (el: HTMLElement) => [...el.querySelectorAll('a')].map((a) => texto(a));

  it('empresa encerrada, projeto pausado: sem Editar projeto, orienta reativar e mantém Encerrar (I1-R3)', async () => {
    const { el } = await abrirAdmin({ ...PROJETO, situacao: 'pausado', empresaAtiva: false });

    expect(links(el)).not.toContain('Editar projeto');
    expect(texto(el)).toContain(REATIVE);
    expect(botoes(el)).toContain('Encerrar projeto');
  });

  it('"Reative a empresa" é link para a página da empresa, onde fica "Reativar empresa" (Ateliê)', async () => {
    const { el } = await abrirAdmin({ ...PROJETO, situacao: 'pausado', empresaAtiva: false });

    const link = [...el.querySelectorAll('a')].find((a) => texto(a) === 'Reative a empresa');
    expect(link?.getAttribute('href')).toBe('/sistema/admin/empresas/e1');
    expect(texto(link?.closest('p') ?? null)).toBe(REATIVE);
  });

  it('empresa encerrada, projeto encerrado pela equipe: sem Editar nem Reabrir (I1-R3)', async () => {
    const { el } = await abrirAdmin({ ...ENCERRADO_EQUIPE, empresaAtiva: false });

    expect(links(el)).not.toContain('Editar projeto');
    expect(botoes(el)).not.toContain('Reabrir projeto');
    expect(texto(el)).toContain(REATIVE);
  });

  it('empresa encerrada, projeto encerrado por prazo: não manda editar o período (I1-R3)', async () => {
    const { el } = await abrirAdmin({ ...ENCERRADO_PRAZO, empresaAtiva: false });

    expect(links(el)).not.toContain('Editar projeto');
    expect(texto(el)).not.toContain('Para retomar a coleta, edite o período.');
    expect(texto(el)).toContain(REATIVE);
  });

  it('encerrar um projeto pausado leva o foco à orientação de reativar (I1-R3)', async () => {
    const { harness, http, el } = await abrirAdmin({
      ...PROJETO,
      situacao: 'pausado',
      empresaAtiva: false,
    });
    document.body.appendChild(el);

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Confirmar encerramento').click();
    http
      .expectOne({ method: 'PATCH', url: URL_ADMIN })
      .flush({ projeto: { ...ENCERRADO_EQUIPE, empresaAtiva: false } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Projeto encerrado.');
    expect(texto(document.activeElement)).toBe(REATIVE);
  });

  it('encerrado por prazo não oferece Encerrar projeto e orienta editar o período (I2)', async () => {
    const { el } = await abrirAdmin(ENCERRADO_PRAZO);

    expect(botoes(el)).not.toContain('Encerrar projeto');
    expect(texto(el)).toContain('Para retomar a coleta, edite o período.');
    expect(porTexto(el, 'a', 'Editar projeto')).toBeTruthy();
  });

  it('reabrir com o prazo vencido não anuncia "Projeto reaberto.": avisa que a coleta já terminou (I2)', async () => {
    const { harness, http, el } = await abrirAdmin({
      ...ENCERRADO_EQUIPE,
      fimColeta: '2026-01-31',
    });
    document.body.appendChild(el);

    porTexto(el, 'button', 'Reabrir projeto').click();
    http
      .expectOne({ method: 'PATCH', url: URL_ADMIN })
      .flush({ projeto: { ...ENCERRADO_PRAZO, fimColeta: '2026-01-31' } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe(
      'Projeto reaberto, mas a coleta terminou em 31/01/2026. Para retomar a coleta, edite o período.',
    );
    expect(situacao(el)).toBe('Encerrado');
    expect(botoes(el)).not.toContain('Encerrar projeto');
    expect(document.activeElement).toBe(porTexto(el, 'a', 'Editar projeto'));
  });

  it('reabrir dentro do prazo anuncia "Projeto reaberto." (I2)', async () => {
    const { harness, http, el } = await abrirAdmin(ENCERRADO_EQUIPE);

    porTexto(el, 'button', 'Reabrir projeto').click();
    http.expectOne({ method: 'PATCH', url: URL_ADMIN }).flush({ projeto: EM_COLETA });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Projeto reaberto.');
  });

  it('duplo clique em Confirmar envia um só PATCH; durante o envio Cancelar fica desabilitado (I4)', async () => {
    const { harness, http, el } = await abrirAdmin(EM_COLETA);
    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();

    const confirmar = porTexto(el, 'button', 'Confirmar encerramento');
    confirmar.click();
    confirmar.click();
    await harness.fixture.whenStable();

    const req = http.expectOne({ method: 'PATCH', url: URL_ADMIN });
    expect((porTexto(el, 'button', 'Cancelar') as HTMLButtonElement).disabled).toBe(true);
    req.flush({ projeto: ENCERRADO_EQUIPE });
  });

  it('trocar :projetoId na mesma rota recarrega o projeto, limpa a confirmação e age no novo id (I3)', async () => {
    const { harness, http, el } = await abrirAdmin(EM_COLETA);
    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();

    await harness.navigateByUrl('/sistema/admin/empresas/e1/projetos/p2');
    http
      .expectOne({ method: 'GET', url: '/api/admin/empresas/e1/projetos/p2' })
      .flush({ projeto: { ...EM_COLETA, id: 'p2', nome: 'Outro projeto' } });
    await harness.fixture.whenStable();

    const atual = harness.routeNativeElement as HTMLElement;
    expect(atual).toBe(el);
    expect(texto(atual.querySelector('h1'))).toBe('Outro projeto');
    expect(atual.querySelector('[role="group"]')).toBeNull();
    porTexto(atual, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    porTexto(atual, 'button', 'Confirmar encerramento').click();
    http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1/projetos/p2' });
  });

  it('vindo da criação, anuncia "Projeto criado." em role=status (3e)', async () => {
    const { harness, el } = await abrirAdmin(PROJETO, { aviso: 'Projeto criado.' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="status"]'))).toBe('Projeto criado.');
  });
});

describe('ProjetoDetalhe (empresa)', () => {
  it('lê pela área da empresa e não oferece ações de gestão', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa/projetos/p1');
    http
      .expectOne({ method: 'GET', url: '/api/empresa/projetos/p1' })
      .flush({ projeto: EM_COLETA });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Clima 2027');
    expect(situacao(el)).toBe('Em coleta');
    expect(botoes(el)).toEqual([]);
    expect([...el.querySelectorAll('a')].map((a) => texto(a))).toEqual([
      '← Seus projetos',
      'Ver relatório',
    ]);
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

describe('ProjetoDetalhe: relatório (issue #5)', () => {
  it('admin abre o relatório do projeto pela rota da empresa escolhida', async () => {
    const { el } = await abrirAdmin();

    expect(porTexto(el, 'a', 'Ver relatório').getAttribute('href')).toBe(
      '/sistema/admin/empresas/e1/projetos/p1/relatorio',
    );
  });

  it('empresa abre o relatório do próprio projeto', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa/projetos/p1');
    http.expectOne({ method: 'GET', url: '/api/empresa/projetos/p1' }).flush({ projeto: PROJETO });
    await harness.fixture.whenStable();

    expect(porTexto(el, 'a', 'Ver relatório').getAttribute('href')).toBe(
      '/sistema/empresa/projetos/p1/relatorio',
    );
  });
});

describe('ProjetoDetalhe: link de coleta (issue #4)', () => {
  const TOKEN = 'T'.repeat(43);
  const LINK = { token: TOKEN, aberta: true, situacao: 'aberta', caminho: `/responder/${TOKEN}` };

  it('admin vê o painel do link do projeto, com as ações de gestão da coleta', async () => {
    const { harness, http, el } = await abrirAdmin();
    http.expectOne(`${URL_ADMIN}/coleta`).flush(LINK);
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h2'))).toBe('Link de coleta');
    expect(el.querySelector<HTMLInputElement>('input[readonly]')?.value).toContain(TOKEN);
    expect(botoes(el)).toContain('Encerrar coleta');
  });

  it('empresa vê e copia o link do próprio projeto, sem ações de gestão', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa/projetos/p1');
    http.expectOne({ method: 'GET', url: '/api/empresa/projetos/p1' }).flush({ projeto: PROJETO });
    await harness.fixture.whenStable();
    http.expectOne('/api/empresa/projetos/p1/coleta').flush(LINK);
    await harness.fixture.whenStable();

    expect(el.querySelector<HTMLInputElement>('input[readonly]')?.value).toContain(TOKEN);
    expect(botoes(el)).toEqual(['Copiar link']);
  });

  it('ao encerrar o projeto, o painel recarrega a situação da coleta', async () => {
    const { harness, http, el } = await abrirAdmin();
    http.expectOne(`${URL_ADMIN}/coleta`).flush(LINK);
    await harness.fixture.whenStable();

    porTexto(el, 'button', 'Encerrar projeto').click();
    await harness.fixture.whenStable();
    porTexto(el, 'button', 'Confirmar encerramento').click();
    http
      .expectOne({ method: 'PATCH', url: URL_ADMIN })
      .flush({ projeto: { ...PROJETO, status: 'encerrado' } });
    await harness.fixture.whenStable();

    http.expectOne(`${URL_ADMIN}/coleta`).flush({ ...LINK, situacao: 'encerrada' });
    await harness.fixture.whenStable();
    expect(texto(el)).toMatch(/coleta encerrada/i);
  });
});

describe('ProjetoDetalhe: contexto do projeto no painel do link (Prumo r2, I1)', () => {
  it('empresa inativa: o painel não oferece Gerar link e explica o motivo', async () => {
    const { harness, http, el } = await abrirAdmin({
      ...PROJETO,
      situacao: 'pausado',
      empresaAtiva: false,
    });
    http
      .expectOne(`${URL_ADMIN}/coleta`)
      .flush({ token: null, aberta: false, situacao: 'sem_link', caminho: null });
    await harness.fixture.whenStable();

    expect(botoes(el)).not.toContain('Gerar link de coleta');
    expect(texto(el.querySelector('[data-motivo-acoes]'))).toMatch(/reative a empresa/i);
  });

  it('projeto encerrado à mão: o painel pede para reabrir o projeto', async () => {
    const { harness, http, el } = await abrirAdmin(ENCERRADO_EQUIPE);
    http
      .expectOne(`${URL_ADMIN}/coleta`)
      .flush({ token: null, aberta: false, situacao: 'sem_link', caminho: null });
    await harness.fixture.whenStable();

    expect(botoes(el)).not.toContain('Gerar link de coleta');
    expect(texto(el.querySelector('[data-motivo-acoes]'))).toMatch(/reabra o projeto/i);
  });
});

describe('ProjetoDetalhe: efeito de encerrar o projeto (issue #4, item 3)', () => {
  it('explica junto do botão e na confirmação que encerrar o projeto encerra também a coleta', async () => {
    const { harness, el } = await abrirAdmin();

    const botao = porTexto(el, 'button', 'Encerrar projeto');
    const efeito = el.querySelector('#' + (botao.getAttribute('aria-describedby') ?? '_'));
    expect(texto(efeito)).toBe(
      'Encerrar projeto: encerra o projeto e a coleta; ninguém mais responde.',
    );

    botao.click();
    await harness.fixture.whenStable();
    expect(texto(el)).toMatch(/a coleta também é encerrada: ninguém mais responde/i);
  });
});
