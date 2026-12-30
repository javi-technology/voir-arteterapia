import { expect, test } from '@playwright/test';

/** Issue #3: telas de empresas e projetos exigem sessão (sem emulador: só a proteção). */
test.describe('empresas e projetos sem sessão', () => {
  test('a lista de empresas leva ao login guardando o retorno', async ({ page }) => {
    await page.goto('/sistema/admin/empresas');

    await expect(page).toHaveURL(/\/sistema\/entrar\?retorno=%2Fsistema%2Fadmin%2Fempresas$/);
  });

  test('o projeto na área da empresa leva ao login', async ({ page }) => {
    await page.goto('/sistema/empresa/projetos/p-1');

    await expect(page).toHaveURL(
      /\/sistema\/entrar\?retorno=%2Fsistema%2Fempresa%2Fprojetos%2Fp-1$/,
    );
  });
});
