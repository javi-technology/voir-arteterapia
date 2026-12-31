import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { instalarApiFalsa } from './api-falsa';

/**
 * Issue #4: painel do link de coleta no detalhe do projeto, com sessão real no emulador do
 * Auth (projeto demo) e a `api` simulada no navegador. Roda em `npm run test:integracao`.
 * Com PRINTS_DIR, salva os prints.
 */
const HOST = process.env['FIREBASE_AUTH_EMULATOR_HOST'];
const PRINTS = process.env['PRINTS_DIR'];
const PROJETO = 'demo-voirarteterapia';
const SENHA = 'senha-de-teste-123';
const TOKEN = 'T'.repeat(43);

test.skip(!HOST, 'precisa do emulador do Auth (npm run test:integracao na raiz)');

async function criarUsuario(email: string, claims: Record<string, string>): Promise<void> {
  const base = `http://${String(HOST)}/identitytoolkit.googleapis.com/v1`;
  const criado = await fetch(`${base}/accounts:signUp?key=demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: SENHA }),
  });
  const { localId } = (await criado.json()) as { localId: string };
  await fetch(`${base}/projects/${PROJETO}/accounts:update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, customAttributes: JSON.stringify(claims) }),
  });
}

async function entrar(page: Page, email: string, destino: string): Promise<void> {
  await page.addInitScript(
    (url) => {
      localStorage.setItem('voir:emuladorAuth', url);
    },
    `http://${String(HOST)}`,
  );
  await page.goto(`/sistema/entrar?retorno=${encodeURIComponent(destino)}`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`${destino.replace(/\//g, '\\/')}$`));
}

async function print(page: Page, nome: string): Promise<void> {
  if (!PRINTS) return;
  const largura = page.viewportSize()?.width ?? 0;
  await page.screenshot({ path: join(PRINTS, `${nome}-${String(largura)}.png`), fullPage: true });
}

const sufixo = Date.now().toString(36);
const ADMIN = `admin-coleta-${sufixo}@voir.test`;
const EMPRESA_A = `rh-coleta-${sufixo}@horizonte.test`;

test.beforeAll(async () => {
  await criarUsuario(ADMIN, { papel: 'admin' });
  await criarUsuario(EMPRESA_A, { papel: 'empresa', empresaId: 'emp-a' });
});

for (const largura of [1440, 360]) {
  test.describe(`link de coleta em ${String(largura)} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('admin gera, encerra com confirmação e reabre o link', async ({ page }) => {
      await instalarApiFalsa(page);
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a/projetos/p-1');
      const painel = page.getByRole('region', { name: 'Link de coleta' });
      await expect(painel).toContainText('Link ainda não gerado');
      await print(page, 'coleta-admin-sem-link');

      await painel.getByRole('button', { name: 'Gerar link de coleta' }).click();
      await expect(painel.getByLabel('Link para os participantes')).toHaveValue(
        new RegExp(`/responder/${TOKEN}$`),
      );
      await expect(painel).toContainText('Recebendo respostas');
      await print(page, 'coleta-admin-aberta');

      // Item 3: o efeito de cada ação fica escrito na própria tela.
      await expect(
        page.getByText('Encerrar projeto: encerra o projeto e a coleta; ninguém mais responde.'),
      ).toBeVisible();
      await expect(
        painel.getByText(
          'Encerrar coleta: fecha só o link; o projeto continua e você pode reabrir.',
        ),
      ).toBeVisible();
      await print(page, 'coleta-admin-acoes');

      await painel.getByRole('button', { name: 'Encerrar coleta' }).click();
      await expect(
        painel.getByRole('button', { name: 'Confirmar: encerrar coleta' }),
      ).toBeFocused();
      await print(page, 'coleta-admin-confirmar');
      await painel.getByRole('button', { name: 'Confirmar: encerrar coleta' }).click();
      await expect(painel).toContainText('Coleta fechada');

      await painel.getByRole('button', { name: 'Reabrir coleta' }).click();
      await expect(painel).toContainText('Recebendo respostas');
      const sobra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra).toBeLessThanOrEqual(0);
    });

    test('admin: empresa inativa não oferece Gerar link e explica o motivo', async ({ page }) => {
      const estado = await instalarApiFalsa(page);
      estado.empresas = estado.empresas.map((e) => (e.id === 'emp-a' ? { ...e, ativa: false } : e));
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a/projetos/p-1');
      const painel = page.getByRole('region', { name: 'Link de coleta' });

      await expect(painel).toContainText(
        'Reative a empresa para gerar ou reabrir o link de coleta.',
      );
      await expect(painel.getByRole('link', { name: 'Reative a empresa' })).toHaveAttribute(
        'href',
        '/sistema/admin/empresas/emp-a',
      );
      await expect(painel.getByRole('button', { name: /Gerar|Reabrir/ })).toHaveCount(0);
      await print(page, 'coleta-admin-empresa-inativa-sem-link');

      // Com o link já gerado, Copiar fica desativado com o motivo, como na visão da empresa.
      estado.coletas = { 'p-1': { token: TOKEN, aberta: true } };
      await page.goto('/sistema/admin/empresas/emp-a/projetos/p-1');
      const copiar = painel.getByRole('button', { name: 'Copiar link' });
      await expect(copiar).toBeDisabled();
      await expect(copiar).toHaveAccessibleDescription(
        'A empresa está inativa; o link não recebe respostas.',
      );
      // Ateliê: o aviso de quem tiver o link pode responder sumiria contra o motivo.
      await expect(
        painel.getByText('Quem tiver o link pode responder; envie só aos participantes.'),
      ).toHaveCount(0);
      await print(page, 'coleta-admin-empresa-inativa');
    });

    test('admin: projeto encerrado à mão pede para reabrir o projeto, sem Reabrir coleta', async ({
      page,
    }) => {
      const estado = await instalarApiFalsa(page);
      estado.projetos = estado.projetos.map((p) =>
        p.id === 'p-1' ? { ...p, status: 'encerrado' as const } : p,
      );
      estado.coletas = { 'p-1': { token: TOKEN, aberta: false } };
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a/projetos/p-1');
      const painel = page.getByRole('region', { name: 'Link de coleta' });

      await expect(painel).toContainText('Coleta encerrada');
      await expect(painel).toContainText(
        'Projeto encerrado: reabra o projeto para gerar ou reabrir o link.',
      );
      await expect(painel.getByRole('button', { name: /Gerar|Reabrir/ })).toHaveCount(0);
      // Ateliê: o admin não copia um link que não recebe respostas (como a empresa).
      const copiar = painel.getByRole('button', { name: 'Copiar link' });
      await expect(copiar).toBeDisabled();
      await expect(copiar).toHaveAccessibleDescription(
        'A coleta está encerrada; o link não recebe respostas.',
      );
      // Ateliê: o aviso de quem tiver o link pode responder sumiria contra o motivo.
      await expect(
        painel.getByText('Quem tiver o link pode responder; envie só aos participantes.'),
      ).toHaveCount(0);
      await print(page, 'coleta-admin-projeto-encerrado');
    });

    test('empresa vê e copia o link, sem ações de gestão', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const estado = await instalarApiFalsa(page);
      estado.coletas = { 'p-1': { token: TOKEN, aberta: true } };
      await entrar(page, EMPRESA_A, '/sistema/empresa/projetos/p-1');
      const painel = page.getByRole('region', { name: 'Link de coleta' });

      await painel.getByRole('button', { name: 'Copiar link' }).click();
      await expect(painel.getByRole('status')).toContainText('Link copiado');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
        new RegExp(`/responder/${TOKEN}$`),
      );
      await expect(painel.getByRole('button', { name: /Encerrar|Reabrir|Gerar/ })).toHaveCount(0);
      await print(page, 'coleta-empresa');
    });

    for (const [nome, coleta, esperado] of [
      ['sem-link', undefined, 'A equipe Voir vai gerar o link de coleta.'],
      [
        'encerrada',
        { token: TOKEN, aberta: false, situacao: 'fechada' },
        'A coleta está fechada; o link não recebe respostas.',
      ],
      [
        'fora-do-prazo',
        { token: TOKEN, aberta: true, situacao: 'nao_iniciada' },
        'Fora do prazo: as respostas só entram a partir do início do período de coleta.',
      ],
    ] as const) {
      test(`recomendação 8: estado da empresa ${nome}`, async ({ page }) => {
        const estado = await instalarApiFalsa(page);
        if (coleta) estado.coletas = { 'p-1': { ...coleta } };
        await entrar(page, EMPRESA_A, '/sistema/empresa/projetos/p-1');
        const painel = page.getByRole('region', { name: 'Link de coleta' });

        await expect(painel).toContainText(esperado);
        if (nome === 'encerrada') {
          await expect(painel.getByRole('button', { name: 'Copiar link' })).toBeDisabled();
        }
        await print(page, `coleta-empresa-${nome}`);
      });
    }
  });
}
