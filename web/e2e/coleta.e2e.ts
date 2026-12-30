import { expect, test, type Page } from '@playwright/test';

/**
 * Issue 4: questionário público por link, no navegador real, com a `api` simulada.
 * Com PRINTS_DIR definido, salva prints da página para a revisão do Ateliê.
 */
const TOKEN = 'T'.repeat(43);
const COLETA = {
  empresa: 'Alfa Cuidados',
  projeto: 'Clima 2027',
  questionario: {
    id: 'copsoq-ii',
    versao: 'placeholder-1',
    placeholder: true,
    titulo: 'Questionário sobre o trabalho (versão de teste)',
    instrucoes:
      'Responda pensando nas últimas quatro semanas de trabalho. Não há respostas certas ou erradas.',
    escalas: {
      frequencia: {
        valores: [0, 1, 2, 3, 4],
        rotulos: ['Nunca', 'Raramente', 'Às vezes', 'Frequentemente', 'Sempre'],
      },
    },
    dimensoes: [
      {
        id: 'exemplo-ritmo',
        nome: 'Ritmo de trabalho (exemplo)',
        sentido: 'maior-pior',
        escala: 'frequencia',
        itens: [
          { id: 'ritmo-1', texto: 'Pergunta de exemplo 1 sobre o ritmo do seu trabalho.' },
          { id: 'ritmo-2', texto: 'Pergunta de exemplo 2 sobre o ritmo do seu trabalho.' },
        ],
      },
      {
        id: 'exemplo-apoio',
        nome: 'Apoio no trabalho (exemplo)',
        sentido: 'maior-melhor',
        escala: 'frequencia',
        itens: [{ id: 'apoio-1', texto: 'Pergunta de exemplo 1 sobre o apoio que você recebe.' }],
      },
    ],
  },
};

const PRINTS = process.env['PRINTS_DIR'];

async function print(page: Page, nome: string): Promise<void> {
  if (PRINTS) await page.screenshot({ path: `${PRINTS}/${nome}.png`, fullPage: true });
}

async function simularApi(page: Page): Promise<{ corpos: unknown[] }> {
  const corpos: unknown[] = [];
  await page.route(`**/api/coleta/${TOKEN}`, (rota) => rota.fulfill({ json: COLETA }));
  await page.route(`**/api/coleta/${TOKEN}/respostas`, (rota) => {
    corpos.push(rota.request().postDataJSON());
    return rota.fulfill({ status: 201, json: { ok: true } });
  });
  return { corpos };
}

for (const largura of [360, 1440]) {
  test.describe(`responder em ${String(largura)} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
    });

    test('responde sem login e envia só as respostas', async ({ page }) => {
      const { corpos } = await simularApi(page);
      await page.goto(`/responder/${TOKEN}`);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(COLETA.questionario.titulo);
      await expect(page).toHaveTitle('Pesquisa | Voir arteterapia');
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBeLessThanOrEqual(0);
      await print(page, `responder-${String(largura)}`);

      await page.getByRole('button', { name: 'Enviar respostas' }).click();
      const resumo = page.getByRole('alert');
      await expect(resumo).toContainText('3 perguntas sem resposta');
      await expect(resumo).toBeFocused();
      await print(page, `responder-erros-${String(largura)}`);

      await page
        .getByRole('group', { name: /1\. Pergunta de exemplo 1 sobre o ritmo/ })
        .getByLabel('Sempre')
        .check();
      await page.getByRole('group', { name: /2\. / }).getByLabel('Nunca').check();
      await page.getByRole('group', { name: /3\. / }).getByLabel('Às vezes').check();
      await page.getByRole('button', { name: 'Enviar respostas' }).click();

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Obrigado por responder!');
      expect(corpos).toEqual([{ respostas: { 'ritmo-1': 4, 'ritmo-2': 0, 'apoio-1': 2 } }]);
      await print(page, `responder-obrigado-${String(largura)}`);
    });

    test('cada opção tem alvo de toque de ao menos 44 px', async ({ page }) => {
      await simularApi(page);
      await page.goto(`/responder/${TOKEN}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      const alturas = await page
        .locator('fieldset label')
        .evaluateAll((labels) => labels.map((l) => l.getBoundingClientRect().height));
      expect(alturas.length).toBe(15);
      for (const altura of alturas) expect(altura).toBeGreaterThanOrEqual(44);
    });

    test('link encerrado explica e não mostra formulário', async ({ page }) => {
      await page.route(`**/api/coleta/${TOKEN}`, (rota) =>
        rota.fulfill({ status: 410, json: { erro: 'coleta_encerrada' } }),
      );
      await page.goto(`/responder/${TOKEN}`);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Esta pesquisa foi encerrada',
      );
      await expect(page.locator('form')).toHaveCount(0);
      await print(page, `responder-encerrada-${String(largura)}`);
    });
  });
}
