import { expect, test, type Page } from '@playwright/test';

/**
 * Issue #12: a logo, a espiral e as figuras são ativos oficiais da marca e não podem ser
 * deformados, cortados nem arredondados. Estes testes medem o que o navegador desenha.
 */

/** Proporção (largura / altura) do viewBox de cada arquivo da marca. */
const PROPORCAO = {
  espiral: 328.93 / 296.28, // logo-voir.svg oficial
  'espiral-preta': 328.93 / 296.28, // logo-voir-preto.svg: mesma geometria, só o fill preto
  'carinha-1': 89.47 / 87.39,
  'carinha-2': 88.55 / 84.53,
  'carinha-3': 87.55 / 85.11,
  'carinha-4': 87.52 / 89.26,
} as const;

const LARGURAS = [320, 360, 768, 1440] as const;
const TOLERANCIA = 0.01; // 1%

/** Pontos de exibição esperados: [seletor do host, tipo, quantidade mínima]. */
const PONTOS = [
  ['app-cabecalho app-logo app-espiral', 'espiral', 1],
  ['app-rodape app-logo app-espiral', 'espiral', 1],
  ['app-heroi app-espiral', 'espiral', 1],
  ['app-rodape > footer > app-espiral', 'espiral', 1],
  ['app-pessoas app-espiral', 'espiral-preta', 1],
  ...(['app-heroi', 'app-caminhos'] as const).flatMap((area) =>
    (['carinha-1', 'carinha-2', 'carinha-3', 'carinha-4'] as const).map(
      (c) => [`${area} app-figuras img[src="/marca/${c}.svg"]`, c, 1] as const,
    ),
  ),
] as const;

interface Medida {
  largura: number;
  altura: number;
  src: string;
  /** Propriedades que recortam ou arredondam no próprio elemento ou no host. */
  recorteProprio: string[];
  /** Ancestrais que recortam a caixa do SVG (clip-path, mask ou overflow com corte). */
  recorteAncestral: string[];
}

/** Mede o elemento que desenha a marca (o img dentro do host, ou o próprio host). */
async function medir(page: Page, seletor: string): Promise<Medida[]> {
  return page.locator(seletor).evaluateAll((hosts) =>
    hosts.map((host) => {
      const alvo = host.querySelector('img') ?? host;
      const caixa = alvo.getBoundingClientRect();
      const descrever = (el: Element) =>
        `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')}`;

      const recorteProprio: string[] = [];
      for (const el of new Set([alvo, host])) {
        const s = getComputedStyle(el);
        const raios = [
          s.borderTopLeftRadius,
          s.borderTopRightRadius,
          s.borderBottomLeftRadius,
          s.borderBottomRightRadius,
        ];
        if (raios.some((r) => parseFloat(r) > 0))
          recorteProprio.push(`border-radius em ${descrever(el)}`);
        if (s.clipPath !== 'none') recorteProprio.push(`clip-path em ${descrever(el)}`);
        if (s.maskImage !== 'none') recorteProprio.push(`mask em ${descrever(el)}`);
        if (s.overflow !== 'visible' && el !== alvo)
          recorteProprio.push(`overflow em ${descrever(el)}`);
        if (el instanceof HTMLImageElement && !['fill', 'contain'].includes(s.objectFit)) {
          recorteProprio.push(`object-fit ${s.objectFit} em ${descrever(el)}`);
        }
      }

      const recorteAncestral: string[] = [];
      const cabe = (r: DOMRect, raio: number) =>
        caixa.left >= r.left + raio - 0.5 &&
        caixa.right <= r.right - raio + 0.5 &&
        caixa.top >= r.top + raio - 0.5 &&
        caixa.bottom <= r.bottom - raio + 0.5;
      for (let el = host.parentElement; el; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (s.clipPath !== 'none') recorteAncestral.push(`clip-path em ${descrever(el)}`);
        if (s.maskImage !== 'none') recorteAncestral.push(`mask em ${descrever(el)}`);
        const corta = [s.overflowX, s.overflowY].some((o) => o !== 'visible');
        if (corta && el !== document.documentElement && el !== document.body) {
          const raio = Math.max(
            ...[
              s.borderTopLeftRadius,
              s.borderTopRightRadius,
              s.borderBottomLeftRadius,
              s.borderBottomRightRadius,
            ].map((r) => parseFloat(r) || 0),
          );
          if (!cabe(el.getBoundingClientRect(), raio)) {
            recorteAncestral.push(`overflow ${s.overflowX}/${s.overflowY} em ${descrever(el)}`);
          }
        }
      }
      // A página não rola na horizontal: a marca tem de caber na largura da janela.
      if (caixa.left < -0.5 || caixa.right > document.documentElement.clientWidth + 0.5) {
        recorteAncestral.push('fora da largura da janela');
      }

      return {
        largura: caixa.width,
        altura: caixa.height,
        src: alvo instanceof HTMLImageElement ? (alvo.getAttribute('src') ?? '') : '',
        recorteProprio,
        recorteAncestral,
      };
    }),
  );
}

for (const largura of LARGURAS) {
  test.describe(`marca em ${String(largura)} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/');
      await page.waitForFunction(() =>
        [...document.images].every((img) => img.complete && img.naturalWidth > 0),
      );
    });

    for (const [seletor, tipo, minimo] of PONTOS) {
      test(`${seletor}: arquivo oficial, proporção do viewBox e sem corte`, async ({ page }) => {
        const medidas = await medir(page, seletor);

        expect(medidas.length).toBeGreaterThanOrEqual(minimo);
        for (const m of medidas) {
          const arquivo =
            { espiral: 'logo-voir', 'espiral-preta': 'logo-voir-preto' }[tipo as string] ?? tipo;
          expect(m.src).toBe(`/marca/${arquivo}.svg`);
          expect(m.largura).toBeGreaterThan(0);
          expect(m.altura).toBeGreaterThan(0);
          const razao = m.largura / m.altura;
          expect(Math.abs(razao / PROPORCAO[tipo] - 1)).toBeLessThanOrEqual(TOLERANCIA);
          expect(m.recorteProprio).toEqual([]);
          expect(m.recorteAncestral).toEqual([]);
        }
      });
    }

    test('a espiral da logo é exibida com pelo menos 48 px (era 34)', async ({ page }) => {
      for (const area of ['app-cabecalho', 'app-rodape']) {
        const [m] = await medir(page, `${area} app-logo app-espiral`);
        expect(m?.largura).toBeGreaterThanOrEqual(48);
      }
    });

    test('as carinhas mantêm o arranjo 2 x 2 (2 e 1 em cima, 3 e 4 embaixo) dentro da caixa', async ({
      page,
    }) => {
      for (const area of ['app-heroi', 'app-caminhos']) {
        const caixa = await page.locator(`${area} app-figuras`).boundingBox();
        if (!caixa) throw new Error('figuras não renderizadas');
        const centros = await Promise.all(
          [1, 2, 3, 4].map(async (n) => {
            const c = await page
              .locator(`${area} app-figuras img[src="/marca/carinha-${String(n)}.svg"]`)
              .boundingBox();
            if (!c) throw new Error(`carinha ${String(n)} não renderizada`);
            expect(c.x).toBeGreaterThanOrEqual(caixa.x - 0.5);
            expect(c.y).toBeGreaterThanOrEqual(caixa.y - 0.5);
            expect(c.x + c.width).toBeLessThanOrEqual(caixa.x + caixa.width + 0.5);
            expect(c.y + c.height).toBeLessThanOrEqual(caixa.y + caixa.height + 0.5);
            const direita = c.x + c.width / 2 > caixa.x + caixa.width / 2;
            const embaixo = c.y + c.height / 2 > caixa.y + caixa.height / 2;
            return `${embaixo ? 'baixo' : 'cima'}-${direita ? 'direita' : 'esquerda'}`;
          }),
        );
        expect(centros).toEqual([
          'cima-direita',
          'cima-esquerda',
          'baixo-esquerda',
          'baixo-direita',
        ]);
      }
    });
  });
}

test('a espiral do sistema é exibida com pelo menos 40 px (era 30)', async ({ page }) => {
  await page.goto('/sistema/entrar');
  await page.locator('app-marca-sistema').waitFor();
  const [m] = await medir(page, 'app-marca-sistema app-espiral');
  expect(m?.largura).toBeGreaterThanOrEqual(40);
  const link = await page.locator('app-marca-sistema a').boundingBox();
  expect(link?.height, 'alvo de toque').toBeGreaterThanOrEqual(44);
});
