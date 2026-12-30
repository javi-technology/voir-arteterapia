import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { LINKS_PROVISORIOS } from './site/links';

// jsdom não tem canvas: a capa da galeria simplesmente não é desenhada nos testes.
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function render(): Promise<HTMLElement> {
  TestBed.configureTestingModule({ imports: [App] });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

function texto(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function links(el: ParentNode, nome: string): HTMLAnchorElement[] {
  return [...el.querySelectorAll('a')].filter((a) => texto(a) === nome);
}

describe('site institucional: estrutura e landmarks', () => {
  it('começa com o link para pular direto ao conteúdo principal', async () => {
    const el = await render();
    const primeiro = el.querySelector('a');

    expect(texto(primeiro)).toBe('Ir para o conteúdo');
    expect(primeiro?.getAttribute('href')).toBe('#principal');
    expect(el.querySelector('main#principal')).not.toBeNull();
  });

  it('tem um cabeçalho, um conteúdo principal e um rodapé', async () => {
    const el = await render();

    expect(el.querySelectorAll('header')).toHaveLength(1);
    expect(el.querySelectorAll('main')).toHaveLength(1);
    expect(el.querySelectorAll('footer')).toHaveLength(1);
    expect(el.querySelector('header nav[aria-label="Principal"]')).not.toBeNull();
  });

  it('tem um único h1 dentro do main, com a mensagem principal', async () => {
    const el = await render();
    const h1 = el.querySelectorAll('h1');

    expect(h1).toHaveLength(1);
    expect(el.querySelector('main h1')).toBe(h1[0]);
    expect(texto(h1[0])).toBe('Um espaço para ver o que você sente');
  });

  it('mostra o nome da marca com espaço entre as palavras no cabeçalho e no rodapé', async () => {
    const el = await render();
    const marcas = [...el.querySelectorAll('app-logo a')].map((a) => a.textContent);

    expect(marcas).toEqual(['Voir arteterapia', 'Voir arteterapia']);
  });

  it('não pula níveis de título', async () => {
    const el = await render();
    const niveis = [...el.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) =>
      Number(h.tagName.slice(1)),
    );

    niveis.forEach((nivel, i) => {
      expect(nivel - (niveis[i - 1] ?? 0)).toBeLessThanOrEqual(1);
    });
  });

  it.each([
    ['caminhos', 'Por onde você quer começar?'],
    ['pessoas', 'Três jeitos de criar com a gente'],
    ['empresas', 'Cuidar de quem faz a empresa funcionar'],
    ['galeria', 'Pinte com o olhar'],
  ])('tem a seção #%s rotulada pelo título "%s"', async (id, titulo) => {
    const el = await render();
    const secao = el.querySelector(`main section#${id}`);
    const rotulo = secao?.getAttribute('aria-labelledby') ?? '';

    expect(secao).not.toBeNull();
    expect(texto(el.querySelector(`#${rotulo}`))).toBe(titulo);
    expect(el.querySelector(`#${rotulo}`)?.tagName).toBe('H2');
  });
});

describe('site institucional: navegação', () => {
  it.each([
    ['Para pessoas', '#pessoas'],
    ['Para empresas', '#empresas'],
    ['Galeria', '#galeria'],
  ])('o menu principal leva "%s" para %s', async (nome, destino) => {
    const el = await render();
    const nav = el.querySelector('header nav') as HTMLElement;

    expect(links(nav, nome).map((a) => a.getAttribute('href'))).toEqual([destino]);
  });

  it('mostra o acesso ao sistema no menu e no rodapé', async () => {
    const el = await render();
    const nav = el.querySelector('header nav') as HTMLElement;
    const rodape = el.querySelector('footer') as HTMLElement;

    expect(links(nav, 'Acessar o sistema')[0]?.getAttribute('href')).toBe(
      LINKS_PROVISORIOS.sistema,
    );
    expect(links(rodape, 'Acessar o sistema')[0]?.getAttribute('href')).toBe(
      LINKS_PROVISORIOS.sistema,
    );
  });

  it('toda âncora interna aponta para um elemento existente (salvo placeholders marcados)', async () => {
    const el = await render();
    const quebradas = [...el.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => !href.startsWith('#placeholder-'))
      .filter((href) => !el.querySelector(href));

    expect(quebradas).toEqual([]);
  });

  it('marca como placeholder todo link provisório', () => {
    Object.values(LINKS_PROVISORIOS).forEach((href) => {
      expect(href).toMatch(/placeholder/i);
    });
  });

  it('"Acessar o sistema" aponta para o subdomínio do sistema, marcado como placeholder', async () => {
    const el = await render();
    const acessos = [...el.querySelectorAll('a')].filter((a) => texto(a) === 'Acessar o sistema');

    // Domínio reservado .invalid: nunca resolve, até o Vinicius definir o endereço real.
    expect(LINKS_PROVISORIOS.sistema).toMatch(/^https:\/\/sistema\.placeholder[\w.-]*\.invalid\/$/);
    expect(acessos).toHaveLength(2);
    acessos.forEach((a) => {
      expect(a.getAttribute('href')).toBe(LINKS_PROVISORIOS.sistema);
      expect(a.hasAttribute('data-placeholder')).toBe(true);
    });
  });

  it('dá nome único a cada link "Saber mais" dos cartões', async () => {
    const el = await render();
    const nomes = [...el.querySelectorAll('#pessoas article a')].map(texto);

    expect(nomes).toHaveLength(3);
    expect(new Set(nomes).size).toBe(3);
    nomes.forEach((nome) => {
      expect(nome.split(' ').length).toBeGreaterThan(2);
    });
  });
});

describe('site institucional: conteúdo das seções', () => {
  it('o herói leva para o contato pelo WhatsApp e para os caminhos', async () => {
    const el = await render();
    const heroi = el.querySelector('main') as HTMLElement;

    expect(links(heroi, 'Conversar pelo WhatsApp')[0]?.getAttribute('href')).toBe('#contato');
    expect(links(heroi, 'Conhecer os caminhos')[0]?.getAttribute('href')).toBe('#caminhos');
  });

  it('oferece duas portas: para pessoas e para empresas', async () => {
    const el = await render();
    const portas = el.querySelector('#caminhos') as HTMLElement;

    expect([...portas.querySelectorAll('h3')].map(texto)).toEqual([
      'Para pessoas',
      'Para empresas',
    ]);
    expect(links(portas, 'Ver os caminhos')[0]?.getAttribute('href')).toBe('#pessoas');
    expect(links(portas, 'Conhecer a atuação')[0]?.getAttribute('href')).toBe('#empresas');
  });

  it('mostra os três jeitos de criar como cartões', async () => {
    const el = await render();

    expect([...el.querySelectorAll('#pessoas article h3')].map(texto)).toEqual([
      'Atendimento individual',
      'Oficinas e grupos',
      'Sobre a profissional',
    ]);
  });

  it('apresenta a atuação corporativa com COPSOQ, lista de entregas e contato', async () => {
    const el = await render();
    const empresas = el.querySelector('#empresas') as HTMLElement;

    expect(texto(empresas)).toContain('COPSOQ');
    expect(empresas.querySelectorAll('ul li')).toHaveLength(3);
    expect(links(empresas, 'Conversar pelo WhatsApp')[0]?.getAttribute('href')).toBe('#contato');
  });

  it('o rodapé é o contato: WhatsApp, política de privacidade e volta ao topo', async () => {
    const el = await render();
    const rodape = el.querySelector('footer#contato') as HTMLElement;

    expect(rodape).not.toBeNull();
    expect(links(rodape, 'Chamar no WhatsApp')[0]?.getAttribute('href')).toBe(
      LINKS_PROVISORIOS.whatsapp,
    );
    expect(links(rodape, 'Política de privacidade')[0]?.getAttribute('href')).toBe(
      LINKS_PROVISORIOS.privacidade,
    );
    expect(rodape.querySelector('a[aria-label="Voir arteterapia, voltar ao topo"]')).not.toBeNull();
  });

  it('a galeria convida a revelar a obra do dia', async () => {
    const el = await render();

    expect(el.querySelector('#galeria app-revelacao-obra')).not.toBeNull();
  });

  it('não tem formulário de contato (o contato é pelo WhatsApp)', async () => {
    const el = await render();

    expect(el.querySelector('form')).toBeNull();
  });
});

describe('site institucional: placeholders e imagens', () => {
  it('sinaliza os textos e fotos provisórios', async () => {
    const el = await render();

    expect(el.querySelectorAll('[data-placeholder]').length).toBeGreaterThanOrEqual(5);
  });

  it('usa a espiral oficial e as figuras recortadas da referência (SVG oficial pendente), fáceis de trocar', async () => {
    const el = await render();
    const fontes = [...el.querySelectorAll('img')].map((img) => img.getAttribute('src') ?? '');

    expect(el.querySelectorAll('app-espiral img[src="/marca/logo-voir.svg"]').length).toBe(
      el.querySelectorAll('app-espiral').length - 1,
    );
    // Só o cartão claro "Atendimento individual" usa a variante preta (decisão do Vinicius).
    const pretas = [...el.querySelectorAll('app-espiral img[src="/marca/logo-voir-preto.svg"]')];
    expect(pretas.length).toBe(1);
    expect(pretas[0]?.closest('#pessoas article')?.querySelector('h3')?.textContent).toContain(
      'Atendimento individual',
    );
    expect(el.querySelectorAll('app-espiral').length).toBeGreaterThan(0);
    expect(fontes).toContain('/marca/figuras-referencia.png');
    ['logo-voir.svg', 'figuras-referencia.png'].forEach((arquivo) => {
      expect(existsSync(resolve(__dirname, '../../public/marca', arquivo))).toBe(true);
    });
  });

  it('mantém a espiral decorativa do herói e do rodapé discreta (16%), como no layout aprovado', async () => {
    const el = await render();
    const decorativas = [
      el.querySelector('app-heroi app-espiral'),
      el.querySelector('app-rodape footer > app-espiral'),
    ];

    decorativas.forEach((espiral) => {
      expect(espiral?.className).toMatch(/\bopacity-16\b/);
    });
    el.querySelectorAll('app-logo app-espiral, #pessoas app-espiral').forEach((espiral) => {
      expect(espiral.className).not.toMatch(/\bopacity-/);
    });
  });

  it('esconde dos leitores de tela as imagens decorativas', async () => {
    const el = await render();

    el.querySelectorAll('img').forEach((img) => {
      expect(img.getAttribute('alt')).toBe('');
    });
    el.querySelectorAll('svg').forEach((svg) => {
      expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
    });
  });
});

describe('site institucional: alinhamento e figuras', () => {
  it('usa o mesmo contêiner (largura máxima e padding lateral) em todos os blocos', async () => {
    const el = await render();
    const blocos = el.querySelectorAll('header, #topo, main section, footer');

    expect(blocos).toHaveLength(7);
    blocos.forEach((bloco) => {
      expect(bloco.querySelector(':scope > .conteiner')).not.toBeNull();
      expect(bloco.className).not.toMatch(/(?:^|\s)(?:tablet:)?px-/);
    });
    expect(el.innerHTML).not.toContain('max-w-miolo');
  });

  it('só põe as figuras creme sobre musgo profundo, vinho ou azul', async () => {
    const el = await render();
    const permitidos = ['verde-profundo', 'vinho', 'azul', 'azul-claro'];
    const fundos = [...el.querySelectorAll('app-figuras')].map((figuras) => {
      let atual = figuras.parentElement;
      while (atual && !/\bbg-[a-z]/.test(atual.className)) atual = atual.parentElement;
      return /\bbg-([a-z-]+)/.exec(atual?.className ?? '')?.[1] ?? 'nenhum';
    });

    expect(fundos.length).toBeGreaterThan(0);
    expect(fundos.filter((f) => !permitidos.includes(f))).toEqual([]);
  });

  it('reserva uma faixa embaixo do texto para as figuras das portas e cartões', async () => {
    const el = await render();
    const comTexto = [...el.querySelectorAll('app-figuras')].filter((f) =>
      f.parentElement?.querySelector('h3, p'),
    );

    expect(comTexto.length).toBeGreaterThan(0);
    comTexto.forEach((figuras) => {
      const largura = Number(/\bw-\[(\d+)px\]/.exec(figuras.className)?.[1] ?? NaN);
      const reserva = Number(
        /(?:^|\s)pb-\[(\d+)px\]/.exec(figuras.parentElement?.className ?? '')?.[1] ?? 0,
      );

      // Figuras um pouco mais largas que altas, a 10 px da borda de baixo, mais um respiro de 8 px acima delas.
      expect(reserva).toBeGreaterThanOrEqual(largura + 10 + 8);
    });
  });

  it('cada cartão de "Para pessoas" tem um ícone: a espiral oficial (sem recolorir) ou um no tom musgo', async () => {
    const el = await render();

    el.querySelectorAll('#pessoas article').forEach((cartao) => {
      expect(cartao.querySelector('app-espiral, .text-verde, .fill-verde')).not.toBeNull();
    });
  });
});

describe('site institucional: responsividade (mobile primeiro)', () => {
  it('no desktop, galeria e empresas usam duas colunas, com as miniaturas alinhadas ao topo da obra', async () => {
    const el = await render();

    expect(el.querySelector('[data-layout="galeria"]')?.className).toMatch(/\bdesktop:grid-cols-/);
    expect(el.querySelector('[data-layout="galeria"]')?.className).toMatch(
      /\bdesktop:items-start\b/,
    );
    expect(el.querySelector('[data-layout="galeria"]')?.className).not.toMatch(
      /\bdesktop:items-center\b/,
    );
    expect(el.querySelector('[data-layout="empresas"]')?.className).toMatch(/\bdesktop:grid-cols-/);
  });

  it('empilha em uma coluna no celular e abre colunas a partir do tablet', async () => {
    const el = await render();
    const classes = (seletor: string): string => el.querySelector(seletor)?.className ?? '';

    expect(classes('[data-layout="heroi"]')).toMatch(/\bgrid\b.*\btablet:grid-cols-/);
    expect(classes('[data-layout="portas"]')).toMatch(/\bgrid\b.*\btablet:grid-cols-2\b/);
    expect(classes('[data-layout="cartoes"]')).toMatch(/\bgrid\b.*\btablet:grid-cols-3\b/);
  });

  it('deixa o menu quebrar linha em telas estreitas', async () => {
    const el = await render();

    expect(el.querySelector('header nav')?.className).toMatch(/\bflex-wrap\b/);
  });

  it('dá alvo de toque de pelo menos 44 px aos links do menu', async () => {
    const el = await render();

    el.querySelectorAll('header nav a').forEach((a) => {
      expect(a.className).toMatch(/\bmin-h-11\b/);
    });
  });
});
