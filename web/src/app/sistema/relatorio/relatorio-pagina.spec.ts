import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Title } from '@angular/platform-browser';
import RelatorioPagina from './relatorio-pagina';
import type { RelatorioDoProjeto, ResultadoDimensao } from './relatorio.tipos';

function dimensao(
  id: string,
  nome: string,
  pontuacao: number | null,
  faixa: ResultadoDimensao['faixa'],
  sentido: ResultadoDimensao['sentido'] = 'maior-melhor',
): ResultadoDimensao {
  return { id, nome, sentido, pontuacao, faixa, respondentes: pontuacao === null ? 3 : 23 };
}

const LIBERADO: RelatorioDoProjeto = {
  empresa: { id: 'emp-a', nomeFantasia: 'Padaria Aurora' },
  projeto: {
    id: 'proj-a',
    nome: 'Clima 2026',
    inicioColeta: '2026-03-02',
    fimColeta: '2026-03-27',
    status: 'encerrado',
    situacao: 'encerrado',
  },
  questionario: { id: 'q', versao: 'placeholder-1' },
  configuracao: {
    limiarMinimoRespondentes: 5,
    faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
    rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
  },
  geradoEm: '2026-04-02T15:00:00.000Z',
  resultado: {
    status: 'liberado',
    totalRespondentes: 23,
    dimensoes: [
      dimensao('sentido', 'Sentido do trabalho', 82.6, 'favoravel'),
      dimensao('ritmo', 'Ritmo de trabalho', 71.2, 'risco', 'maior-pior'),
      dimensao('influencia', 'Influência no trabalho', 46.9, 'intermediario'),
      dimensao('ofensivos', 'Comportamentos ofensivos', null, null, 'maior-pior'),
    ],
    resumo: { favoravel: 1, intermediario: 1, risco: 1 },
  },
};

const URL_EMPRESA = '/api/empresa/projetos/proj-a/relatorio';

function texto(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

const ROTAS = [
  {
    path: 'sistema/admin/empresas/:empresaId/projetos/:projetoId/relatorio',
    component: RelatorioPagina,
    data: { papel: 'admin' },
  },
  {
    path: 'sistema/empresa/projetos/:projetoId/relatorio',
    component: RelatorioPagina,
    data: { papel: 'empresa' },
  },
];

async function montar(url = '/sistema/empresa/projetos/proj-a/relatorio') {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(ROTAS)],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const http = TestBed.inject(HttpTestingController);
  const el = harness.routeNativeElement as HTMLElement;
  const atualizar = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  return { http, el, atualizar, harness };
}

describe('RelatorioPagina', () => {
  it('mostra o carregamento enquanto a api responde', async () => {
    const { el, http } = await montar();

    expect(texto(el)).toContain('Carregando relatório');
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne(URL_EMPRESA);
  });

  it('admin busca pela rota da empresa escolhida', async () => {
    const { http } = await montar('/sistema/admin/empresas/emp-a/projetos/proj-a/relatorio');

    http.expectOne('/api/admin/empresas/emp-a/projetos/proj-a/relatorio');
  });

  it('liberado: cabeçalho do projeto, resumo por faixa e cada dimensão com leitura acessível', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    // Vive dentro da casca do sistema (#2), que já tem cabeçalho e <main>.
    expect(el.querySelector('main, header')).toBeNull();
    expect(texto(el.querySelector('h1'))).toBe('Clima 2026');
    expect(texto(el)).toContain('Padaria Aurora');
    expect(texto(el)).toContain('02/03/2026 a 27/03/2026');
    expect(texto(el)).toContain('23 respondentes');
    expect(texto(el.querySelector('[data-resumo="favoravel"]'))).toContain('1 Favorável');
    expect(texto(el.querySelector('[data-resumo="risco"]'))).toContain('1 Atenção');

    const linhas = [...el.querySelectorAll('[data-dimensao]')];
    expect(linhas.map((l) => l.getAttribute('data-dimensao'))).toEqual([
      'sentido',
      'ritmo',
      'influencia',
      'ofensivos',
    ]);
    const ritmo = el.querySelector('[data-dimensao="ritmo"]');
    expect(texto(ritmo)).toContain('maior é pior');
    expect(texto(ritmo)).toContain('71,2');
    expect(texto(ritmo)).toContain('Atenção');
    expect(ritmo?.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Ritmo de trabalho, 71,2 de 100, atenção, quanto maior pior, 23 respondentes',
    );
    expect(texto(el.querySelector('[data-dimensao="ofensivos"]'))).toContain(
      'Dados insuficientes para preservar o anonimato',
    );
    expect(texto(el)).toContain('PENDENTE');
  });

  it('ordena por atenção (Atenção primeiro) e volta à ordem do questionário', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    const botao = [...el.querySelectorAll('button')].find((b) => texto(b) === 'Atenção primeiro');
    botao?.click();
    await atualizar();

    expect(botao?.getAttribute('aria-pressed')).toBe('true');
    expect(
      [...el.querySelectorAll('[data-dimensao]')].map((l) => l.getAttribute('data-dimensao')),
    ).toEqual(['ritmo', 'influencia', 'sentido', 'ofensivos']);
  });

  it('bloqueado: explica o limiar de anonimato e não oferece PDF', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush({
      ...LIBERADO,
      resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 2, limiarMinimo: 5 },
    });
    await atualizar();

    expect(texto(el)).toContain('Relatório ainda não disponível');
    expect(texto(el)).toContain('2 de 5 respostas mínimas');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('2');
    expect(texto(el)).not.toContain('Baixar PDF');
    expect(el.querySelector('[data-dimensao]')).toBeNull();
  });

  it.each([
    [404, 'Projeto não encontrado'],
    [403, 'Você não tem acesso a este relatório'],
    [500, 'Não foi possível carregar o relatório'],
  ])('erro %i mostra "%s"', async (status, mensagem) => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush({ erro: 'x' }, { status, statusText: 'erro' });
    await atualizar();

    expect(texto(el.querySelector('[role="alert"]'))).toContain(mensagem);
  });

  it('tentar de novo refaz a busca depois de uma falha', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush({}, { status: 500, statusText: 'erro' });
    await atualizar();

    [...el.querySelectorAll('button')].find((b) => texto(b) === 'Tentar de novo')?.click();
    await atualizar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    expect(texto(el.querySelector('h1'))).toBe('Clima 2026');
  });

  it('baixar PDF salva o arquivo com o nome vindo da api', async () => {
    const criar = vi.fn(() => 'blob:relatorio');
    const revogar = vi.fn();
    Object.assign(URL, { createObjectURL: criar, revokeObjectURL: revogar });
    const cliques: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      cliques.push(`${this.download}|${this.href}`);
    });
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    const botao = [...el.querySelectorAll('button')].find((b) => texto(b) === 'Baixar PDF');
    botao?.click();
    await atualizar();
    expect(texto(el)).toContain('Gerando PDF');
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(['%PDF-']), {
      headers: { 'Content-Disposition': 'attachment; filename="relatorio-copsoq-clima-2026.pdf"' },
    });
    await atualizar();

    expect(cliques).toEqual(['relatorio-copsoq-clima-2026.pdf|blob:relatorio']);
    expect(revogar).toHaveBeenCalledWith('blob:relatorio');
    expect(texto(el)).toContain('Baixar PDF');
    vi.restoreAllMocks();
  });

  it('falha no PDF avisa sem perder o relatório na tela', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    [...el.querySelectorAll('button')].find((b) => texto(b) === 'Baixar PDF')?.click();
    await atualizar();
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(), { status: 500, statusText: 'erro' });
    await atualizar();

    expect(texto(el.querySelector('[role="alert"]'))).toContain('Não foi possível gerar o PDF');
    expect(texto(el.querySelector('h1'))).toBe('Clima 2026');
  });
});

const FRASE_FAIXAS =
  'As faixas indicam por onde começar a conversa na empresa; não são um diagnóstico de pessoas.';

async function liberado(corpo: RelatorioDoProjeto = LIBERADO) {
  const m = await montar();
  m.http.expectOne(URL_EMPRESA).flush(corpo);
  await m.atualizar();
  return m;
}

const botao = (el: HTMLElement, nome: string) =>
  [...el.querySelectorAll('button')].find((b) => texto(b) === nome);

describe('RelatorioPagina: ajustes do Ateliê', () => {
  it('1. legenda das três faixas (ícone e rótulo) e a frase de contexto antes do gráfico', async () => {
    const { el } = await liberado();

    const legenda = el.querySelector('[data-legenda-faixas]');
    expect(texto(legenda)).toContain('Favorável');
    expect(texto(legenda)).toContain('Intermediário');
    expect(texto(legenda)).toContain('Atenção');
    expect(legenda?.querySelectorAll('[data-icone-faixa]')).toHaveLength(3);
    expect(texto(legenda)).toContain(FRASE_FAIXAS);
    const primeiraDimensao = el.querySelector('[data-dimensao]');
    expect(
      legenda && primeiraDimensao
        ? legenda.compareDocumentPosition(primeiraDimensao) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0,
    ).toBeTruthy();
    const comoLer = [...el.querySelectorAll('h2')].find(
      (h) => texto(h) === 'Como ler este relatório',
    );
    expect(
      comoLer && primeiraDimensao
        ? primeiraDimensao.compareDocumentPosition(comoLer) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0,
    ).toBeTruthy();
  });

  it('2 e 3. direção da escala com seta, texto normal e ≥ 14 px; rótulos das faixas ≥ 14 px', async () => {
    const { el } = await liberado();

    const direcao = el.querySelector('[data-dimensao="ritmo"] [data-direcao]');
    expect(texto(direcao)).toContain('maior é pior');
    expect(direcao?.querySelector('svg')).not.toBeNull();
    expect(direcao?.className).toContain('text-tinta');
    expect(direcao?.className).toMatch(/text-(sm|base)/);
    for (const selo of el.querySelectorAll('[data-selo-faixa]')) {
      expect(selo.className).toMatch(/text-(sm|base)/);
      expect(selo.className).not.toContain('text-xs');
    }
  });

  it('5. usa os rótulos das faixas vindos da configuração (ponto único)', async () => {
    const { el } = await liberado({
      ...LIBERADO,
      configuracao: {
        ...LIBERADO.configuracao,
        rotulosFaixas: { ...LIBERADO.configuracao.rotulosFaixas, risco: 'Alerta' },
      },
    });

    expect(texto(el.querySelector('[data-dimensao="ritmo"]'))).toContain('Alerta');
    expect(texto(el.querySelector('[data-legenda-faixas]'))).toContain('Alerta');
    expect(texto(el.querySelector('[data-resumo="risco"]'))).toContain('Alerta');
    expect(botao(el, 'Alerta primeiro')).toBeDefined();
    expect(texto(el)).not.toContain('Atenção');
  });

  it('"risco" só aparece na explicação de "Como ler"; rótulos, controles e nomes acessíveis dizem "Atenção"', async () => {
    const { el } = await liberado();

    const comoLer = el.querySelector('[data-como-ler]');
    const antes = texto(el).slice(0, texto(el).indexOf('Como ler este relatório'));
    expect(antes).not.toMatch(/risco/i);
    for (const rotulo of el.querySelectorAll('[aria-label]')) {
      expect(rotulo.getAttribute('aria-label')).not.toMatch(/risco/i);
    }
    expect(texto(comoLer)).toMatch(/é risco \(faixa “Atenção”\)/);
  });

  it('4a. cada barra tem nome acessível completo', async () => {
    const { el } = await liberado();

    expect(
      el.querySelector('[data-dimensao="sentido"] [role="img"]')?.getAttribute('aria-label'),
    ).toBe('Sentido do trabalho, 82,6 de 100, favorável, quanto maior melhor, 23 respondentes');
  });

  it('4b. ordenação é um grupo com aria-pressed, anuncia a nova ordem e mantém o foco', async () => {
    const { el, atualizar } = await liberado();

    const grupo = el.querySelector('[role="group"][aria-label="Ordenar dimensões"]');
    const riscos = botao(el, 'Atenção primeiro');
    expect(grupo?.contains(riscos ?? null)).toBe(true);
    riscos?.focus();
    riscos?.click();
    await atualizar();

    expect(riscos?.getAttribute('aria-pressed')).toBe('true');
    expect(botao(el, 'Ordem original')?.getAttribute('aria-pressed')).toBe('false');
    expect(texto(el.querySelector('[data-anuncio-ordem][role="status"]'))).toBe(
      'Dimensões ordenadas com Atenção primeiro.',
    );
    expect(document.activeElement).toBe(riscos);
  });

  it('4c. carregando usa role=status e aria-busy', async () => {
    const { el, http } = await montar();

    expect(el.querySelector('[role="status"][aria-busy="true"]')).not.toBeNull();
    http.expectOne(URL_EMPRESA);
  });

  it('4c. erro usa role=alert e leva o foco ao "Tentar de novo"', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush({}, { status: 500, statusText: 'erro' });
    await atualizar();

    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(document.activeElement).toBe(botao(el, 'Tentar de novo'));
  });

  it('4d. um h1 por tela e o título da aba traz o nome do projeto', async () => {
    const { el } = await liberado();

    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(TestBed.inject(Title).getTitle()).toBe('Relatório: Clima 2026 | Voir arteterapia');
  });

  it('4e. "Baixar PDF" anuncia o início do download em role=status, com alvo de 44 px', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { el, http, atualizar } = await liberado();

    const baixar = botao(el, 'Baixar PDF');
    expect(baixar?.className).toMatch(/min-h-1[12]/);
    baixar?.click();
    await atualizar();
    expect(texto(el.querySelector('[data-anuncio-pdf][role="status"]'))).toBe('Gerando o PDF…');
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(['%PDF-']));
    await atualizar();

    expect(texto(el.querySelector('[data-anuncio-pdf][role="status"]'))).toBe(
      'Download do PDF iniciado.',
    );
    vi.restoreAllMocks();
  });

  it('6. bloqueado com coleta aberta mostra só "Coleta em andamento"', async () => {
    const { el } = await liberado({
      ...LIBERADO,
      projeto: { ...LIBERADO.projeto, status: 'ativo', situacao: 'em-coleta' },
      resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 2, limiarMinimo: 5 },
    });

    expect(texto(el)).toContain('Coleta em andamento');
    expect(texto(el)).not.toContain('resultados parciais');
  });

  it('7. o quadro PENDENTE continua visível', async () => {
    const { el } = await liberado();

    expect(texto(el)).toContain('PENDENTE');
  });
});

describe('RelatorioPagina: auditoria antes do Prumo', () => {
  const EM_COLETA: RelatorioDoProjeto = {
    ...LIBERADO,
    projeto: {
      ...LIBERADO.projeto,
      status: 'ativo',
      situacao: 'em-coleta',
      fimColeta: '2026-04-30',
    },
    resultado: {
      status: 'bloqueado',
      motivo: 'coleta_em_andamento',
      totalRespondentes: 12,
      limiarMinimo: 5,
    },
  };

  it('coleta em andamento (decidido pelo Vinicius): mesma tela de bloqueio, só com a contagem e a data de fim', async () => {
    const { el } = await liberado(EM_COLETA);

    expect(el.querySelectorAll('[aria-labelledby="titulo-bloqueado"]')).toHaveLength(1);
    expect(texto(el)).toContain('Coleta em andamento');
    expect(texto(el)).toContain('Relatório ainda não disponível');
    expect(texto(el)).toContain('12 respostas recebidas');
    expect(texto(el)).toContain('quando a coleta terminar, em 30/04/2026');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelector('[data-dimensao]')).toBeNull();
    expect(texto(el)).not.toContain('Baixar PDF');
    expect(texto(el)).not.toContain('respostas mínimas');
  });

  it('a etiqueta usa a situação do projeto: ativo com prazo vencido aparece como "Coleta encerrada"', async () => {
    const { el } = await liberado({
      ...LIBERADO,
      projeto: { ...LIBERADO.projeto, status: 'ativo', situacao: 'encerrado' },
    });

    expect(texto(el)).toContain('Coleta encerrada');
    expect(texto(el)).not.toContain('Coleta em andamento');
  });

  it('4. duplo clique em "Baixar PDF" faz um só pedido', async () => {
    const { el, http } = await liberado();

    const baixar = botao(el, 'Baixar PDF');
    baixar?.click();
    baixar?.click();

    expect(http.match(`${URL_EMPRESA}/pdf`)).toHaveLength(1);
  });

  it('4. duplo clique em "Tentar de novo" faz um só pedido', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush({}, { status: 500, statusText: 'erro' });
    await atualizar();

    const repetir = botao(el, 'Tentar de novo');
    repetir?.click();
    repetir?.click();

    const pedidos = http.match(URL_EMPRESA);
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0]?.cancelled).toBe(false);
  });

  it('4. sair da tela com o PDF pendente cancela o pedido e não baixa nada', async () => {
    const clique = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { el, http, harness } = await liberado();

    botao(el, 'Baixar PDF')?.click();
    const pdf = http.expectOne(`${URL_EMPRESA}/pdf`);
    await harness.navigateByUrl('/sistema/admin/empresas/emp-a/projetos/proj-a/relatorio');

    expect(pdf.cancelled).toBe(true);
    expect(clique).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('4. trocar de projeto na mesma rota busca o novo projeto (paramMap, não snapshot)', async () => {
    const { el, http, harness, atualizar } = await liberado();

    await harness.navigateByUrl('/sistema/empresa/projetos/proj-b/relatorio');
    http.expectOne('/api/empresa/projetos/proj-b/relatorio').flush({
      ...LIBERADO,
      projeto: { ...LIBERADO.projeto, id: 'proj-b', nome: 'Projeto B' },
    });
    await atualizar();

    expect(harness.routeNativeElement).toBe(el);
    expect(texto(el.querySelector('h1'))).toBe('Projeto B');
    expect(
      [...el.querySelectorAll('a')]
        .find((a) => texto(a).includes('Voltar ao projeto'))
        ?.getAttribute('href'),
    ).toBe('/sistema/empresa/projetos/proj-b');
  });
});

describe('RelatorioPagina: rodada 1 do Prumo', () => {
  const AGENDADO: RelatorioDoProjeto = {
    ...LIBERADO,
    projeto: {
      ...LIBERADO.projeto,
      status: 'ativo',
      situacao: 'agendado',
      inicioColeta: '2026-05-01',
      fimColeta: '2026-05-31',
    },
    resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 0, limiarMinimo: 5 },
  };

  it('I2. admin com o projeto agendado não lê "A coleta segue aberta"', async () => {
    const { el, http, atualizar } = await montar(
      '/sistema/admin/empresas/emp-a/projetos/proj-a/relatorio',
    );
    http.expectOne('/api/admin/empresas/emp-a/projetos/proj-a/relatorio').flush(AGENDADO);
    await atualizar();

    expect(texto(el)).toContain('Coleta agendada');
    expect(texto(el)).toContain('A coleta começa em 01/05/2026');
    expect(texto(el)).not.toContain('segue aberta');
  });

  it('I2. empresa com o projeto agendado vê o início da coleta, sem "segue aberta"', async () => {
    const { el } = await liberado({
      ...AGENDADO,
      resultado: {
        status: 'bloqueado',
        motivo: 'coleta_em_andamento',
        totalRespondentes: 0,
        limiarMinimo: 5,
      },
    });

    expect(texto(el)).toContain('Coleta agendada');
    expect(texto(el)).toContain('A coleta começa em 01/05/2026');
    expect(texto(el)).not.toContain('segue aberta');
  });

  it('Ateliê. empresa em coleta lê que pode acompanhar a contagem ali', async () => {
    const { el } = await liberado({
      ...LIBERADO,
      projeto: {
        ...LIBERADO.projeto,
        status: 'ativo',
        situacao: 'em-coleta',
        fimColeta: '2026-04-30',
      },
      resultado: {
        status: 'bloqueado',
        motivo: 'coleta_em_andamento',
        totalRespondentes: 3,
        limiarMinimo: 5,
      },
    });

    expect(texto(el)).toContain('Enquanto isso, você pode acompanhar a contagem aqui.');
    expect(texto(el)).toContain('3 respostas recebidas até agora');
  });

  it('I3. trocar de projeto na mesma rota cancela o PDF pendente e limpa o estado do download', async () => {
    const clique = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { el, http, harness, atualizar } = await liberado();

    botao(el, 'Baixar PDF')?.click();
    await atualizar();
    const pdf = http.expectOne(`${URL_EMPRESA}/pdf`);
    await harness.navigateByUrl('/sistema/empresa/projetos/proj-b/relatorio');
    http.expectOne('/api/empresa/projetos/proj-b/relatorio').flush({
      ...LIBERADO,
      projeto: { ...LIBERADO.projeto, id: 'proj-b', nome: 'Projeto B' },
    });
    await atualizar();

    expect(pdf.cancelled).toBe(true);
    expect(clique).not.toHaveBeenCalled();
    expect(botao(el, 'Baixar PDF')?.disabled).toBe(false);
    expect(texto(el.querySelector('[data-anuncio-pdf]'))).toBe('');
    expect(texto(el)).not.toContain('Não foi possível gerar o PDF');
    vi.restoreAllMocks();
  });

  it('I3. erro de PDF de um projeto não aparece no outro', async () => {
    const { el, http, harness, atualizar } = await liberado();
    botao(el, 'Baixar PDF')?.click();
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(), { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(el)).toContain('Não foi possível gerar o PDF');

    await harness.navigateByUrl('/sistema/empresa/projetos/proj-b/relatorio');
    http.expectOne('/api/empresa/projetos/proj-b/relatorio').flush(LIBERADO);
    await atualizar();

    expect(texto(el)).not.toContain('Não foi possível gerar o PDF');
  });

  it.each([
    [409, 'O relatório não está mais disponível para download. Recarregue a página.'],
    [403, 'Você não tem acesso a este PDF.'],
    [404, 'Projeto não encontrado. Confira o endereço.'],
    [500, 'Não foi possível gerar o PDF. Tente de novo em instantes.'],
  ])('S1. falha %i no PDF mostra "%s"', async (status, mensagem) => {
    const { el, http, atualizar } = await liberado();

    botao(el, 'Baixar PDF')?.click();
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(), { status, statusText: 'erro' });
    await atualizar();

    expect(texto(el.querySelector('[role="alert"]'))).toBe(mensagem);
  });

  it('S1. revoga a URL do blob mesmo se o clique no link falhar', async () => {
    const revogar = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: revogar });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('bloqueado pelo navegador');
    });
    const { el, http, atualizar } = await liberado();

    botao(el, 'Baixar PDF')?.click();
    http.expectOne(`${URL_EMPRESA}/pdf`).flush(new Blob(['%PDF-']));
    await atualizar();

    expect(revogar).toHaveBeenCalledWith('blob:x');
    vi.restoreAllMocks();
  });

  it('S4. sobretítulo "Relatório COPSOQ II" em creme (7,77:1 sobre o verde), não em caramelo', async () => {
    const { el } = await liberado();

    const sobretitulo = [...el.querySelectorAll('p')].find(
      (p) => texto(p) === 'Relatório COPSOQ II',
    );
    expect(sobretitulo?.className).toContain('text-creme');
    expect(sobretitulo?.className).not.toContain('caramelo');
  });

  it('S5. título da aba volta ao genérico quando o estado não está pronto', async () => {
    const { http, harness, atualizar } = await liberado();
    expect(TestBed.inject(Title).getTitle()).toBe('Relatório: Clima 2026 | Voir arteterapia');

    await harness.navigateByUrl('/sistema/empresa/projetos/nao-existe/relatorio');
    expect(TestBed.inject(Title).getTitle()).toBe('Relatório do projeto | Voir arteterapia');
    http
      .expectOne('/api/empresa/projetos/nao-existe/relatorio')
      .flush({ erro: 'x' }, { status: 404, statusText: 'erro' });
    await atualizar();

    expect(TestBed.inject(Title).getTitle()).toBe('Relatório do projeto | Voir arteterapia');
  });
});

describe('RelatorioPagina: projeto pausado (empresa encerrada)', () => {
  const PAUSADO: RelatorioDoProjeto = {
    ...LIBERADO,
    projeto: { ...LIBERADO.projeto, status: 'ativo', situacao: 'pausado', fimColeta: '2026-04-30' },
    resultado: {
      status: 'bloqueado',
      motivo: 'coleta_pausada',
      totalRespondentes: 6,
      limiarMinimo: 5,
    },
  };

  it('empresa vê "Coleta pausada: empresa encerrada", sem datas de início ou fim da coleta', async () => {
    const { el } = await liberado(PAUSADO);

    expect(el.querySelectorAll('[aria-labelledby="titulo-bloqueado"]')).toHaveLength(1);
    expect(texto(el)).toContain('Coleta pausada: empresa encerrada');
    expect(texto(el)).toContain('6 respostas recebidas até agora');
    expect(texto(el)).not.toMatch(/termina em|terminar, em|começa em|segue aberta/);
    expect(el.querySelector('[data-dimensao]')).toBeNull();
    expect(texto(el)).not.toContain('Baixar PDF');
  });

  it('a etiqueta do cabeçalho diz "Coleta pausada"', async () => {
    const { el } = await liberado(PAUSADO);

    expect(texto(el.querySelector('[aria-label="Dados do projeto"]'))).toContain('Coleta pausada');
    expect(texto(el)).not.toContain('Coleta em andamento');
  });

  it('admin no pausado abaixo do limiar não lê "segue aberta"', async () => {
    const { el } = await liberado({
      ...PAUSADO,
      resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 2, limiarMinimo: 5 },
    });

    expect(texto(el)).toContain('Coleta pausada: empresa encerrada');
    expect(texto(el)).not.toMatch(/segue aberta|começa em/);
  });
});
