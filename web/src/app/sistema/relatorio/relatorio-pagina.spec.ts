import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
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
  },
  questionario: { id: 'q', versao: 'placeholder-1' },
  configuracao: {
    limiarMinimoRespondentes: 5,
    faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
    rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Risco' },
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
  return { http, el, atualizar };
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
    expect(texto(el.querySelector('[data-resumo="risco"]'))).toContain('1 Risco');

    const linhas = [...el.querySelectorAll('[data-dimensao]')];
    expect(linhas.map((l) => l.getAttribute('data-dimensao'))).toEqual([
      'sentido',
      'ritmo',
      'influencia',
      'ofensivos',
    ]);
    const ritmo = el.querySelector('[data-dimensao="ritmo"]');
    expect(texto(ritmo)).toContain('quanto maior, pior');
    expect(texto(ritmo)).toContain('71,2');
    expect(texto(ritmo)).toContain('Risco');
    expect(ritmo?.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Ritmo de trabalho: 71,2 de 100, faixa risco',
    );
    expect(texto(el.querySelector('[data-dimensao="ofensivos"]'))).toContain(
      'Dados insuficientes para preservar o anonimato',
    );
    expect(texto(el)).toContain('PENDENTE');
  });

  it('ordena por atenção (risco primeiro) e volta à ordem do questionário', async () => {
    const { el, http, atualizar } = await montar();
    http.expectOne(URL_EMPRESA).flush(LIBERADO);
    await atualizar();

    const botao = [...el.querySelectorAll('button')].find((b) => texto(b) === 'Riscos primeiro');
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
      resultado: { status: 'bloqueado', totalRespondentes: 2, limiarMinimo: 5 },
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
