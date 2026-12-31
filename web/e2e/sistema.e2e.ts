import { expect, test } from '@playwright/test';

/**
 * Issue 2: proteção das rotas do sistema e tela de login no navegador real, sem sessão
 * (o Firebase Auth aponta para o emulador, que não precisa estar no ar para "sem sessão").
 */
test.describe('sistema sem sessão', () => {
  test('a área do admin leva ao login guardando o retorno', async ({ page }) => {
    await page.goto('/sistema/admin/contas');

    await expect(page).toHaveURL(/\/sistema\/entrar\?retorno=%2Fsistema%2Fadmin%2Fcontas$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar no sistema');
    await expect(page).toHaveTitle('Entrar | Voir arteterapia');
  });

  test('a área da empresa leva ao login', async ({ page }) => {
    await page.goto('/sistema/empresa');

    await expect(page).toHaveURL(/\/sistema\/entrar\?retorno=%2Fsistema%2Fempresa$/);
  });

  test('o login tem campos rotulados e avisa a sessão expirada', async ({ page }) => {
    await page.goto('/sistema/entrar?motivo=sessao-expirada');

    await expect(page.getByLabel('E-mail')).toBeVisible();
    await expect(page.getByLabel('Senha')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(
      'Sua sessão expirou. Entre de novo para continuar.',
    );
  });

  test('o site institucional continua na raiz', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Arte para ver o que importa');
  });

  for (const largura of [360, 1440]) {
    test(`login sem rolagem horizontal em ${String(largura)} px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('/sistema/entrar');
      await expect(page.getByLabel('E-mail')).toBeVisible();

      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBeLessThanOrEqual(0);
    });
  }
});

/** Issue #24: o acesso ao sistema do site abre o login no mesmo domínio, sem host placeholder. */
test.describe('acesso ao sistema pelo site institucional', () => {
  for (const [onde, seletor] of [
    ['cabeçalho', 'header nav'],
    ['rodapé', 'footer'],
  ] as const) {
    test(`o "Acessar o sistema" do ${onde} abre /sistema/entrar`, async ({ page, baseURL }) => {
      await page.goto('/');

      await page.locator(seletor).getByRole('link', { name: 'Acessar o sistema' }).click();

      await expect(page).toHaveURL(`${String(baseURL)}/sistema/entrar`);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar no sistema');
    });
  }
});
