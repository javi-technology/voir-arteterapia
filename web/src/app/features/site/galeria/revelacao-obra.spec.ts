import { TestBed } from '@angular/core/testing';
import { RevelacaoObra } from './revelacao-obra';

type Consultas = Record<string, boolean>;

function simularMidia(consultas: Consultas): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: consultas[query] ?? false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function render(consultas: Consultas = {}): Promise<HTMLElement> {
  simularMidia(consultas);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  TestBed.configureTestingModule({ imports: [RevelacaoObra] });
  const fixture = TestBed.createComponent(RevelacaoObra);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

function botao(el: HTMLElement, nome: string): HTMLButtonElement {
  const achado = [...el.querySelectorAll('button')].find((b) => b.textContent.trim() === nome);
  if (!achado) throw new Error(`botão "${nome}" não encontrado`);
  return achado;
}

const MOUSE = { '(hover: hover) and (pointer: fine)': true };

describe('RevelacaoObra (obra do dia na galeria)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('descreve a obra para leitores de tela e esconde a capa decorativa', async () => {
    const el = await render(MOUSE);

    expect(el.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain('Pintura');
    expect(el.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('output[role="status"][aria-live="polite"]')).not.toBeNull();
  });

  it('com mouse, convida a passar o mouse; em tela de toque, a rolar a página', async () => {
    expect((await render(MOUSE)).textContent).toContain('Passe o mouse para revelar.');
    TestBed.resetTestingModule();
    expect((await render({})).textContent).toContain('Deslize a página para a pintura aparecer.');
  });

  it('o botão revela a pintura e anuncia o resultado', async () => {
    const el = await render(MOUSE);

    botao(el, 'Revelar a pintura').click();
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).toContain('opacity-0');
    expect(el.querySelector('output')?.textContent.trim()).toBe('Pintura revelada.');
  });

  it('recomeçar cobre a pintura de novo e limpa o anúncio', async () => {
    const el = await render(MOUSE);

    botao(el, 'Revelar a pintura').click();
    TestBed.tick();
    botao(el, 'Recomeçar').click();
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).not.toContain('opacity-0');
    expect(el.querySelector('output')?.textContent.trim()).toBe('');
  });

  it('mostra a pintura já revelada para quem prefere menos movimento', async () => {
    const el = await render({ ...MOUSE, '(prefers-reduced-motion: reduce)': true });
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).toContain('opacity-0');
  });

  it('com menos movimento, revela ao abrir sem anunciar no status ao vivo', async () => {
    const el = await render({ ...MOUSE, '(prefers-reduced-motion: reduce)': true });
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).toContain('opacity-0');
    expect(el.querySelector('output[role="status"]')?.textContent.trim()).toBe('');
  });

  it('com menos movimento, anuncia "Pintura revelada." só depois de uma ação do usuário', async () => {
    const el = await render({ ...MOUSE, '(prefers-reduced-motion: reduce)': true });
    TestBed.tick();

    botao(el, 'Recomeçar').click();
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).toContain('opacity-0');
    expect(el.querySelector('output[role="status"]')?.textContent.trim()).toBe('Pintura revelada.');
  });

  it('depois da revelação, mostra "Pintura revelada." uma vez na tela e deixa o status só para leitor de tela', async () => {
    const el = await render(MOUSE);

    botao(el, 'Revelar a pintura').click();
    TestBed.tick();
    const status = el.querySelector('output[role="status"]');
    const visivel = [...el.querySelectorAll('figure *')].filter(
      (n) =>
        n.children.length === 0 &&
        !n.closest('.sr-only') &&
        n.textContent.trim() === 'Pintura revelada.',
    );

    expect(status?.textContent.trim()).toBe('Pintura revelada.');
    expect(status?.classList).toContain('sr-only');
    expect(visivel).toHaveLength(1);
  });

  it('desabilita "Revelar a pintura" depois da revelação sem tirar o foco do teclado', async () => {
    const el = await render(MOUSE);
    const revelar = botao(el, 'Revelar a pintura');

    revelar.focus();
    revelar.click();
    TestBed.tick();

    expect(revelar.getAttribute('aria-disabled')).toBe('true');
    expect(revelar.disabled).toBe(false);
    expect(document.activeElement).toBe(revelar);
  });

  it('reabilita "Revelar a pintura" ao recomeçar', async () => {
    const el = await render(MOUSE);

    botao(el, 'Revelar a pintura').click();
    TestBed.tick();
    botao(el, 'Recomeçar').click();
    TestBed.tick();

    expect(botao(el, 'Revelar a pintura').getAttribute('aria-disabled')).toBe('false');
  });

  it('revela pela cobertura quando o mouse varre a tela toda', async () => {
    const el = await render(MOUSE);
    const canvas = el.querySelector('canvas');
    if (!canvas) throw new Error('canvas não encontrado');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 640, 400));

    for (let y = 30; y < 400; y += 60) {
      for (const x of [0, 320, 640]) {
        canvas.dispatchEvent(new MouseEvent('pointermove', { clientX: x, clientY: y }));
      }
    }
    TestBed.tick();

    expect(canvas.classList).toContain('opacity-0');
    expect(el.querySelector('output')?.textContent.trim()).toBe('Pintura revelada.');
  });

  it('no toque, com a obra já visível ao abrir (sem rolagem), revela sem anunciar', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 340, 212),
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(212);

    const el = await render({});
    TestBed.tick();

    expect(window.scrollY).toBe(0);
    expect(el.querySelector('canvas')?.classList).toContain('opacity-0');
    expect(el.querySelector('output')?.textContent.trim()).toBe('');
  });

  it('mostra o cursor de pintura só enquanto há véu para raspar', async () => {
    const el = await render(MOUSE);
    expect(el.querySelector('canvas')?.classList).toContain('cursor-crosshair');

    botao(el, 'Revelar a pintura').click();
    TestBed.tick();

    expect(el.querySelector('canvas')?.classList).not.toContain('cursor-crosshair');
  });

  it('os botões são acessíveis por teclado (button nativo, type="button")', async () => {
    const el = await render(MOUSE);

    el.querySelectorAll('button').forEach((b) => {
      expect(b.getAttribute('type')).toBe('button');
    });
    expect(el.querySelectorAll('button')).toHaveLength(2);
  });
});
