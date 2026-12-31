import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { SiteInstitucional } from './features/site/site-institucional';
import { LINKS_SITE } from './shared/links';
import { TEXTO_HEROI } from './features/site/heroi/textos';
import { CURVA_SUAVE } from './shared/transicao';

// jsdom não tem canvas: a capa da galeria simplesmente não é desenhada nos testes.
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function render(): Promise<HTMLElement> {
  TestBed.configureTestingModule({ imports: [SiteInstitucional] });
  const fixture = TestBed.createComponent(SiteInstitucional);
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
    expect(texto(h1[0])).toBe('Arte para ver o que importa');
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

  it('mostra o acesso ao sistema no menu e no rodapé, no caminho /sistema do mesmo domínio', async () => {
    const el = await render();
    const nav = el.querySelector('header nav') as HTMLElement;
    const rodape = el.querySelector('footer') as HTMLElement;

    expect(links(nav, 'Acessar o sistema').map((a) => a.getAttribute('href'))).toEqual([
      '/sistema',
    ]);
    expect(links(rodape, 'Acessar o sistema').map((a) => a.getAttribute('href'))).toEqual([
      '/sistema',
    ]);
  });

  it('toda âncora interna aponta para um elemento existente (salvo placeholders marcados)', async () => {
    const el = await render();
    const quebradas = [...el.querySelectorAll('a[href^="#"]')]
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => !href.startsWith('#placeholder-'))
      .filter((href) => !el.querySelector(href));

    expect(quebradas).toEqual([]);
  });

  it('marca como placeholder todo link ainda não definido (o do sistema já é definitivo)', () => {
    Object.entries(LINKS_SITE)
      .filter(([nome]) => nome !== 'sistema')
      .forEach(([, href]) => {
        expect(href).toMatch(/placeholder/i);
      });
  });

  it('"Acessar o sistema" leva ao /sistema do próprio site, sem host placeholder (issue #24)', async () => {
    const el = await render();
    const acessos = [...el.querySelectorAll('a')].filter((a) => texto(a) === 'Acessar o sistema');

    expect(LINKS_SITE.sistema).toBe('/sistema');
    expect(el.innerHTML).not.toMatch(/\.invalid/);
    expect(acessos).toHaveLength(2);
    acessos.forEach((a) => {
      expect(a.getAttribute('href')).toBe('/sistema');
      expect(a.hasAttribute('data-placeholder')).toBe(false);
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
  it('o herói leva para o contato pelo WhatsApp e para a atuação com empresas', async () => {
    const el = await render();
    const heroi = el.querySelector('app-heroi') as HTMLElement;

    expect(links(heroi, 'Conversar pelo WhatsApp')[0]?.getAttribute('href')).toBe('#contato');
    expect(links(heroi, 'Conhecer a atuação para empresas')[0]?.getAttribute('href')).toBe(
      '#empresas',
    );
  });

  it('oferece duas portas, com Para empresas primeiro e Para pessoas depois', async () => {
    const el = await render();
    const portas = el.querySelector('#caminhos') as HTMLElement;

    expect([...portas.querySelectorAll('h3')].map(texto)).toEqual([
      'Para empresas',
      'Para pessoas',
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
    expect(links(rodape, 'Chamar no WhatsApp')[0]?.getAttribute('href')).toBe(LINKS_SITE.whatsapp);
    expect(links(rodape, 'Política de privacidade')[0]?.getAttribute('href')).toBe(
      LINKS_SITE.privacidade,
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

  it('usa a espiral oficial e as quatro carinhas oficiais em SVG', async () => {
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
    const carinhas = [1, 2, 3, 4].map((n) => `carinha-${String(n)}.svg`);
    el.querySelectorAll('app-figuras').forEach((figuras) => {
      const usadas = [...figuras.querySelectorAll('img')].map((img) => img.getAttribute('src'));
      expect(usadas.sort()).toEqual(carinhas.map((c) => `/marca/${c}`));
    });
    ['logo-voir.svg', ...carinhas].forEach((arquivo) => {
      expect(fontes).toContain(`/marca/${arquivo}`);
      expect(existsSync(resolve(__dirname, '../assets/marca', arquivo))).toBe(true);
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
    el.querySelectorAll('app-figuras').forEach((figuras) => {
      expect(figuras.getAttribute('aria-hidden')).toBe('true');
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

  it('reserva espaço (embaixo ou à direita do texto) para as figuras das portas e cartões', async () => {
    const el = await render();
    const comTexto = [...el.querySelectorAll('app-figuras')].filter((f) =>
      f.parentElement?.querySelector('h3, p'),
    );

    expect(comTexto.length).toBeGreaterThan(0);
    comTexto.forEach((figuras) => {
      const largura = Number(/(?:^|\s)w-\[(\d+)px\]/.exec(figuras.className)?.[1] ?? NaN);
      const pai = figuras.parentElement?.className ?? '';
      const embaixo = Number(/(?:^|\s)pb-\[(\d+)px\]/.exec(pai)?.[1] ?? 0);
      const aDireita = Number(/(?:^|\s)pr-\[(\d+)px\]/.exec(pai)?.[1] ?? 0);

      // Faixa embaixo (figuras + 10 px da borda + 8 px de respiro) ou coluna à direita (figuras + 14 px + 8 px).
      expect(embaixo >= largura + 10 + 8 || aDireita >= largura + 14 + 8).toBe(true);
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
    expect(classes('[data-layout="portas"]')).toMatch(
      /\bgrid\b.*\btablet:grid-cols-\[1\.45fr_1fr\]/,
    );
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

describe('issue 14: Para empresas é o foco, Para pessoas é secundário', () => {
  it('o menu traz Para empresas primeiro, como botão cheio, e Para pessoas como link', async () => {
    const el = await render();
    const nav = el.querySelector('header nav') as HTMLElement;
    const itens = [...nav.querySelectorAll('a')];

    expect(itens.map(texto)).toEqual([
      'Para empresas',
      'Para pessoas',
      'Galeria',
      'Acessar o sistema',
    ]);
    const [empresas, pessoas] = itens;
    expect(empresas?.className).toMatch(/\bbg-creme-claro\b/);
    expect(empresas?.className).toMatch(/\btext-verde-profundo\b/);
    expect(empresas?.className).toMatch(/\brounded-full\b/);
    expect(empresas?.className).toMatch(/\bfont-extrabold\b/);
    expect(empresas?.className).not.toMatch(/(?:^|\s)underline\b/);
    expect(pessoas?.className).toMatch(/(?:^|\s)underline\b/);
    expect(pessoas?.className).not.toMatch(/\bbg-/);
  });

  it('a porta de empresas é a maior, escura e com botão; a de pessoas é menor e só com link', async () => {
    const el = await render();
    const portas = [...el.querySelectorAll('[data-layout="portas"] > div')] as HTMLElement[];
    const [empresas, pessoas] = portas;

    expect(portas).toHaveLength(2);
    expect(texto(empresas?.querySelector('h3'))).toBe('Para empresas');
    expect(empresas?.className).toMatch(/\bescuro\b/);
    expect(empresas?.className).toMatch(/\bbg-verde-profundo\b/);
    expect(empresas?.querySelector('a')?.className).toMatch(/\bbtn\b/);
    expect(empresas?.querySelector('h3')?.className).toMatch(/text-\[2\.1rem\]/);

    expect(texto(pessoas?.querySelector('h3'))).toBe('Para pessoas');
    expect(pessoas?.querySelector('a')?.className).toMatch(/\blink-cartao\b/);
    expect(pessoas?.querySelector('a')?.className).not.toMatch(/\bbtn\b/);
    expect(pessoas?.querySelector('h3')?.className).toMatch(/text-\[1\.4rem\]/);
  });

  it('na página, a seção Para empresas vem antes de Para pessoas', async () => {
    const el = await render();
    const ordem = [...el.querySelectorAll('main section[id]')].map((s) => s.id);

    expect(ordem).toEqual(['caminhos', 'empresas', 'pessoas', 'galeria']);
  });

  it('o texto do herói vem de um ponto único (TEXTO_HEROI), com a redação aprovada', async () => {
    const el = await render();
    const heroi = el.querySelector('app-heroi') as HTMLElement;

    expect(texto(heroi.querySelector('h1'))).toBe(
      `${TEXTO_HEROI.titulo.antes} ${TEXTO_HEROI.titulo.destaque} ${TEXTO_HEROI.titulo.depois}`,
    );
    expect(texto(heroi.querySelector('h1 strong'))).toBe(TEXTO_HEROI.titulo.destaque);
    expect(texto(heroi.querySelector('h1 + p'))).toContain(TEXTO_HEROI.apoio);
    expect(texto(heroi.querySelector('h1 + p'))).toBe(
      'Arteterapia para pessoas e equipes: cor, forma e criação para olhar com calma, sem precisar saber desenhar.',
    );
    expect(heroi.querySelector('h1 + p [data-placeholder]')).toBeNull();
  });
});

describe('issue 14: transição em curva suave (opção A)', () => {
  it('não usa mais a faixa ondulada antiga', async () => {
    const el = await render();

    expect(el.querySelector('.onda')).toBeNull();
  });

  it('usa a mesma curva suave embaixo do herói e no topo do rodapé', async () => {
    const el = await render();
    const heroi = el.querySelector('#topo > app-transicao');
    const rodape = el.querySelector('footer > app-transicao');
    const curva = (t: Element | null): string =>
      t?.querySelector('svg path')?.getAttribute('d') ?? '';

    expect(heroi).not.toBeNull();
    expect(rodape).not.toBeNull();
    expect(curva(heroi)).toBe(CURVA_SUAVE);
    expect(curva(rodape)).toBe(CURVA_SUAVE);
    expect(heroi?.className).toMatch(/\bbottom-0\b|-bottom-px/);
    expect(rodape?.className).toMatch(/\btop-0\b|-top-px/);
    expect(rodape?.className).toMatch(/-scale-y-100/);
  });

  it('pinta a curva com o creme do conteúdo, por token, e a esconde dos leitores de tela', async () => {
    const el = await render();

    expect(el.querySelectorAll('app-transicao')).toHaveLength(2);
    el.querySelectorAll('app-transicao').forEach((t) => {
      expect(t.getAttribute('aria-hidden')).toBe('true');
      expect(t.className).toMatch(/\btext-creme\b/);
      expect(t.querySelector('path')?.getAttribute('fill')).toBe('currentColor');
    });
  });

  it('a curva é mais baixa no celular e mais alta a partir do tablet', async () => {
    const el = await render();

    expect(el.querySelectorAll('app-transicao svg')).toHaveLength(2);
    el.querySelectorAll('app-transicao svg').forEach((svg) => {
      expect(svg.getAttribute('class')).toMatch(/\bh-\[52px\]/);
      expect(svg.getAttribute('class')).toMatch(/\btablet:h-\[84px\]/);
    });
  });
});

describe('issue 14: refinos do Ateliê', () => {
  it('equilibra as linhas do título do herói (text-balance), sem palavra sozinha no fim', async () => {
    const el = await render();

    expect(el.querySelector('app-heroi h1')?.className).toMatch(/\btext-balance\b/);
  });

  it('no desktop, as figuras da porta de pessoas crescem (116 px) com espaço reservado à direita', async () => {
    const el = await render();
    const figuras = el.querySelector('[data-layout="portas"] > div:nth-child(2) app-figuras');
    const porta = figuras?.parentElement?.className ?? '';
    const largura = Number(/\bdesktop:w-\[(\d+)px\]/.exec(figuras?.className ?? '')?.[1] ?? NaN);
    const reserva = Number(/\bdesktop:pr-\[(\d+)px\]/.exec(porta)?.[1] ?? 0);

    expect(figuras?.className).toMatch(/(?:^|\s)w-\[64px\]/);
    expect(largura).toBe(116);
    expect(reserva).toBeGreaterThanOrEqual(largura + 14 + 8);
  });
});
