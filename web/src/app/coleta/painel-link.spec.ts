import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { PainelLinkColeta } from './painel-link';
import type { LinkColeta } from './tipos';

const TOKEN = 'T'.repeat(43);
const ABERTA: LinkColeta = {
  token: TOKEN,
  aberta: true,
  situacao: 'aberta',
  caminho: `/responder/${TOKEN}`,
};
const SEM_LINK: LinkColeta = { token: null, aberta: false, situacao: 'sem_link', caminho: null };
const BASE_ADMIN = '/api/admin/empresas/e1/projetos/p1/coleta';

describe('PainelLinkColeta', () => {
  let fixture: ComponentFixture<PainelLinkColeta>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let copiar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    copiar = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: copiar },
      configurable: true,
    });
    TestBed.configureTestingModule({
      imports: [PainelLinkColeta],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelLinkColeta);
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

  async function montar(modo: 'admin' | 'empresa', link: LinkColeta): Promise<void> {
    fixture.componentRef.setInput('modo', modo);
    fixture.componentRef.setInput('projetoId', 'p1');
    if (modo === 'admin') fixture.componentRef.setInput('empresaId', 'e1');
    await estabilizar();
    const url = modo === 'admin' ? BASE_ADMIN : '/api/empresa/projetos/p1/coleta';
    http.expectOne(url).flush(link);
    await estabilizar();
  }

  const botao = (nome: RegExp) =>
    [...el.querySelectorAll('button')].find((b) => nome.test(texto(b)));

  it('mostra o link completo num campo rotulado, só leitura, com a situação da coleta', async () => {
    await montar('empresa', ABERTA);

    const campo = el.querySelector<HTMLInputElement>('input');
    expect(campo?.readOnly).toBe(true);
    expect(campo?.value).toBe(`${location.origin}/responder/${TOKEN}`);
    const rotulo = el.querySelector(`label[for="${campo?.id ?? ''}"]`);
    expect(texto(rotulo)).toMatch(/link para os participantes/i);
    expect(texto()).toMatch(/recebendo respostas/i);
  });

  it('copia o link e confirma numa região de status', async () => {
    await montar('empresa', ABERTA);

    botao(/copiar link/i)?.click();
    await estabilizar();

    expect(copiar).toHaveBeenCalledWith(`${location.origin}/responder/${TOKEN}`);
    expect(texto(el.querySelector('[role="status"]'))).toMatch(/link copiado/i);
  });

  it('se a cópia falhar, seleciona o link e orienta a copiar manualmente', async () => {
    copiar.mockReturnValueOnce(Promise.reject(new Error('negado')));
    await montar('empresa', ABERTA);

    botao(/copiar link/i)?.click();
    await estabilizar();

    expect(texto(el.querySelector('[role="status"]'))).toMatch(/copie manualmente/i);
    expect(document.activeElement).toBe(el.querySelector('input'));
  });

  it('empresa: sem link mostra aviso e nenhum botão de gerir a coleta', async () => {
    await montar('empresa', SEM_LINK);

    expect(texto()).toContain('A equipe Voir vai gerar o link de coleta.');
    expect(botao(/gerar|encerrar|reabrir/i)).toBeUndefined();
  });

  it('empresa: nunca vê os botões de encerrar ou reabrir', async () => {
    await montar('empresa', ABERTA);

    expect(botao(/encerrar|reabrir|gerar/i)).toBeUndefined();
  });

  it('admin: gera o link quando o projeto ainda não tem', async () => {
    await montar('admin', SEM_LINK);

    botao(/gerar link/i)?.click();
    await estabilizar();
    const req = http.expectOne(`${BASE_ADMIN}/abrir`);
    expect(req.request.method).toBe('POST');
    req.flush(ABERTA);
    await estabilizar();

    expect(el.querySelector('input')?.value).toContain(TOKEN);
    expect(texto(el.querySelector('[role="status"]'))).toMatch(/link gerado/i);
  });

  it('admin: encerrar pede confirmação antes de chamar a api', async () => {
    await montar('admin', ABERTA);

    botao(/^encerrar coleta$/i)?.click();
    await estabilizar();
    http.expectNone(`${BASE_ADMIN}/encerrar`);
    expect(texto()).toContain(
      'Encerrar coleta: fecha só o link; o projeto continua e você pode reabrir.',
    );
    expect(texto(el.querySelector('[data-confirmacao]'))).toMatch(
      /fecha só o link.*o projeto continua/i,
    );

    botao(/cancelar/i)?.click();
    await estabilizar();
    expect(botao(/confirmar/i)).toBeUndefined();

    botao(/^encerrar coleta$/i)?.click();
    await estabilizar();
    botao(/^confirmar: encerrar coleta$/i)?.click();
    await estabilizar();
    http
      .expectOne(`${BASE_ADMIN}/encerrar`)
      .flush({ ...ABERTA, aberta: false, situacao: 'fechada' });
    await estabilizar();

    expect(texto()).toMatch(/coleta fechada/i);
    expect(botao(/reabrir coleta/i)).toBeDefined();
  });

  it('item 3: admin vê o efeito de encerrar a coleta junto do botão', async () => {
    await montar('admin', ABERTA);

    const efeito = el.querySelector(
      '#' + (botao(/^encerrar coleta$/i)?.getAttribute('aria-describedby') ?? '_'),
    );
    expect(texto(efeito)).toBe(
      'Encerrar coleta: fecha só o link; o projeto continua e você pode reabrir.',
    );
  });

  it('recomendação 10: gerar o link vem com uma linha explicando o que acontece', async () => {
    await montar('admin', SEM_LINK);

    const explicacao = el.querySelector(
      '#' + (botao(/gerar link/i)?.getAttribute('aria-describedby') ?? '_'),
    );
    expect(texto(explicacao)).toMatch(/link único.*empresa.*período de coleta/i);
  });

  it('recomendação 9: avisa que quem tiver o link pode responder', async () => {
    await montar('empresa', ABERTA);

    expect(texto()).toContain('Quem tiver o link pode responder; envie só aos participantes.');
  });

  it('recomendação 9: Compartilhar só aparece com navigator.share e envia o link', async () => {
    await montar('empresa', ABERTA);
    expect(botao(/compartilhar/i)).toBeUndefined();
    fixture.destroy();

    const compartilhar = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', { value: compartilhar, configurable: true });
    try {
      fixture = TestBed.createComponent(PainelLinkColeta);
      el = fixture.nativeElement as HTMLElement;
      await montar('empresa', ABERTA);

      botao(/^compartilhar$/i)?.click();
      await estabilizar();

      expect(compartilhar).toHaveBeenCalledWith({
        title: 'Pesquisa',
        url: `${location.origin}/responder/${TOKEN}`,
      });
    } finally {
      Reflect.deleteProperty(navigator, 'share');
    }
  });

  it.each(['fechada', 'encerrada', 'empresa_inativa'] as const)(
    'recomendação 8: empresa com coleta %s tem Copiar desativado com o motivo em texto',
    async (situacao) => {
      await montar('empresa', { ...ABERTA, aberta: situacao !== 'fechada', situacao });

      const copiar = botao(/copiar link/i);
      expect(copiar?.hasAttribute('disabled')).toBe(true);
      const motivo = el.querySelector('#' + (copiar?.getAttribute('aria-describedby') ?? '_'));
      expect(texto(motivo)).toMatch(/não está recebendo respostas/i);
    },
  );

  it('recomendação 8: empresa fora do prazo (antes do início) pode copiar e vê o aviso', async () => {
    await montar('empresa', { ...ABERTA, situacao: 'nao_iniciada' });

    expect(botao(/copiar link/i)?.hasAttribute('disabled')).toBe(false);
    expect(texto()).toMatch(/fora do prazo.*a partir do início do período de coleta/i);
  });

  it('admin: reabrir usa o mesmo link', async () => {
    await montar('admin', { ...ABERTA, aberta: false, situacao: 'fechada' });

    botao(/reabrir coleta/i)?.click();
    await estabilizar();
    http.expectOne(`${BASE_ADMIN}/abrir`).flush(ABERTA);
    await estabilizar();

    expect(texto()).toMatch(/recebendo respostas/i);
  });

  it.each([
    ['projeto_encerrado', /período do projeto já terminou/i],
    ['empresa_inativa', /empresa está inativa/i],
  ])('admin: erro %s ao abrir vira mensagem clara', async (erro, mensagem) => {
    await montar('admin', SEM_LINK);

    botao(/gerar link/i)?.click();
    await estabilizar();
    http.expectOne(`${BASE_ADMIN}/abrir`).flush({ erro }, { status: 409, statusText: 'Conflict' });
    await estabilizar();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(mensagem);
  });

  it.each([
    ['nao_iniciada', /aguardando o início/i],
    ['encerrada', /coleta encerrada/i],
    ['empresa_inativa', /empresa inativa/i],
  ] as const)('traduz a situação %s', async (situacao, mensagem) => {
    await montar('empresa', { ...ABERTA, situacao });

    expect(texto()).toMatch(mensagem);
  });

  it('erro ao carregar mostra alerta', async () => {
    fixture.componentRef.setInput('modo', 'empresa');
    fixture.componentRef.setInput('projetoId', 'p1');
    await estabilizar();
    http
      .expectOne('/api/empresa/projetos/p1/coleta')
      .flush({ erro: 'projeto_nao_encontrado' }, { status: 404, statusText: 'Not Found' });
    await estabilizar();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/não foi possível carregar/i);
  });

  describe('I4: uma ação por vez, carga reativa e nada depois de destruir', () => {
    it('duplo clique em Gerar link faz um só POST', async () => {
      await montar('admin', SEM_LINK);

      botao(/gerar link/i)?.click();
      botao(/gerar link/i)?.click();
      await estabilizar();

      http.expectOne(`${BASE_ADMIN}/abrir`).flush(ABERTA);
      await estabilizar();
    });

    it('duplo clique em Confirmar faz um só POST e o botão fica desativado enquanto envia', async () => {
      await montar('admin', ABERTA);
      botao(/^encerrar coleta$/i)?.click();
      await estabilizar();

      const confirmar = botao(/^confirmar: encerrar coleta$/i);
      confirmar?.click();
      confirmar?.click();
      await estabilizar();

      expect(botao(/^confirmar: encerrar coleta$/i)?.disabled).toBe(true);
      http
        .expectOne(`${BASE_ADMIN}/encerrar`)
        .flush({ ...ABERTA, aberta: false, situacao: 'fechada' });
      await estabilizar();
      expect(botao(/^confirmar/i)).toBeUndefined();
    });

    it('trocar o projeto recarrega o link do novo e cancela o pedido do antigo', async () => {
      fixture.componentRef.setInput('modo', 'admin');
      fixture.componentRef.setInput('empresaId', 'e1');
      fixture.componentRef.setInput('projetoId', 'p1');
      await estabilizar();
      const antigo = http.expectOne(BASE_ADMIN);

      fixture.componentRef.setInput('projetoId', 'p2');
      await estabilizar();

      expect(antigo.cancelled).toBe(true);
      http
        .expectOne('/api/admin/empresas/e1/projetos/p2/coleta')
        .flush({ ...ABERTA, situacao: 'fechada', aberta: false });
      await estabilizar();
      expect(texto()).toMatch(/coleta fechada/i);
    });

    it('trocar a empresa ou o modo também recarrega', async () => {
      await montar('admin', ABERTA);

      fixture.componentRef.setInput('empresaId', 'e2');
      await estabilizar();
      http.expectOne('/api/admin/empresas/e2/projetos/p1/coleta').flush(SEM_LINK);
      await estabilizar();
      expect(botao(/gerar link/i)).toBeDefined();

      fixture.componentRef.setInput('modo', 'empresa');
      await estabilizar();
      http.expectOne('/api/empresa/projetos/p1/coleta').flush(ABERTA);
      await estabilizar();
      expect(botao(/gerar link/i)).toBeUndefined();
    });

    it('destruir com a carga pendente cancela a requisição', async () => {
      fixture.componentRef.setInput('modo', 'empresa');
      fixture.componentRef.setInput('projetoId', 'p1');
      await estabilizar();
      const pendente = http.expectOne('/api/empresa/projetos/p1/coleta');

      fixture.destroy();

      expect(pendente.cancelled).toBe(true);
    });

    it('destruir com uma ação pendente cancela a requisição (sem foco em injector destruído)', async () => {
      await montar('admin', ABERTA);
      botao(/^encerrar coleta$/i)?.click();
      await estabilizar();
      botao(/^confirmar: encerrar coleta$/i)?.click();
      await estabilizar();
      const pendente = http.expectOne(`${BASE_ADMIN}/encerrar`);

      fixture.destroy();

      expect(pendente.cancelled).toBe(true);
    });
  });

  describe('S3: o foco volta ao lugar certo depois da confirmação', () => {
    it('Cancelar devolve o foco para Encerrar coleta', async () => {
      await montar('admin', ABERTA);
      botao(/^encerrar coleta$/i)?.click();
      await estabilizar();

      botao(/cancelar/i)?.click();
      await estabilizar();

      expect(document.activeElement).toBe(botao(/^encerrar coleta$/i));
    });

    it('depois de encerrar, o foco vai para Reabrir coleta', async () => {
      await montar('admin', ABERTA);
      botao(/^encerrar coleta$/i)?.click();
      await estabilizar();
      botao(/^confirmar: encerrar coleta$/i)?.click();
      await estabilizar();

      http
        .expectOne(`${BASE_ADMIN}/encerrar`)
        .flush({ ...ABERTA, aberta: false, situacao: 'fechada' });
      await estabilizar();

      expect(document.activeElement).toBe(botao(/reabrir coleta/i));
    });

    it('se encerrar falhar, o foco volta para Encerrar coleta e o erro aparece', async () => {
      await montar('admin', ABERTA);
      botao(/^encerrar coleta$/i)?.click();
      await estabilizar();
      botao(/^confirmar: encerrar coleta$/i)?.click();
      await estabilizar();

      http
        .expectOne(`${BASE_ADMIN}/encerrar`)
        .flush({ erro: 'x' }, { status: 500, statusText: 'Erro' });
      await estabilizar();

      expect(texto(el.querySelector('[role="alert"]'))).toMatch(/não foi possível concluir/i);
      expect(document.activeElement).toBe(botao(/^encerrar coleta$/i));
    });
  });
});
