import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { instalarApiFalsa } from './api-falsa';

/**
 * Issue #3 com sessão real no emulador do Auth (projeto demo). Roda dentro de
 * `npm run test:integracao` na raiz, que sobe o emulador e define FIREBASE_AUTH_EMULATOR_HOST.
 * A `api` é simulada no navegador (ver api-falsa.ts). Com PRINTS_DIR, salva os prints.
 */
const HOST = process.env['FIREBASE_AUTH_EMULATOR_HOST'];
const PRINTS = process.env['PRINTS_DIR'];
const PROJETO = 'demo-voirarteterapia';
const SENHA = 'senha-de-teste-123';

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
  await instalarApiFalsa(page);
  await page.goto(`/sistema/entrar?retorno=${encodeURIComponent(destino)}`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(new RegExp(`${destino.replace(/\//g, '\\/')}$`));
}

async function print(page: Page, nome: string): Promise<void> {
  if (!PRINTS) return;
  mkdirSync(PRINTS, { recursive: true });
  const largura = page.viewportSize()?.width ?? 0;
  await page.screenshot({ path: join(PRINTS, `${nome}-${String(largura)}.png`), fullPage: true });
}

async function semRolagemHorizontal(page: Page): Promise<void> {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
}

const sufixo = Date.now().toString(36);
const ADMIN = `admin-${sufixo}@voir.test`;
const EMPRESA_A = `rh-${sufixo}@horizonte.test`;

test.beforeAll(async () => {
  await criarUsuario(ADMIN, { papel: 'admin' });
  await criarUsuario(EMPRESA_A, { papel: 'empresa', empresaId: 'emp-a' });
});

for (const largura of [1440, 360]) {
  test.describe(`em ${String(largura)} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('admin cadastra empresa, cria e encerra projeto', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Empresas clientes');
      await expect(page.getByRole('status').filter({ hasText: 'empresas' })).toHaveText(
        '3 empresas, 2 ativas',
      );
      await semRolagemHorizontal(page);
      await print(page, '01-admin-empresas');

      await page.getByRole('link', { name: 'Cadastrar empresa' }).click();
      await page.getByRole('button', { name: 'Cadastrar empresa' }).click();
      await expect(page.getByLabel('Nome fantasia')).toBeFocused();
      await print(page, '02-admin-empresa-erros');

      await page.getByLabel('Nome fantasia').fill('Escola Aquarela');
      await page.getByLabel('Razão social').fill('Aquarela Educação Ltda');
      await page.getByLabel('CNPJ').fill('11.222.333/0001-81');
      await page.getByLabel('Nome do contato').fill('Davi Rocha');
      await page.getByLabel('E-mail do contato').fill('davi@aquarela.test');
      await page.getByRole('button', { name: 'Cadastrar empresa' }).click();

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escola Aquarela');
      await expect(page.getByText('Nenhum projeto ainda')).toBeVisible();

      await page.getByRole('link', { name: 'Novo projeto' }).click();
      await page.getByLabel('Nome do projeto').fill('Escuta 2027');
      await page.getByLabel('Início da coleta').fill('2027-05-01');
      await page.getByLabel('Fim da coleta').fill('2027-04-01');
      await page.getByRole('button', { name: 'Criar projeto' }).click();
      await expect(page.getByText('O fim da coleta não pode ser antes do início.')).toBeVisible();
      await print(page, '03-admin-projeto-form');
      await page.getByLabel('Fim da coleta').fill('2027-05-31');
      await page.getByRole('button', { name: 'Criar projeto' }).click();

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escuta 2027');
      await page.getByRole('button', { name: 'Encerrar projeto' }).click();
      await expect(page.getByText(/continua visível para a empresa/)).toBeFocused();
      await page.getByRole('button', { name: 'Confirmar encerramento' }).click();
      await expect(page.getByRole('button', { name: 'Reabrir projeto' })).toBeVisible();
      await print(page, '04-admin-projeto-detalhe');
      await semRolagemHorizontal(page);
    });

    test('admin vê empresa com projetos e encerra a empresa', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ateliê Horizonte');
      await expect(page.getByRole('link', { name: 'Clima e bem-estar 2027' })).toBeVisible();
      await semRolagemHorizontal(page);
      await print(page, '05-admin-empresa-detalhe');

      await page.getByRole('button', { name: 'Encerrar empresa' }).click();
      await print(page, '06-admin-empresa-confirmar');
      await page.getByRole('button', { name: 'Confirmar encerramento' }).click();
      await expect(
        page.getByText('Reative a empresa para criar ou reabrir projetos.'),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'Novo projeto' })).toHaveCount(0);
    });

    test('contas de acesso: empresa escolhida entre as ativas', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/contas');
      const opcoes = page.getByLabel('Empresa').locator('option');
      await expect(opcoes).toHaveText([
        'Selecione a empresa',
        'Ateliê Horizonte',
        'Clínica Bem Viver',
      ]);
      await print(page, '07-admin-contas');
    });

    test('empresa vê só os próprios projetos, só leitura', async ({ page }) => {
      await entrar(page, EMPRESA_A, '/sistema/empresa');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ateliê Horizonte');
      await expect(page.getByRole('link', { name: 'Clima e bem-estar 2027' })).toBeVisible();
      await expect(page.getByText('Projeto da Bem Viver')).toHaveCount(0);
      await semRolagemHorizontal(page);
      await print(page, '08-empresa-painel');

      await page.getByRole('link', { name: 'Clima e bem-estar 2027' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clima e bem-estar 2027');
      await expect(page.getByRole('button')).toHaveText(['Sair']);
      await print(page, '09-empresa-projeto');

      await page.goto('/sistema/empresa/projetos/p-3');
      await expect(page.getByRole('alert')).toContainText('Não encontrado');

      await page.goto('/sistema/admin/empresas');
      await expect(page).toHaveURL(/\/sistema\/acesso-negado$/);
    });
  });
}
