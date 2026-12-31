import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Responder } from './responder';
import type { ColetaPublica } from './tipos';

const COLETA: ColetaPublica = {
  minimoRespondentes: 5,
  empresa: 'Empresa A',
  projeto: 'Clima 2027',
  questionario: {
    id: 'copsoq-ii',
    versao: 'placeholder-1',
    placeholder: true,
    titulo: 'Questionário sobre o trabalho (versão de teste)',
    instrucoes: 'Pense nas últimas quatro semanas.',
    escalas: {
      freq: { valores: [0, 1, 2], rotulos: ['Nunca', 'Às vezes', 'Sempre'] },
      sim: { valores: [0, 1], rotulos: ['Não', 'Sim'] },
    },
    dimensoes: [
      {
        id: 'ritmo',
        nome: 'Ritmo de trabalho',
        sentido: 'maior-pior',
        escala: 'freq',
        itens: [
          { id: 'r1', texto: 'Pergunta de exemplo R1.' },
          { id: 'r2', texto: 'Pergunta de exemplo R2.', escala: 'sim' },
        ],
      },
      {
        id: 'apoio',
        nome: 'Apoio',
        sentido: 'maior-melhor',
        escala: 'freq',
        itens: [{ id: 'a1', texto: 'Pergunta de exemplo A1.' }],
      },
    ],
  },
};

describe('Responder (página pública /responder/:token)', () => {
  let fixture: ComponentFixture<Responder>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Responder],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ token: 'tk-1' }) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Responder);
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    http.verify();
  });

  const texto = (alvo: Element | null | undefined = el) =>
    (alvo?.textContent ?? '').replace(/\s+/g, ' ').trim();

  async function estabilizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function carregar(resposta: object = COLETA, status = 200): Promise<void> {
    await estabilizar();
    const req = http.expectOne('/api/coleta/tk-1');
    if (status === 200) req.flush(resposta);
    else req.flush(resposta, { status, statusText: 'Erro' });
    await estabilizar();
  }

  function marcar(item: string, rotulo: string): void {
    const fieldset = el.querySelector(`#item-${item}`);
    const label = [...(fieldset?.querySelectorAll('label') ?? [])].find((l) => texto(l) === rotulo);
    const radio = label?.querySelector('input');
    if (!radio) throw new Error(`opção ${rotulo} de ${item} não encontrada`);
    radio.click();
  }

  function enviar(): void {
    const form = el.querySelector('form');
    form?.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  it('mostra um estado de carregamento com h1 enquanto busca o questionário', async () => {
    await estabilizar();

    expect(texto(el.querySelector('h1'))).toMatch(/carregando/i);
    http.expectOne('/api/coleta/tk-1').flush(COLETA);
  });

  it('apresenta empresa, projeto, título, instruções e o aviso de anonimato', async () => {
    await carregar();

    expect(texto(el.querySelector('h1'))).toBe(COLETA.questionario.titulo);
    expect(texto()).toContain('Empresa A');
    expect(texto()).toContain('Clima 2027');
    expect(texto()).toContain('Pense nas últimas quatro semanas.');
  });

  it('item 4: aviso de anonimato verdadeiro, sem prometer nada sobre IP, com o limiar de grupo', async () => {
    await carregar();

    expect(texto()).toContain(
      'Não ligamos suas respostas ao seu nome, e-mail ou login. Nada do que você responder identifica você.',
    );
    expect(texto()).toContain(
      'A empresa só vê resultados reunidos, de grupos de pelo menos 5 pessoas.',
    );
    expect(texto()).not.toMatch(/\bIP\b/);
  });

  it('item 4: o limiar de grupo vem da api', async () => {
    await carregar({ ...COLETA, minimoRespondentes: 8 });

    expect(texto()).toContain('de grupos de pelo menos 8 pessoas.');
  });

  it('marca visivelmente que o questionário ainda é um placeholder', async () => {
    await carregar();

    expect(texto()).toMatch(/versão de teste/i);
  });

  it('não tem nenhum campo de texto: nada de nome, e-mail ou identificação', async () => {
    await carregar();

    const campos = [...el.querySelectorAll('input, textarea, select')];
    expect(campos.length).toBeGreaterThan(0);
    expect(campos.every((c) => c instanceof HTMLInputElement && c.type === 'radio')).toBe(true);
  });

  it('agrupa por dimensão (h2) e cada item é um fieldset com legenda numerada e rádios rotulados', async () => {
    await carregar();

    expect([...el.querySelectorAll('h2')].map((h) => texto(h))).toEqual(
      expect.arrayContaining(['Ritmo de trabalho', 'Apoio']),
    );
    const r2 = el.querySelector('fieldset#item-r2');
    expect(texto(r2?.querySelector('legend'))).toBe('2. Pergunta de exemplo R2.');
    const radios = [...(r2?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])];
    expect(radios.map((r) => texto(r.closest('label')))).toEqual(['Não', 'Sim']);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(texto(el.querySelector('fieldset#item-a1 legend'))).toBe('3. Pergunta de exemplo A1.');
  });

  it('5a: toda pergunta é um fieldset com legend e radios nativos de mesmo name', async () => {
    await carregar();

    const grupos = [...el.querySelectorAll('fieldset')];
    expect(grupos).toHaveLength(3);
    for (const grupo of grupos) {
      expect(grupo.querySelector(':scope > legend')).not.toBeNull();
      const radios = [...grupo.querySelectorAll('input')];
      expect(radios.every((r) => r.type === 'radio')).toBe(true);
      expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    }
  });

  it('item 1: a opção marcada fica marcada no radio nativo e no rótulo (estado por forma)', async () => {
    await carregar();

    marcar('r1', 'Sempre');
    await estabilizar();

    const marcada = el.querySelector<HTMLInputElement>('#item-r1 input:checked');
    expect(marcada?.closest('label')?.textContent.trim()).toBe('Sempre');
    expect(marcada?.closest('label')?.getAttribute('data-marcada')).toBe('true');
  });

  it('mostra o progresso de respostas', async () => {
    await carregar();
    expect(texto()).toContain('0 de 3 respondidas');

    marcar('r1', 'Sempre');
    await estabilizar();

    expect(texto()).toContain('1 de 3 respondidas');

    marcar('r2', 'Sim');
    await estabilizar();
    expect(texto()).toContain('2 de 3 respondidas');
  });

  it('5c: o contador de respondidas não é live region', async () => {
    await carregar();

    const contadores = [...el.querySelectorAll('p')].filter((p) =>
      /de 3 respondidas/.test(texto(p)),
    );
    expect(contadores.length).toBeGreaterThan(0);
    for (const contador of contadores) {
      expect(
        contador.closest('[aria-live], [role="status"], [role="alert"], [role="log"]'),
      ).toBeNull();
    }
  });

  it('envio incompleto não chama a api: mostra resumo de erros focado, com links para cada pergunta', async () => {
    await carregar();
    marcar('r1', 'Nunca');
    await estabilizar();

    enviar();
    await estabilizar();

    http.expectNone('/api/coleta/tk-1/respostas');
    const resumo = el.querySelector<HTMLElement>('[role="alert"]');
    expect(resumo).not.toBeNull();
    expect(document.activeElement).toBe(resumo);
    expect(texto(resumo)).toMatch(/2 perguntas sem resposta/i);
    const links = [...(resumo?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['#opcao-r2-0', '#opcao-a1-0']);
    const r2 = el.querySelector('#item-r2');
    expect(r2?.getAttribute('aria-describedby')).toBe('erro-r2');
    expect(r2?.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#item-r1')?.hasAttribute('aria-invalid')).toBe(false);
    expect(texto(el.querySelector('#erro-r2'))).toMatch(/escolha uma opção/i);
    expect(el.querySelector('#item-r1')?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('5b: o link do resumo leva o foco ao primeiro radio da pergunta', async () => {
    await carregar();
    enviar();
    await estabilizar();

    const link = el.querySelector<HTMLAnchorElement>('[role="alert"] a[href="#opcao-r2-0"]');
    link?.click();
    await estabilizar();

    const primeiro = el.querySelector('#item-r2 input');
    expect(primeiro?.id).toBe('opcao-r2-0');
    expect(document.activeElement).toBe(primeiro);
  });

  it('o erro de uma pergunta some assim que ela é respondida', async () => {
    await carregar();
    enviar();
    await estabilizar();

    marcar('r2', 'Sim');
    await estabilizar();

    expect(el.querySelector('#erro-r2')).toBeNull();
  });

  it('envio completo manda só os valores da escala e mostra o agradecimento focado', async () => {
    await carregar();
    marcar('r1', 'Às vezes');
    marcar('r2', 'Sim');
    marcar('a1', 'Sempre');
    await estabilizar();

    enviar();
    await estabilizar();
    const req = http.expectOne('/api/coleta/tk-1/respostas');
    expect(req.request.body).toEqual({ respostas: { r1: 1, r2: 1, a1: 2 } });
    req.flush({ ok: true }, { status: 201, statusText: 'Created' });
    await estabilizar();

    expect(el.querySelector('form')).toBeNull();
    const titulo = el.querySelector<HTMLElement>('h1');
    expect(texto(titulo)).toMatch(/obrigad/i);
    expect(document.activeElement).toBe(titulo);
  });

  it('impede envio duplo enquanto a resposta não volta', async () => {
    await carregar();
    marcar('r1', 'Nunca');
    marcar('r2', 'Não');
    marcar('a1', 'Nunca');
    await estabilizar();

    enviar();
    await estabilizar();
    enviar();
    await estabilizar();

    const reqs = http.match('/api/coleta/tk-1/respostas');
    expect(reqs).toHaveLength(1);
    const botao = el.querySelector('button[type="submit"]');
    expect(botao?.hasAttribute('disabled')).toBe(true);
    expect(texto(botao)).toBe('Enviando...');
    reqs[0]?.flush({ ok: true });
  });

  it('falha de rede no envio mantém as respostas e permite tentar de novo', async () => {
    await carregar();
    marcar('r1', 'Nunca');
    marcar('r2', 'Não');
    marcar('a1', 'Nunca');
    await estabilizar();

    enviar();
    await estabilizar();
    http.expectOne('/api/coleta/tk-1/respostas').error(new ProgressEvent('error'));
    await estabilizar();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/não conseguimos enviar/i);
    expect(el.querySelector<HTMLInputElement>('#item-r1 input:checked')).not.toBeNull();
    enviar();
    await estabilizar();
    http.expectOne('/api/coleta/tk-1/respostas').flush({ ok: true });
  });

  it('se a coleta encerrar durante o preenchimento, explica e esconde o formulário', async () => {
    await carregar();
    marcar('r1', 'Nunca');
    marcar('r2', 'Não');
    marcar('a1', 'Nunca');
    await estabilizar();

    enviar();
    await estabilizar();
    http
      .expectOne('/api/coleta/tk-1/respostas')
      .flush({ erro: 'coleta_encerrada' }, { status: 410, statusText: 'Gone' });
    await estabilizar();

    expect(el.querySelector('form')).toBeNull();
    expect(texto(el.querySelector('h1'))).toBe(
      'Esta pesquisa não está recebendo respostas no momento.',
    );
  });

  it('respostas_incompletas vindo da api marca as perguntas indicadas', async () => {
    await carregar();
    marcar('r1', 'Nunca');
    marcar('r2', 'Não');
    marcar('a1', 'Nunca');
    await estabilizar();

    enviar();
    await estabilizar();
    http
      .expectOne('/api/coleta/tk-1/respostas')
      .flush({ erro: 'respostas_incompletas', faltando: ['a1'] }, { status: 400, statusText: 'x' });
    await estabilizar();

    expect(el.querySelector('#erro-a1')).not.toBeNull();
  });

  it.each([
    [404, { erro: 'coleta_nao_encontrada' }, 'Link inválido', 'Link inválido'],
    [
      410,
      { erro: 'coleta_encerrada' },
      'Esta pesquisa não está recebendo respostas no momento.',
      'Pesquisa indisponível',
    ],
    [
      409,
      { erro: 'coleta_nao_iniciada', inicioColeta: '2027-03-01' },
      'Esta pesquisa começa em 01/03/2027.',
      'Pesquisa agendada',
    ],
    [500, { erro: 'x' }, 'Não foi possível abrir a pesquisa', 'Erro ao abrir a pesquisa'],
  ])(
    'item 2 e 5d: ao abrir, %s mostra h1 e título de aba próprios, sem formulário',
    async (status, corpo, h1, aba) => {
      await carregar(corpo, status);

      expect(el.querySelector('form')).toBeNull();
      expect(el.querySelectorAll('h1')).toHaveLength(1);
      expect(texto(el.querySelector('h1'))).toBe(h1);
      expect(TestBed.inject(Title).getTitle()).toBe(`${aba} | Voir arteterapia`);
    },
  );

  it('5d: formulário e agradecimento têm título de aba próprio', async () => {
    await carregar();
    expect(TestBed.inject(Title).getTitle()).toBe('Responder pesquisa | Voir arteterapia');

    marcar('r1', 'Nunca');
    marcar('r2', 'Não');
    marcar('a1', 'Nunca');
    await estabilizar();
    enviar();
    await estabilizar();
    http.expectOne('/api/coleta/tk-1/respostas').flush({ ok: true });
    await estabilizar();

    expect(TestBed.inject(Title).getTitle()).toBe('Respostas enviadas | Voir arteterapia');
  });

  it('5f: título que recebe foco programático (tabindex -1) não mostra anel de foco', async () => {
    await carregar({ erro: 'coleta_encerrada' }, 410);

    const titulo = el.querySelector('h1');
    expect(titulo?.getAttribute('tabindex')).toBe('-1');
    expect(titulo?.classList).toContain('focus:outline-none');
    for (const radio of [...el.querySelectorAll('input, button, a')]) {
      expect(radio.classList).not.toContain('focus:outline-none');
    }
  });

  it('não vaza o link pelo Referer e pede para não indexar a página', async () => {
    await carregar();
    const meta = TestBed.inject(Meta);

    expect(meta.getTag('name="referrer"')?.content).toBe('no-referrer');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
  });

  describe('I4: nada roda depois de sair da página', () => {
    it('destruir com o questionário carregando cancela a requisição', async () => {
      await estabilizar();
      const pendente = http.expectOne('/api/coleta/tk-1');

      fixture.destroy();

      expect(pendente.cancelled).toBe(true);
    });

    it('destruir com o envio pendente cancela a requisição (sem NG0205 no foco)', async () => {
      await carregar();
      marcar('r1', 'Sempre');
      marcar('r2', 'Sim');
      marcar('a1', 'Nunca');
      await estabilizar();
      enviar();
      await estabilizar();
      const pendente = http.expectOne('/api/coleta/tk-1/respostas');

      fixture.destroy();

      expect(pendente.cancelled).toBe(true);
    });
  });
});
