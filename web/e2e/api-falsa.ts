import type { Page, Route } from '@playwright/test';

/**
 * `api` falsa em memória para os e2e do sistema (issue #3): responde às rotas de empresas e
 * projetos como a função `api`, isolando por papel a partir do cabeçalho Authorization.
 * O backend real tem os próprios testes (supertest); aqui o foco é a tela no navegador.
 */
interface Empresa {
  id: string;
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string | null;
  contatoNome: string;
  contatoEmail: string;
  ativa: boolean;
  criadaEm: string;
}
interface Projeto {
  id: string;
  empresaId: string;
  nome: string;
  inicioColeta: string;
  fimColeta: string;
  status: 'ativo' | 'encerrado';
  criadoEm: string;
}

/** Dia em America/Sao_Paulo deslocado em `dias` a partir de hoje (YYYY-MM-DD). */
export function diaSP(dias = 0): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
}

/** Mesma regra de functions/src/dominio/situacao-projeto.ts. */
function situacaoCom(empresas: Empresa[]) {
  return (p: Projeto) => comSituacao(p, empresas.find((e) => e.id === p.empresaId)?.ativa ?? true);
}

function comSituacao(p: Projeto, empresaAtiva: boolean) {
  return { ...p, ...situacao(p, empresaAtiva), empresaAtiva };
}

function situacao(p: Projeto, empresaAtiva: boolean) {
  const hoje = diaSP();
  if (p.status === 'encerrado') return { situacao: 'encerrado', motivoEncerramento: 'equipe' };
  if (hoje > p.fimColeta) return { situacao: 'encerrado', motivoEncerramento: 'prazo' };
  if (!empresaAtiva) return { situacao: 'pausado', motivoEncerramento: null };
  if (hoje < p.inicioColeta) return { situacao: 'agendado', motivoEncerramento: null };
  return { situacao: 'em-coleta', motivoEncerramento: null };
}

export interface EstadoApiFalsa {
  empresas: Empresa[];
  projetos: Projeto[];
  /** Issue #4: link de coleta por projeto (id do projeto → estado). */
  coletas?: Record<string, { token: string; aberta: boolean; situacao?: string }>;
}

export function estadoInicial(): EstadoApiFalsa {
  const base = { cnpj: null, ativa: true, criadaEm: '2027-01-10T12:00:00.000Z' };
  return {
    empresas: [
      {
        ...base,
        id: 'emp-a',
        nomeFantasia: 'Ateliê Horizonte',
        razaoSocial: 'Horizonte Serviços Ltda',
        cnpj: '11222333000181',
        contatoNome: 'Ana Lima',
        contatoEmail: 'ana@horizonte.test',
      },
      {
        ...base,
        id: 'emp-b',
        nomeFantasia: 'Clínica Bem Viver',
        razaoSocial: 'Bem Viver Saúde S.A.',
        contatoNome: 'Bruno Reis',
        contatoEmail: 'bruno@bemviver.test',
      },
      {
        ...base,
        id: 'emp-c',
        nomeFantasia: 'Cooperativa Raiz',
        razaoSocial: 'Cooperativa Raiz de Trabalho',
        contatoNome: 'Carla Dias',
        contatoEmail: 'carla@raiz.test',
        ativa: false,
      },
    ],
    projetos: [
      {
        id: 'p-1',
        empresaId: 'emp-a',
        nome: 'Clima e bem-estar 2027',
        inicioColeta: diaSP(-5),
        fimColeta: diaSP(25),
        status: 'ativo',
        criadoEm: '2027-01-12T12:00:00.000Z',
      },
      {
        id: 'p-2',
        empresaId: 'emp-a',
        nome: 'Diagnóstico inicial 2026',
        inicioColeta: diaSP(-120),
        fimColeta: diaSP(-100),
        status: 'ativo',
        criadoEm: '2026-08-20T12:00:00.000Z',
      },
      {
        id: 'p-3',
        empresaId: 'emp-b',
        nome: 'Projeto da Bem Viver',
        inicioColeta: diaSP(30),
        fimColeta: diaSP(60),
        status: 'ativo',
        criadoEm: '2027-01-15T12:00:00.000Z',
      },
    ],
  };
}

/** Lê papel e empresa do ID token (JWT do emulador, sem verificar assinatura: só teste). */
function claims(route: Route): { papel?: string; empresaId?: string } {
  const token = /^Bearer (.+)$/.exec(route.request().headers()['authorization'] ?? '')?.[1];
  const meio = token?.split('.')[1];
  if (!meio) return {};
  return JSON.parse(Buffer.from(meio, 'base64url').toString('utf8')) as {
    papel?: string;
    empresaId?: string;
  };
}

export async function instalarApiFalsa(
  page: Page,
  estado = estadoInicial(),
): Promise<EstadoApiFalsa> {
  let seq = 100;
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const caminho = new URL(req.url()).pathname;
    const metodo = req.method();
    const corpo = (req.postDataJSON() ?? {}) as Record<string, unknown>;
    const { papel, empresaId } = claims(route);
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (!papel) return json(401, { erro: 'nao_autenticado' });

    // Issue #4: link de coleta (admin gera, encerra e reabre; empresa só vê).
    const coletaAdm =
      /^\/api\/admin\/empresas\/([^/]+)\/projetos\/([^/]+)\/coleta(?:\/(abrir|encerrar))?$/.exec(
        caminho,
      );
    const coletaEmp = /^\/api\/empresa\/projetos\/([^/]+)\/coleta$/.exec(caminho);
    if (coletaAdm || coletaEmp) {
      if (coletaAdm && papel !== 'admin') return json(403, { erro: 'sem_permissao' });
      if (coletaEmp && papel !== 'empresa') return json(403, { erro: 'sem_permissao' });
      const eId = coletaAdm ? coletaAdm[1] : empresaId;
      const pId = coletaAdm ? coletaAdm[2] : coletaEmp?.[1];
      const projeto = estado.projetos.find((p) => p.id === pId && p.empresaId === eId);
      if (!projeto) return json(404, { erro: 'projeto_nao_encontrado' });
      const coletas = (estado.coletas ??= {});
      const acao = coletaAdm?.[3];
      // Mesma regra de functions/src/coleta/situacao.ts: encerrado vence o pausado (empresa
      // inativa, só leitura), e nenhum dos dois deixa gerar ou reabrir o link.
      const empresaAtiva = estado.empresas.find((e) => e.id === projeto.empresaId)?.ativa ?? true;
      const doProjeto = situacao(projeto, empresaAtiva).situacao;
      if (acao === 'abrir' && doProjeto === 'encerrado') {
        return json(409, { erro: 'projeto_encerrado' });
      }
      if (acao === 'abrir' && doProjeto === 'pausado')
        return json(409, { erro: 'empresa_inativa' });
      if (acao === 'abrir') {
        coletas[projeto.id] = { token: coletas[projeto.id]?.token ?? 'T'.repeat(43), aberta: true };
      } else if (acao === 'encerrar') {
        const atual = coletas[projeto.id];
        if (!atual) return json(409, { erro: 'sem_link' });
        atual.aberta = false;
      }
      const c = coletas[projeto.id];
      const situacaoColeta =
        c?.situacao ??
        (!c
          ? 'sem_link'
          : doProjeto === 'encerrado'
            ? 'encerrada'
            : doProjeto === 'pausado'
              ? 'empresa_inativa'
              : !c.aberta
                ? 'fechada'
                : doProjeto === 'agendado'
                  ? 'nao_iniciada'
                  : 'aberta');
      return json(200, {
        token: c?.token ?? null,
        aberta: c?.aberta ?? false,
        situacao: situacaoColeta,
        caminho: c ? `/responder/${c.token}` : null,
      });
    }

    const adm = /^\/api\/admin\/empresas(?:\/([^/]+))?(?:\/projetos(?:\/([^/]+))?)?$/.exec(caminho);
    if (adm) {
      if (papel !== 'admin') return json(403, { erro: 'sem_permissao' });
      const [, eId, pId] = adm;
      const temProjetos = caminho.includes('/projetos');
      if (!eId) {
        if (metodo === 'GET') return json(200, { empresas: estado.empresas });
        const nova = {
          ...(corpo as unknown as Empresa),
          id: `emp-${String(seq++)}`,
          cnpj:
            typeof corpo['cnpj'] === 'string' && corpo['cnpj']
              ? corpo['cnpj'].replace(/\D/g, '')
              : null,
          ativa: true,
          criadaEm: new Date().toISOString(),
        };
        estado.empresas.push(nova);
        return json(201, { empresa: nova });
      }
      const empresa = estado.empresas.find((e) => e.id === eId);
      if (!empresa) return json(404, { erro: 'nao_encontrado' });
      if (!temProjetos) {
        if (metodo === 'PATCH') {
          // Mesma regra da api: empresa inativa só aceita reativar.
          if (!empresa.ativa && corpo['ativa'] !== true)
            return json(409, { erro: 'empresa_inativa' });
          Object.assign(empresa, corpo);
        }
        return json(200, { empresa });
      }
      if (!pId) {
        if (metodo === 'GET') {
          return json(200, {
            projetos: estado.projetos
              .filter((p) => p.empresaId === eId)
              .map(situacaoCom(estado.empresas)),
          });
        }
        if (!empresa.ativa) return json(409, { erro: 'empresa_inativa' });
        const novo: Projeto = {
          ...(corpo as unknown as Projeto),
          id: `p-${String(seq++)}`,
          empresaId: eId,
          status: 'ativo',
          criadoEm: new Date().toISOString(),
        };
        estado.projetos.push(novo);
        return json(201, { projeto: situacaoCom(estado.empresas)(novo) });
      }
      const projeto = estado.projetos.find((p) => p.id === pId && p.empresaId === eId);
      if (!projeto) return json(404, { erro: 'nao_encontrado' });
      if (metodo === 'PATCH') {
        // Mesma regra da api: projeto de empresa inativa só pode ser encerrado.
        const soEncerra = Object.keys(corpo).length === 1 && corpo['status'] === 'encerrado';
        if (!empresa.ativa && !soEncerra) return json(409, { erro: 'empresa_inativa' });
        Object.assign(projeto, corpo);
      }
      return json(200, { projeto: situacaoCom(estado.empresas)(projeto) });
    }

    const emp = /^\/api\/empresa(?:\/projetos(?:\/([^/]+))?)?$/.exec(caminho);
    if (emp) {
      if (papel !== 'empresa' || !empresaId) return json(403, { erro: 'sem_permissao' });
      if (caminho === '/api/empresa') {
        return json(200, { empresa: estado.empresas.find((e) => e.id === empresaId) });
      }
      const [, pId] = emp;
      const meus = estado.projetos.filter((p) => p.empresaId === empresaId);
      if (!pId) return json(200, { projetos: meus.map(situacaoCom(estado.empresas)) });
      const projeto = meus.find((p) => p.id === pId);
      return projeto
        ? json(200, { projeto: situacaoCom(estado.empresas)(projeto) })
        : json(404, { erro: 'nao_encontrado' });
    }

    if (caminho === '/api/admin/contas') return json(200, { contas: [] });
    return json(404, { ok: false, error: 'not_found' });
  });
  return estado;
}
