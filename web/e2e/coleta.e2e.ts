import { expect, test, type Page } from '@playwright/test';

/**
 * Issue 4: questionário público por link, no navegador real, com a `api` simulada.
 * Com PRINTS_DIR definido, salva prints da página para a revisão do Ateliê.
 */
const TOKEN = 'T'.repeat(43);
const COLETA = {
  minimoRespondentes: 5,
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

/** Razão de contraste WCAG entre duas cores CSS `rgb(...)`. */
function contraste(a: string, b: string): number {
  const luminancia = (cor: string) => {
    const [r = 0, g = 0, bl = 0] = (cor.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    const canal = (c: number) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(bl);
  };
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((claro ?? 0) + 0.05) / ((escuro ?? 0) + 0.05);
}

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
      await expect(page).toHaveTitle('Responder pesquisa | Voir arteterapia');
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
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(COLETA.questionario.titulo);

      const alturas = await page
        .locator('fieldset label')
        .evaluateAll((labels) => labels.map((l) => l.getBoundingClientRect().height));
      expect(alturas.length).toBe(15);
      for (const altura of alturas) expect(altura).toBeGreaterThanOrEqual(44);
    });

    test('item 2: indisponível tem texto neutro, h1 e título de aba próprios', async ({ page }) => {
      await page.route(`**/api/coleta/${TOKEN}`, (rota) =>
        rota.fulfill({ status: 410, json: { erro: 'coleta_encerrada' } }),
      );
      await page.goto(`/responder/${TOKEN}`);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Esta pesquisa não está recebendo respostas no momento.',
      );
      await expect(page).toHaveTitle('Pesquisa indisponível | Voir arteterapia');
      await expect(page.locator('form')).toHaveCount(0);
      await print(page, `responder-indisponivel-${String(largura)}`);
    });

    test('item 2: agendada mostra a data de início', async ({ page }) => {
      await page.route(`**/api/coleta/${TOKEN}`, (rota) =>
        rota.fulfill({
          status: 409,
          json: { erro: 'coleta_nao_iniciada', inicioColeta: '2027-03-01' },
        }),
      );
      await page.goto(`/responder/${TOKEN}`);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Esta pesquisa começa em 01/03/2027.',
      );
      await expect(page).toHaveTitle('Pesquisa agendada | Voir arteterapia');
      await print(page, `responder-agendada-${String(largura)}`);
    });

    test('5f: título focado por programa sem anel; o anel continua nas opções', async ({
      page,
    }) => {
      await page.route(`**/api/coleta/${TOKEN}`, (rota) =>
        rota.fulfill({ status: 410, json: { erro: 'coleta_encerrada' } }),
      );
      await page.goto(`/responder/${TOKEN}`);
      const titulo = page.getByRole('heading', { level: 1 });
      await expect(titulo).toBeFocused();
      expect(await titulo.evaluate((h) => getComputedStyle(h).outlineStyle)).toBe('none');

      await simularApi(page);
      await page.goto(`/responder/${TOKEN}`);
      await page.locator('#opcao-ritmo-1-0').focus();
      await page.keyboard.press('ArrowRight');
      const opcao = page.locator('fieldset label').nth(1);
      await expect(opcao.locator('input')).toBeFocused();
      expect(await opcao.evaluate((l) => getComputedStyle(l).outlineStyle)).not.toBe('none');
    });

    test('5b: o link do resumo de erros leva o foco ao primeiro radio da pergunta', async ({
      page,
    }) => {
      await simularApi(page);
      await page.goto(`/responder/${TOKEN}`);
      await page.getByRole('button', { name: 'Enviar respostas' }).click();

      await page.getByRole('alert').getByRole('link', { name: 'Pergunta 2' }).click();

      await expect(page.locator('#opcao-ritmo-2-0')).toBeFocused();
    });

    test('item 1: marcada por forma (círculo preenchido, borda mais grossa) e contraste de 3:1', async ({
      page,
    }) => {
      await simularApi(page);
      await page.goto(`/responder/${TOKEN}`);
      const grupo = page.getByRole('group', { name: /^1\. / });
      await grupo.getByLabel('Frequentemente').check();
      await expect(page.getByText('1 de 3 respondidas').first()).toBeVisible();

      const medir = (rotulo: string) =>
        grupo.locator('label', { hasText: rotulo }).evaluate((label) => {
          const radio = label.querySelector('input') as HTMLInputElement;
          const r = getComputedStyle(radio);
          const l = getComputedStyle(label);
          return {
            radioBorda: r.borderTopColor,
            radioFundo: r.backgroundColor,
            fundoLinha: l.backgroundColor,
            sombraLinha: l.boxShadow,
          };
        });
      const marcada = await medir('Frequentemente');
      const livre = await medir('Raramente');

      expect(marcada.radioFundo).not.toBe(livre.radioFundo); // círculo preenchido
      expect(marcada.sombraLinha).not.toBe('none'); // borda mais grossa
      expect(livre.sombraLinha).toBe('none');
      expect(contraste(marcada.radioFundo, marcada.fundoLinha)).toBeGreaterThanOrEqual(3);
      expect(contraste(marcada.radioBorda, marcada.fundoLinha)).toBeGreaterThanOrEqual(3);
      expect(contraste(livre.radioBorda, livre.fundoLinha)).toBeGreaterThanOrEqual(3);
      await print(page, `responder-marcada-${String(largura)}`);
    });
  });
}
