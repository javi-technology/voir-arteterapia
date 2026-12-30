import { expect, type Page, test } from '@playwright/test';
import { claimsDoBearer, entrarComo } from './apoio/sessao';
import { RELATORIO_BLOQUEADO, RELATORIO_EM_COLETA, RELATORIO_LIBERADO } from './dados/relatorio';

/**
 * Issue #5: tela do relatório no navegador, com a `api` simulada (page.route).
 * A sessão passa pelo login real da #2, com o emulador do Auth simulado (e2e/apoio/sessao.ts).
 */
const ADMIN = '/sistema/admin/empresas/emp-a/projetos/proj-a/relatorio';
const EMPRESA = '/sistema/empresa/projetos/proj-a/relatorio';

async function simularApi(page: Page, corpo: unknown) {
  const chamadas: { url: string; autorizacao: string | undefined }[] = [];
  await page.route('**/api/**', async (rota) => {
    const pedido = rota.request();
    if (!pedido.url().includes('/relatorio')) {
      await rota.fulfill({ status: 404, json: { erro: 'nao_simulado' } });
      return;
    }
    chamadas.push({
      url: new URL(pedido.url()).pathname,
      autorizacao: pedido.headers()['authorization'],
    });
    if (pedido.url().endsWith('/pdf')) {
      await rota.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: { 'Content-Disposition': 'attachment; filename="relatorio-copsoq-clima.pdf"' },
        body: '%PDF-1.7 teste',
      });
      return;
    }
    await rota.fulfill({ status: 200, json: corpo });
  });
  return chamadas;
}

for (const largura of [360, 1440]) {
  test.describe(`relatório em ${String(largura)} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
    });

    test('admin vê o relatório do projeto, sem rolagem horizontal', async ({ page }) => {
      const chamadas = await simularApi(page, RELATORIO_LIBERADO);

      await entrarComo(page, 'admin', ADMIN);

      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Clima e saúde emocional 2026',
      );
      await expect(page.locator('[data-dimensao]')).toHaveCount(16);
      expect(chamadas[0]?.url).toBe('/api/admin/empresas/emp-a/projetos/proj-a/relatorio');
      expect(claimsDoBearer(chamadas[0]?.autorizacao)).toMatchObject({ papel: 'admin' });
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBeLessThanOrEqual(0);
    });

    test('as barras respeitam a pontuação (largura proporcional à trilha)', async ({ page }) => {
      await simularApi(page, RELATORIO_LIBERADO);
      await entrarComo(page, 'admin', ADMIN);

      const barra = page.locator('[data-dimensao="ritmo"] [role="img"]');
      await expect(barra).toHaveAttribute(
        'aria-label',
        'Ritmo de trabalho, 71,2 de 100, atenção, quanto maior pior, 23 respondentes',
      );
      const trilha = await barra.boundingBox();
      const preenchido = await barra.locator('div').boundingBox();
      if (!trilha || !preenchido) throw new Error('barra não renderizada');
      expect(preenchido.width / trilha.width).toBeCloseTo(0.712, 2);
    });
  });
}

test('empresa baixa o PDF do próprio projeto', async ({ page }) => {
  const chamadas = await simularApi(page, RELATORIO_LIBERADO);
  await entrarComo(page, 'empresa', EMPRESA);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();

  expect((await download).suggestedFilename()).toBe('relatorio-copsoq-clima.pdf');
  expect(chamadas.map((c) => c.url)).toEqual([
    '/api/empresa/projetos/proj-a/relatorio',
    '/api/empresa/projetos/proj-a/relatorio/pdf',
  ]);
});

test('empresa abaixo do limiar vê o relatório bloqueado, sem PDF', async ({ page }) => {
  await simularApi(page, RELATORIO_BLOQUEADO);
  await entrarComo(page, 'empresa', EMPRESA);

  await expect(page.getByRole('heading', { name: 'Relatório ainda não disponível' })).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');
  await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(0);
});

test('empresa com a coleta em andamento vê só a contagem, sem resultados nem PDF (decidido pelo Vinicius)', async ({
  page,
}) => {
  await simularApi(page, RELATORIO_EM_COLETA);
  await entrarComo(page, 'empresa', EMPRESA);

  await expect(page.getByRole('heading', { name: 'Relatório ainda não disponível' })).toBeVisible();
  await expect(page.getByText('12 respostas recebidas até agora')).toBeVisible();
  await expect(page.getByText('Coleta em andamento')).toBeVisible();
  await expect(page.locator('[data-dimensao]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(0);
});

test('empresa não entra na rota do admin', async ({ page }) => {
  const chamadas = await simularApi(page, RELATORIO_LIBERADO);
  await entrarComo(page, 'empresa', EMPRESA);
  chamadas.length = 0;

  await page.goto(ADMIN);

  await expect(page).toHaveURL(/\/sistema\/acesso-negado$/);
  expect(chamadas.filter((c) => c.url.includes('/admin/'))).toEqual([]);
});
