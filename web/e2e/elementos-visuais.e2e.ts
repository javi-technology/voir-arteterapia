import { expect, test, type Page } from '@playwright/test';

/** Issue #30: a faixa de palavras inteira e sem distorção, e o pincel da galeria contínuo e macio. */

for (const largura of [320, 360, 768, 1440, 1920, 2560]) {
  test(`faixa de palavras em ${String(largura)} px: sem corte, sem distorção e de ponta a ponta`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    const m = await page.locator('app-faixa-palavras svg').evaluate((svg: SVGSVGElement) => {
      const faixa = svg.querySelector<SVGPathElement>(':scope > path');
      const texto = svg.querySelector('text');
      const matriz = faixa?.getScreenCTM();
      if (!faixa || !texto || !matriz) throw new Error('faixa não renderizada');
      const naTela = (caixa: DOMRect, folga: number) => ({
        topo: matriz.f + matriz.d * (caixa.y - folga),
        base: matriz.f + matriz.d * (caixa.y + caixa.height + folga),
        esquerda: matriz.e + matriz.a * caixa.x,
        direita: matriz.e + matriz.a * (caixa.x + caixa.width),
      });
      // Letras além do fim da curva não são desenhadas (extensão zero): ficam fora da medida.
      const letras = Array.from({ length: texto.getNumberOfChars() }, (_, i) =>
        texto.getExtentOfChar(i),
      ).filter((e) => e.width > 0 && e.height > 0);
      const x = Math.min(...letras.map((e) => e.x));
      const y = Math.min(...letras.map((e) => e.y));
      const caixaTexto = new DOMRect(
        x,
        y,
        Math.max(...letras.map((e) => e.x + e.width)) - x,
        Math.max(...letras.map((e) => e.y + e.height)) - y,
      );
      const s = svg.getBoundingClientRect();
      // Distância da linha de base da 1ª letra ao meio da faixa.
      const base = texto.getStartPositionOfChar(0);
      const comprimento = faixa.getTotalLength();
      const desvio = Math.min(
        ...Array.from({ length: 400 }, (_, i) => {
          const p = faixa.getPointAtLength(Math.min(i * 0.5, comprimento));
          return Math.hypot(p.x - base.x, p.y - base.y);
        }),
      );
      return {
        desvio,
        svg: { topo: s.top, base: s.bottom, esquerda: s.left, direita: s.right },
        faixa: naTela(faixa.getBBox(), parseFloat(getComputedStyle(faixa).strokeWidth) / 2),
        texto: naTela(caixaTexto, 0),
        escala: { x: matriz.a, y: matriz.d, b: matriz.b, c: matriz.c },
        corpo: parseFloat(getComputedStyle(texto).fontSize) * matriz.d,
      };
    });

    expect(m.svg.direita - m.svg.esquerda).toBeCloseTo(largura, 0);
    for (const parte of [m.faixa, m.texto]) {
      expect(parte.topo).toBeGreaterThanOrEqual(m.svg.topo);
      expect(parte.base).toBeLessThanOrEqual(m.svg.base);
      expect(parte.direita).toBeGreaterThanOrEqual(m.svg.direita);
    }
    expect(m.faixa.esquerda).toBeLessThanOrEqual(m.svg.esquerda);
    // A primeira palavra começa inteira, logo depois da borda da tela.
    expect(m.texto.esquerda).toBeGreaterThanOrEqual(m.svg.esquerda + 4);
    expect(m.texto.esquerda).toBeLessThanOrEqual(m.svg.esquerda + 24);
    expect(m.escala.x).toBeCloseTo(m.escala.y, 3);
    expect([m.escala.b, m.escala.c]).toEqual([0, 0]);
    expect(m.corpo).toBeGreaterThanOrEqual(18);
    // Letras centradas na espessura: a linha de base desce cerca de um terço do corpo.
    expect(m.desvio).toBeGreaterThan(m.corpo * 0.25);
    expect(m.desvio).toBeLessThan(m.corpo * 0.4);
  });
}

/** Opacidade do véu (0 a 1) em pontos normalizados da tela da obra. */
function veu(page: Page, pontos: [number, number][]): Promise<number[]> {
  return page.locator('app-revelacao-obra canvas').evaluate((canvas: HTMLCanvasElement, ps) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas sem contexto 2d');
    return ps.map(([x, y]) => {
      const px = ctx.getImageData(
        Math.floor(x * canvas.width),
        Math.floor(y * canvas.height),
        1,
        1,
      );
      return (px.data[3] ?? 0) / 255;
    });
  }, pontos);
}

test('pincel com mouse rápido: traço contínuo, com borda esfumada e sem riscos', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const canvas = page.locator('app-revelacao-obra canvas');
  await canvas.scrollIntoViewIfNeeded();
  const caixa = await canvas.boundingBox();
  if (!caixa) throw new Error('canvas não renderizado');

  // Dois eventos só: sem interpolação, sobrariam duas manchas isoladas.
  await page.mouse.move(caixa.x + caixa.width * 0.2, caixa.y + caixa.height * 0.5);
  await page.mouse.move(caixa.x + caixa.width * 0.8, caixa.y + caixa.height * 0.5);

  const centro = await veu(
    page,
    Array.from({ length: 50 }, (_, i) => [0.2 + (i / 49) * 0.58, 0.5] as [number, number]),
  );
  expect(Math.max(...centro)).toBeLessThan(0.1);

  // Do centro para fora: o véu só aumenta, passando por meios-tons, até ficar intacto.
  const perfil = await veu(
    page,
    Array.from({ length: 100 }, (_, i) => [0.5, 0.5 - (i / 99) * 0.3] as [number, number]),
  );
  perfil.reduce((antes, agora) => {
    expect(agora).toBeGreaterThanOrEqual(antes - 0.02);
    return agora;
  });
  expect(perfil.at(-1)).toBe(1);
  expect(perfil.filter((a) => a > 0.1 && a < 0.9).length).toBeGreaterThanOrEqual(5);
});

test.describe('pincel no celular', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

  test('a rolagem revela aos poucos, num traço só, e termina com a pintura inteira', async ({
    page,
  }) => {
    await page.goto('/');
    const canvas = page.locator('app-revelacao-obra canvas');
    const rolarAte = (fracaoDaJanela: number) =>
      canvas.evaluate((c, f) => {
        window.scrollBy(0, c.getBoundingClientRect().top - window.innerHeight * f);
      }, fracaoDaJanela);

    await rolarAte(0.78);
    await expect
      .poll(async () => (await veu(page, [[0.03, 0.5]]))[0], { message: 'início do traço' })
      .toBeLessThan(0.2);
    await expect(canvas).not.toHaveClass(/opacity-0/);

    // Toda a área revelada é uma mancha única (sem ilhas).
    const ilhas = await canvas.evaluate((c: HTMLCanvasElement) => {
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('canvas sem contexto 2d');
      const { width: l, height: a } = c;
      const { data } = ctx.getImageData(0, 0, l, a);
      const visto = new Uint8Array(l * a);
      const aberto = (p: number) => (data[p * 4 + 3] ?? 255) < 128;
      let total = 0;
      for (let i = 0; i < l * a; i++) {
        if (visto[i] || !aberto(i)) continue;
        total++;
        const pilha = [i];
        visto[i] = 1;
        for (let p = pilha.pop(); p !== undefined; p = pilha.pop()) {
          const x = p % l;
          for (const v of [x > 0 ? p - 1 : -1, x < l - 1 ? p + 1 : -1, p - l, p + l]) {
            if (v < 0 || v >= l * a || visto[v] || !aberto(v)) continue;
            visto[v] = 1;
            pilha.push(v);
          }
        }
      }
      return total;
    });
    expect(ilhas).toBe(1);

    await rolarAte(0.3);
    await expect(canvas).toHaveClass(/opacity-0/);
    await expect(page.locator('app-revelacao-obra output')).toHaveText('Pintura revelada.');
  });

  for (const altura of [0.5, 0.3]) {
    test(`"Recomeçar" cobre a obra a ${String(altura * 100)}% da tela e a rolagem volta a pintar`, async ({
      page,
    }) => {
      await page.goto('/');
      const canvas = page.locator('app-revelacao-obra canvas');
      const status = page.locator('app-revelacao-obra output');
      await canvas.evaluate((c, f) => {
        window.scrollBy(0, c.getBoundingClientRect().top - window.innerHeight * f);
      }, altura);
      await expect(canvas).toHaveClass(/opacity-0/);

      await page.getByRole('button', { name: 'Recomeçar' }).tap();
      await expect(canvas).not.toHaveClass(/opacity-0/);
      await expect(status).toHaveText('');
      expect(await veu(page, [[0.03, 0.5]])).toEqual([1]);

      // Um pouco de rolagem pinta só o começo.
      await page.evaluate(() => {
        window.scrollBy(0, 60);
      });
      await expect.poll(async () => (await veu(page, [[0.03, 0.5]]))[0]).toBeLessThan(0.2);
      await expect(canvas).not.toHaveClass(/opacity-0/);

      // Voltar também conta: a pintura termina sem a obra precisar sair da tela.
      await page.evaluate(() => {
        window.scrollBy(0, -200);
      });
      await expect(canvas).toHaveClass(/opacity-0/);
      await expect(status).toHaveText('Pintura revelada.');
    });
  }
});
