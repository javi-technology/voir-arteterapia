import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Responder } from './responder';
import type { ColetaPublica } from './tipos';

const COLETA: ColetaPublica = {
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
    const label = [...(fieldset?.querySelectorAll('label') ?? [])].find(
      (l) => texto(l) === rotulo,
    );
    const radio = label?.querySelector('input');
    if (!radio) throw new Error(`opção ${rotulo} de ${item} não encontrada`);
    radio.click();
  }

  function enviar(): void {
    const form = el.querySelector('form');
    form?.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  it('mostra um estado de carregamento anunciado enquanto busca o questionário', async () => {
    await estabilizar();

    expect(el.querySelector('[role="status"]')?.textContent).toMatch(/carregando/i);
    http.expectOne('/api/coleta/tk-1').flush(COLETA);
  });

  it('apresenta empresa, projeto, título, instruções e o aviso de anonimato', async () => {
    await carregar();

    expect(texto(el.querySelector('h1'))).toBe(COLETA.questionario.titulo);
    expect(texto()).toContain('Empresa A');
    expect(texto()).toContain('Clima 2027');
    expect(texto()).toContain('Pense nas últimas quatro semanas.');
    expect(texto()).toMatch(/anônim/i);
    expect(texto()).toMatch(/não pedimos (seu )?nome/i);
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

  it('mostra o progresso de respostas', async () => {
    await carregar();
    expect(texto()).toContain('0 de 3 respondidas');

    marcar('r1', 'Sempre');
    await estabilizar();

    expect(texto()).toContain('1 de 3 respondidas');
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
    expect(links).toEqual(['#item-r2', '#item-a1']);
    const r2 = el.querySelector('#item-r2');
    expect(r2?.getAttribute('aria-describedby')).toBe('erro-r2');
    expect(texto(el.querySelector('#erro-r2'))).toMatch(/escolha uma opção/i);
    expect(el.querySelector('#item-r1')?.hasAttribute('aria-describedby')).toBe(false);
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
    expect(el.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(true);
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
    expect(texto(el.querySelector('h1'))).toMatch(/encerrada/i);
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
    [404, 'coleta_nao_encontrada', /link inválido/i],
    [410, 'coleta_encerrada', /encerrada/i],
    [409, 'coleta_nao_iniciada', /ainda não começou/i],
    [500, 'x', /não foi possível abrir/i],
  ])('ao abrir, %s %s mostra mensagem própria sem formulário', async (status, erro, mensagem) => {
    await carregar({ erro }, status);

    expect(el.querySelector('form')).toBeNull();
    expect(texto(el.querySelector('h1'))).toMatch(mensagem);
  });

  it('não vaza o link pelo Referer e pede para não indexar a página', async () => {
    await carregar();
    const meta = TestBed.inject(Meta);

    expect(meta.getTag('name="referrer"')?.content).toBe('no-referrer');
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
  });
});
