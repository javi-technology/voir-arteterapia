import { expect, test } from '@playwright/test';

/**
 * Issue 14: Para empresas é o foco (primeiro e maior), Para pessoas é secundário, e a curva
 * suave substitui a faixa ondulada. Mede o que o navegador desenha em várias larguras.
 */
const LARGURAS = [320, 360, 768, 1440];

for (const largura of LARGURAS) {
  test.describe(`hierarquia e transição em ${String(largura)} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/');
    });

    test('sem rolagem horizontal', async ({ page }) => {
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBeLessThanOrEqual(0);
    });

    test('a porta de empresas vem antes e é maior que a de pessoas', async ({ page }) => {
      const portas = page.locator('[data-layout="portas"] > div');
      const empresas = await portas.nth(0).boundingBox();
      const pessoas = await portas.nth(1).boundingBox();
      if (!empresas || !pessoas) throw new Error('portas não renderizadas');

      expect(await portas.nth(0).locator('h3').textContent()).toContain('Para empresas');
      const antes = largura >= 720 ? empresas.x < pessoas.x : empresas.y < pessoas.y;
      expect(antes).toBe(true);
      expect(empresas.width * empresas.height).toBeGreaterThan(pessoas.width * pessoas.height);
    });

    test('as figuras da porta de pessoas não cobrem o texto nem o link', async ({ page }) => {
      const porta = page.locator('[data-layout="portas"] > div').nth(1);
      const figuras = await porta.locator('app-figuras').boundingBox();
      if (!figuras) throw new Error('figuras não renderizadas');

      for (const seletor of ['h3', 'p', 'a']) {
        const caixa = await porta.locator(seletor).first().boundingBox();
        if (!caixa) throw new Error(`${seletor} não renderizado`);
        const sobrepoe =
          caixa.x < figuras.x + figuras.width &&
          figuras.x < caixa.x + caixa.width &&
          caixa.y < figuras.y + figuras.height &&
          figuras.y < caixa.y + caixa.height;
        expect(sobrepoe, `${seletor} sobrepõe as figuras`).toBe(false);
      }
    });

    test('a curva suave não cobre a espiral nem as figuras da marca', async ({ page }) => {
      const pares: [string, string][] = [
        ['footer > app-transicao', 'footer > app-espiral'],
        ['#topo > app-transicao', 'app-heroi app-espiral'],
        ['#topo > app-transicao', 'app-heroi app-figuras'],
      ];
      for (const [curva, ativo] of pares) {
        const a = await page.locator(curva).boundingBox();
        const b = await page.locator(ativo).boundingBox();
        if (!a || !b) throw new Error(`${curva} ou ${ativo} não renderizado`);
        const sobrepoe =
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height;
        expect(sobrepoe, `${curva} cobre ${ativo}`).toBe(false);
      }
    });

    test('a curva suave ocupa a largura toda embaixo do herói e no topo do rodapé', async ({
      page,
    }) => {
      for (const seletor of ['#topo > app-transicao', 'footer > app-transicao']) {
        const caixa = await page.locator(seletor).boundingBox();
        if (!caixa) throw new Error(`${seletor} não renderizado`);
        expect(Math.round(caixa.width)).toBe(largura);
        expect(Math.round(caixa.height)).toBe(largura >= 720 ? 84 : 52);
      }
    });
  });
}
