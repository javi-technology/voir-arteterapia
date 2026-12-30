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

    expect(texto()).toMatch(/ainda não foi gerado/i);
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
    expect(texto()).toMatch(/ninguém mais conseguirá responder/i);

    botao(/cancelar/i)?.click();
    await estabilizar();
    expect(botao(/confirmar/i)).toBeUndefined();

    botao(/^encerrar coleta$/i)?.click();
    await estabilizar();
    botao(/confirmar encerramento/i)?.click();
    await estabilizar();
    http
      .expectOne(`${BASE_ADMIN}/encerrar`)
      .flush({ ...ABERTA, aberta: false, situacao: 'fechada' });
    await estabilizar();

    expect(texto()).toMatch(/coleta fechada/i);
    expect(botao(/reabrir coleta/i)).toBeDefined();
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
});
