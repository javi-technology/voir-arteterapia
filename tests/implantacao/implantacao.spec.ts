import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';

/**
 * Issue #7: configuração de implantação versionada. Nada aqui acessa o projeto real; os testes
 * só leem os arquivos do repositório.
 */
const RAIZ = resolve(import.meta.dirname, '../..');
const ler = (caminho: string) => readFileSync(resolve(RAIZ, caminho), 'utf8');
const lerJson = (caminho: string) => JSON.parse(ler(caminho)) as Record<string, unknown>;
const lerYaml = (caminho: string) => parse(ler(caminho)) as Record<string, unknown>;

const PROJETO = 'voirarteterapia';
const SITE = 'voir-arteterapia';
const DOMINIO = `https://${SITE}.web.app`;

interface Passo {
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
}
interface Job {
  if?: string;
  needs?: string | string[];
  environment?: string | { name: string };
  permissions?: Record<string, string>;
  steps: Passo[];
}

describe('projeto Firebase (firebase.json e .firebaserc)', () => {
  const config = lerJson('firebase.json') as {
    hosting: { site?: string; rewrites: unknown[]; headers?: { headers: { key: string }[] }[] };
    firestore: { rules: string; indexes: string };
    storage: { rules: string };
    functions: { source: string }[];
  };

  it('o projeto padrão é o real (voirarteterapia)', () => {
    expect(lerJson('.firebaserc')).toEqual({ projects: { default: PROJETO } });
  });

  it('publica no site voir-arteterapia (domínio voir-arteterapia.web.app)', () => {
    expect(config.hosting.site).toBe(SITE);
  });

  it('todas as rotas HTTP vão para a função única api, antes do fallback da SPA', () => {
    expect(config.hosting.rewrites).toEqual([
      { source: '/api/**', function: { functionId: 'api', region: 'us-central1' } },
      { source: '**', destination: '/index.html' },
    ]);
  });

  it('versiona regras e índices do Firestore e regras do Storage', () => {
    expect(config.firestore).toEqual({
      rules: 'firestore.rules',
      indexes: 'firestore.indexes.json',
    });
    expect(config.storage).toEqual({ rules: 'storage.rules' });
  });

  it('envia cabeçalhos de segurança em todas as respostas do Hosting', () => {
    const chaves = (config.hosting.headers ?? []).flatMap((h) => h.headers.map((c) => c.key));
    expect(chaves).toEqual(
      expect.arrayContaining([
        'X-Content-Type-Options',
        'X-Frame-Options',
        'Referrer-Policy',
        'Permissions-Policy',
      ]),
    );
  });

  it('as consultas existentes não exigem índice composto', () => {
    // Único filtro: respostas por versaoQuestionario (igualdade em um campo, índice automático).
    expect(lerJson('firestore.indexes.json')).toEqual({ indexes: [], fieldOverrides: [] });
  });

  it('todo comando de emulador nos scripts usa o projeto demo, nunca o real', () => {
    const pacote = lerJson('package.json') as { scripts: Record<string, string> };
    const comEmulador = Object.values(pacote.scripts).filter((s) => s.includes('emulators:'));
    expect(comEmulador.length).toBeGreaterThan(0);
    for (const script of comEmulador) {
      expect(script).toMatch(/--project demo-voirarteterapia\b/);
    }
  });
});

describe('ambiente da função api em produção', () => {
  let variaveis: Record<string, string>;

  beforeAll(() => {
    variaveis = Object.fromEntries(
      ler(`functions/.env.${PROJETO}`)
        .split('\n')
        .filter((l) => l.trim() && !l.trim().startsWith('#'))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
  });

  it('só tem configuração pública (nenhum segredo vai no arquivo versionado)', () => {
    expect(Object.keys(variaveis)).toEqual(['URL_DEFINICAO_SENHA']);
  });

  it('volta para o login no domínio final depois de definir a senha', () => {
    expect(variaveis['URL_DEFINICAO_SENHA']).toBe(`${DOMINIO}/sistema/entrar`);
  });
});

describe('workflow de deploy (.github/workflows/deploy.yml)', () => {
  interface Workflow {
    on: Record<string, unknown>;
    permissions: Record<string, string>;
    concurrency: { group: string; 'cancel-in-progress': boolean };
    jobs: Record<string, Job>;
  }
  let workflow: Workflow;
  let jobs: [string, Job][];
  let texto: string;

  beforeAll(() => {
    texto = ler('.github/workflows/deploy.yml');
    workflow = parse(texto) as Workflow;
    jobs = Object.entries(workflow.jobs);
  });

  it('só dispara depois do CI concluído na main (nunca em PR, push direto ou manual)', () => {
    expect(workflow.on).toEqual({
      workflow_run: { workflows: ['CI'], types: ['completed'], branches: ['main'] },
    });
  });

  it('cada job exige CI verde de push na main deste repositório e o deploy habilitado', () => {
    for (const [, job] of jobs) {
      const condicao = job.if ?? '';
      expect(condicao).toContain("github.event.workflow_run.conclusion == 'success'");
      expect(condicao).toContain("github.event.workflow_run.event == 'push'");
      expect(condicao).toContain("github.event.workflow_run.head_branch == 'main'");
      expect(condicao).toContain(
        "github.event.workflow_run.head_repository.full_name == 'javi-technology/voir-arteterapia'",
      );
      expect(condicao).toContain("vars.DEPLOY_HABILITADO == 'true'");
    }
  });

  it('cada job roda no ambiente protegido producao', () => {
    for (const [, job] of jobs) {
      expect(job.environment).toBe('producao');
    }
  });

  it('não acumula deploys concorrentes nem cancela um deploy em andamento', () => {
    expect(workflow.concurrency).toEqual({ group: 'deploy-producao', 'cancel-in-progress': false });
  });

  it('permissões mínimas: leitura do código e token OIDC só nos jobs', () => {
    expect(workflow.permissions).toEqual({});
    for (const [, job] of jobs) {
      expect(job.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
    }
  });

  it('publica na ordem regras e índices, functions e hosting', () => {
    expect(Object.keys(workflow.jobs)).toEqual(['regras', 'functions', 'hosting']);
    expect(workflow.jobs['functions']?.needs).toBe('regras');
    expect(workflow.jobs['hosting']?.needs).toBe('functions');
  });

  it('faz checkout exatamente do commit que passou no CI, sem guardar credenciais', () => {
    for (const [, job] of jobs) {
      const checkout = job.steps.find((p) => p.uses?.startsWith('actions/checkout@'));
      expect(checkout?.with).toEqual({
        ref: '${{ github.event.workflow_run.head_sha }}',
        'persist-credentials': false,
      });
    }
  });

  it('autentica por Workload Identity Federation com valores só referenciados', () => {
    for (const [, job] of jobs) {
      const auth = job.steps.find((p) => p.uses?.startsWith('google-github-actions/auth@'));
      expect(auth?.with).toEqual({
        workload_identity_provider: '${{ vars.GCP_WORKLOAD_IDENTITY_PROVIDER }}',
        service_account: '${{ vars.GCP_SERVICE_ACCOUNT }}',
      });
    }
    expect(texto).not.toMatch(
      /credentials_json|GOOGLE_APPLICATION_CREDENTIALS_JSON|FIREBASE_TOKEN/,
    );
  });

  it('cada job publica só a própria parte, sempre no projeto real explícito', () => {
    const deploys = jobs.map(([nome, job]) => [
      nome,
      job.steps.map((p) => p.run ?? '').filter((r) => r.includes('firebase deploy')),
    ]);
    const base = `npx firebase deploy --project ${PROJETO} --non-interactive --only`;
    expect(deploys).toEqual([
      ['regras', [`${base} firestore:rules,firestore:indexes,storage`]],
      ['functions', [`${base} functions`]],
      ['hosting', [`${base} hosting`]],
    ]);
    expect(texto).not.toMatch(/--force/);
  });
});

describe('workflow de CI continua só verificando', () => {
  const ci = lerYaml('.github/workflows/ci.yml') as {
    name: string;
    on: Record<string, unknown>;
    permissions: Record<string, string>;
  };

  it('mantém o nome usado pelo deploy e não pede token OIDC nem publica', () => {
    expect(ci.name).toBe('CI');
    expect(ci.permissions).toEqual({ contents: 'read' });
    expect(ler('.github/workflows/ci.yml')).not.toMatch(/firebase deploy|id-token/);
  });
});

describe('nenhuma chave versionada', () => {
  it('nenhum arquivo rastreado traz chave privada ou credencial de service account', () => {
    const busca = spawnSync(
      'git',
      [
        'grep',
        '-l',
        '-I',
        '-E',
        'BEGIN [A-Z ]*PRIVATE KEY|"private_key"|"type": *"service_account"',
        '--',
        '.',
        ':(exclude)tests/implantacao/**',
      ],
      { cwd: RAIZ, encoding: 'utf8' },
    );
    // git grep sai com 1 quando não encontra nada (e com 2 em erro).
    expect({ status: busca.status, arquivos: busca.stdout }).toEqual({ status: 1, arquivos: '' });
  });
});
