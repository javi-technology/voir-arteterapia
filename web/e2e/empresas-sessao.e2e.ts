import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { type EstadoApiFalsa, instalarApiFalsa } from './api-falsa';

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

async function entrar(
  page: Page,
  email: string,
  destino: string,
  estado?: EstadoApiFalsa,
): Promise<void> {
  await page.addInitScript(
    (url) => {
      localStorage.setItem('voir:emuladorAuth', url);
    },
    `http://${String(HOST)}`,
  );
  await instalarApiFalsa(page, estado);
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

/** Razão de contraste WCAG entre duas cores `rgb(...)` do getComputedStyle. */
function contraste(a: string, b: string, rotulo = 'Criar conta desativado'): number {
  const lum = (cor: string): number => {
    const canais = (cor.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const pesos = [0.2126, 0.7152, 0.0722];
    return canais.reduce((soma, c, i) => soma + c * (pesos[i] ?? 0), 0);
  };
  const maior = Math.max(lum(a), lum(b));
  const menor = Math.min(lum(a), lum(b));
  const razao = (maior + 0.05) / (menor + 0.05);
  console.log(`contraste ${rotulo}: ${a} sobre ${b} = ${razao.toFixed(2)}:1`);
  return razao;
}

const sufixo = Date.now().toString(36);
const ADMIN = `admin-${sufixo}@voir.test`;
const EMPRESA_A = `rh-${sufixo}@horizonte.test`;
const EMPRESA_C = `rh-${sufixo}@raiz.test`;
const VAZIO = (): EstadoApiFalsa => ({ empresas: [], projetos: [] });

test.beforeAll(async () => {
  await criarUsuario(ADMIN, { papel: 'admin' });
  await criarUsuario(EMPRESA_A, { papel: 'empresa', empresaId: 'emp-a' });
  await criarUsuario(EMPRESA_C, { papel: 'empresa', empresaId: 'emp-c' });
});

for (const largura of [1440, 360]) {
  test.describe(`em ${String(largura)} px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('admin cadastra empresa e cria projeto agendado', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Empresas clientes');
      await expect(page.getByRole('status').filter({ hasText: 'empresas' })).toHaveText(
        '3 empresas, 2 ativas',
      );
      await expect(page.getByRole('link', { name: 'Clínica Bem Viver, ativa' })).toBeVisible();
      await semRolagemHorizontal(page);
      await print(page, '01-admin-empresas');

      await page.getByRole('link', { name: 'Cadastrar empresa' }).click();
      await page.getByRole('button', { name: 'Cadastrar empresa' }).click();
      await expect(page.getByLabel('Nome fantasia')).toBeFocused();
      await expect(page.getByLabel('Nome fantasia')).toHaveAttribute('aria-invalid', 'true');
      await print(page, '02-admin-empresa-erros');

      await page.getByLabel('Nome fantasia').fill('Escola Aquarela');
      await page.getByLabel('Razão social').fill('Aquarela Educação Ltda');
      await page.getByLabel('CNPJ').fill('11.222.333/0001-81');
      await page.getByLabel('Nome do contato').fill('Davi Rocha');
      await page.getByLabel('E-mail do contato').fill('davi@aquarela.test');
      await page.getByRole('button', { name: 'Cadastrar empresa' }).click();

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escola Aquarela');
      await expect(page.getByRole('status')).toHaveText('Empresa criada.');
      await expect(page).toHaveTitle('Escola Aquarela | Voir arteterapia');
      await expect(
        page.getByText('Nenhum projeto ainda. Crie o primeiro para preparar a coleta.'),
      ).toBeVisible();
      await print(page, '12-admin-empresa-sem-projetos');

      await page.getByRole('link', { name: 'Novo projeto' }).click();
      await page.getByRole('button', { name: 'Criar projeto' }).click();
      await expect(page.getByLabel('Nome do projeto')).toBeFocused();
      await page.getByLabel('Nome do projeto').fill('Escuta 2027');
      await page.getByLabel('Início da coleta').fill('2027-05-01');
      await page.getByLabel('Fim da coleta').fill('2027-04-01');
      await page.getByRole('button', { name: 'Criar projeto' }).click();
      await expect(page.getByText('O fim da coleta não pode ser antes do início.')).toBeVisible();
      await print(page, '03-admin-projeto-form');
      await page.getByLabel('Fim da coleta').fill('2027-05-31');
      await page.getByRole('button', { name: 'Criar projeto' }).click();

      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Escuta 2027');
      await expect(page.getByRole('status').first()).toHaveText('Projeto criado.');
      await expect(page.locator('[data-situacao]')).toContainText('Agendado');
      await semRolagemHorizontal(page);
      await print(page, '04c-admin-projeto-agendado');
    });

    test('admin encerra projeto em coleta com confirmação acessível', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a/projetos/p-1');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clima e bem-estar 2027');
      await expect(page.locator('[data-situacao]')).toContainText('Em coleta');
      await print(page, '04d-admin-projeto-em-coleta');

      await page.getByRole('button', { name: 'Encerrar projeto' }).click();
      const grupo = page.getByRole('group', { name: /^Encerrar Clima e bem-estar 2027\?/ });
      await expect(grupo).toContainText('A coleta também é encerrada: ninguém mais responde.');
      await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused();
      await print(page, '04b-admin-projeto-ativo-confirmar-encerrar');

      await page.getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('button', { name: 'Encerrar projeto' })).toBeFocused();

      // I5: Escape também cancela e devolve o foco.
      await page.getByRole('button', { name: 'Encerrar projeto' }).click();
      await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('group')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Encerrar projeto' })).toBeFocused();

      await page.getByRole('button', { name: 'Encerrar projeto' }).click();
      await page.getByRole('button', { name: 'Confirmar encerramento' }).click();
      await expect(page.getByRole('status').first()).toHaveText('Projeto encerrado.');
      await expect(page.getByText('Encerrado pela equipe')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Reabrir projeto' })).toBeFocused();
      await print(page, '04-admin-projeto-detalhe');
      await semRolagemHorizontal(page);
    });

    test('admin vê empresa com projetos e encerra a empresa', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ateliê Horizonte');
      await expect(
        page.getByRole('link', { name: 'Clima e bem-estar 2027, em coleta' }),
      ).toBeVisible();
      await expect(page.getByText(/^Coleta terminou em /)).toBeVisible();
      await semRolagemHorizontal(page);
      await print(page, '05-admin-empresa-detalhe');

      await page.getByRole('button', { name: 'Encerrar empresa' }).click();
      await expect(page.getByRole('group', { name: /^Encerrar Ateliê Horizonte\?/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused();
      await print(page, '06-admin-empresa-confirmar');
      await page.getByRole('button', { name: 'Confirmar encerramento' }).click();
      await expect(page.getByRole('status')).toHaveText('Empresa encerrada.');
      await expect(
        page.getByText(
          'Reative a empresa para editar os dados ou criar, editar e reabrir projetos.',
        ),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'Novo projeto' })).toHaveCount(0);
      // B3: empresa inativa fica só leitura.
      await expect(page.getByRole('link', { name: 'Editar dados' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Reativar empresa' })).toBeFocused();
      // Ateliê: projeto de empresa encerrada mostra a pausa no cartão e no nome do link.
      const pausado = page.getByRole('link', {
        name: 'Clima e bem-estar 2027, coleta pausada: empresa encerrada',
      });
      await expect(pausado).toBeVisible();
      await expect(page.getByText('Coleta pausada: empresa encerrada')).toBeVisible();
      await semRolagemHorizontal(page);
      await print(page, '05b-admin-empresa-encerrada');

      // I1-R3: no detalhe do projeto pausado, sem Editar; orienta reativar; Encerrar continua.
      await pausado.click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clima e bem-estar 2027');
      const selo = page.locator('[data-situacao]');
      await expect(selo).toContainText('Pausado');
      await expect(page.getByText('Coleta pausada: empresa encerrada')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Editar projeto' })).toHaveCount(0);
      await expect(
        page.getByText('Reative a empresa para editar o projeto ou retomar a coleta.'),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Encerrar projeto' })).toBeVisible();
      // Contraste medido no par que está na tela (texto e fundo da própria pílula).
      const corSelo = await selo.evaluate((el) => ({
        texto: getComputedStyle(el).color,
        fundo: getComputedStyle(el).backgroundColor,
      }));
      expect(contraste(corSelo.texto, corSelo.fundo, 'etiqueta Pausado')).toBeGreaterThanOrEqual(
        4.5,
      );
      await semRolagemHorizontal(page);
      await print(page, '05c-admin-projeto-pausado');
      // Ateliê: "Reative a empresa" leva à página da empresa, onde fica o botão de reativar.
      // O painel do link de coleta (#4) também orienta reativar: o primeiro é o do projeto.
      await page.getByRole('link', { name: 'Reative a empresa', exact: true }).first().click();
      await expect(page.getByRole('button', { name: 'Reativar empresa' })).toBeVisible();
    });

    test('projeto encerrado por prazo não oferece Encerrar e orienta editar o período', async ({
      page,
    }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas/emp-a/projetos/p-2');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diagnóstico inicial 2026');
      await expect(page.locator('[data-situacao]')).toContainText('Encerrado');
      await expect(page.getByText(/^Coleta terminou em /)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Encerrar projeto' })).toHaveCount(0);
      await expect(page.getByText('Para retomar a coleta, edite o período.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Editar projeto' })).toBeVisible();
      await semRolagemHorizontal(page);
      await print(page, '04e-admin-projeto-encerrado-prazo');
    });

    test('contas de acesso: empresa escolhida entre as ativas', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/contas');
      const opcoes = page.getByLabel('Empresa', { exact: true }).locator('option');
      await expect(opcoes).toHaveText([
        'Selecione a empresa',
        'Ateliê Horizonte',
        'Clínica Bem Viver',
      ]);
      await expect(page.getByRole('link', { name: 'Empresas', exact: true }).last()).toBeVisible();
      await print(page, '07-admin-contas');
    });

    test('contas: falha ao carregar as empresas desabilita Criar conta e oferece Tentar de novo', async ({
      page,
    }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas');
      // A lista de empresas desta tela já carregou: a falha vale só para a tela de contas.
      await expect(page.getByRole('link', { name: /^Ateliê Horizonte/ })).toBeVisible();
      let falhas = 0;
      await page.route('**/api/admin/empresas', async (route) => {
        if (falhas++ === 0) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
          return;
        }
        await route.fallback();
      });
      await page
        .getByRole('navigation', { name: 'Sistema' })
        .getByRole('link', { name: 'Contas de acesso' })
        .click();

      const criar = page.getByRole('button', { name: 'Criar conta' });
      await expect(page.getByText('Não foi possível carregar as empresas.')).toBeVisible();
      await expect(criar).toBeDisabled();
      await semRolagemHorizontal(page);
      await print(page, '11b-admin-contas-erro-empresas');

      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(criar).toBeEnabled();
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    });

    test('estados vazios do admin: sem empresas e contas sem empresa ativa', async ({ page }) => {
      await entrar(page, ADMIN, '/sistema/admin/empresas', VAZIO());
      await expect(page.getByText('Ainda não há empresas. Cadastre a primeira.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Cadastrar empresa' })).toHaveCount(1);
      await print(page, '10-admin-empresas-vazia');

      await page
        .getByRole('navigation', { name: 'Sistema' })
        .getByRole('link', { name: 'Contas de acesso' })
        .click();
      await expect(
        page.getByText('Ainda não há empresa ativa. Cadastre uma empresa antes de criar a conta.'),
      ).toBeVisible();
      const criar = page.getByRole('button', { name: 'Criar conta' });
      await expect(criar).toBeDisabled();
      // Desativado não usa o vinho cheio do primário e mantém o texto legível (>= 4.5:1).
      const cores = await criar.evaluate((el) => {
        const fundoProprio = getComputedStyle(el).backgroundColor;
        let fundo = fundoProprio;
        for (let n: Element | null = el; n; n = n.parentElement) {
          const bg = getComputedStyle(n).backgroundColor;
          if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
            fundo = bg;
            break;
          }
        }
        return { texto: getComputedStyle(el).color, fundo, fundoProprio };
      });
      expect(cores.fundoProprio).not.toBe('rgb(134, 49, 70)');
      expect(contraste(cores.texto, cores.fundo)).toBeGreaterThanOrEqual(4.5);
      await semRolagemHorizontal(page);
      await print(page, '11-admin-contas-sem-empresa');
    });

    test('empresa vê só os próprios projetos, só leitura', async ({ page }) => {
      await entrar(page, EMPRESA_A, '/sistema/empresa');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ateliê Horizonte');
      await expect(
        page.getByRole('link', { name: 'Clima e bem-estar 2027, em coleta' }),
      ).toBeVisible();
      await expect(page.getByText('Projeto da Bem Viver')).toHaveCount(0);
      await semRolagemHorizontal(page);
      await print(page, '08-empresa-painel');

      await page.getByRole('link', { name: 'Clima e bem-estar 2027, em coleta' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clima e bem-estar 2027');
      await expect(page.getByRole('button')).toHaveText(['Sair']);
      await print(page, '09-empresa-projeto');

      await page.goto('/sistema/empresa/projetos/p-3');
      await expect(page.getByRole('alert')).toContainText('Não encontrado');

      await page.goto('/sistema/admin/empresas');
      await expect(page).toHaveURL(/\/sistema\/acesso-negado$/);
    });

    test('empresa sem projetos (e encerrada) vê o estado vazio', async ({ page }) => {
      await entrar(page, EMPRESA_C, '/sistema/empresa');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cooperativa Raiz');
      await expect(
        page.getByText('Nenhum projeto ainda. A equipe da Voir prepara os projetos com vocês.'),
      ).toBeVisible();
      await print(page, '13-empresa-sem-projetos');
    });
  });
}
