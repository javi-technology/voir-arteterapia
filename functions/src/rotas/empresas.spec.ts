import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app';
import type { UsuarioAutenticado, VerificadorToken } from '../auth/tipos';
import { criarVerificadorFalso, TOKENS_TESTE, USUARIOS_TESTE } from '../auth/verificador-falso';
import type { Empresa } from '../dominio/empresa';
import type { Projeto } from '../dominio/projeto';
import { RepositorioEmpresasEmMemoria } from '../dominio/repositorio-memoria';

interface Corpo {
  erro?: string;
  campos?: Record<string, string>;
  empresa?: Empresa;
  empresas?: Empresa[];
  projeto?: Projeto;
  projetos?: Projeto[];
}
const corpo = (res: { body: unknown }): Corpo => res.body as Corpo;

const AGORA = new Date('2027-01-15T12:00:00.000Z');

const novaEmpresa = (nome: string) => ({
  nomeFantasia: nome,
  razaoSocial: `${nome} Ltda`,
  cnpj: '11.222.333/0001-81',
  contatoNome: 'Contato',
  contatoEmail: 'contato@exemplo.com',
});

const novoProjeto = { nome: 'Clima 2027', inicioColeta: '2027-03-01', fimColeta: '2027-03-31' };

/** Verificador falso: cada token conhecido vira um usuário; o resto é inválido. */
function verificadorFalso(tokens: Record<string, UsuarioAutenticado>): VerificadorToken {
  return {
    verificar: (token) => {
      const u = tokens[token];
      return u ? Promise.resolve(u) : Promise.reject(new Error('token inválido'));
    },
  };
}

describe('rotas de empresas e projetos', () => {
  let app: Express;
  let repo: RepositorioEmpresasEmMemoria;
  let empresaA: string;
  let empresaB: string;
  let projetoA: string;
  let projetoB: string;

  const comoAdmin = { Authorization: `Bearer ${TOKENS_TESTE.admin}` };
  const comoA = { Authorization: `Bearer ${TOKENS_TESTE.empresaA}` };
  const comoB = { Authorization: `Bearer ${TOKENS_TESTE.empresaB}` };

  const criarProjetoId = async (empresaId: string, nome: string): Promise<string> => {
    const r = await repo.criarProjeto(empresaId, { ...novoProjeto, nome });
    if (!r.ok) throw new Error(r.erro);
    return r.valor.id;
  };

  beforeEach(async () => {
    repo = new RepositorioEmpresasEmMemoria(() => AGORA);
    // Ids fixos dos TOKENS_TESTE da #2 (empresa A = emp-a, empresa B = emp-b).
    empresaA = String(USUARIOS_TESTE.empresaA.empresaId);
    empresaB = String(USUARIOS_TESTE.empresaB.empresaId);
    for (const [id, nome] of [
      [empresaA, 'Alfa'],
      [empresaB, 'Beta'],
    ] as const) {
      repo.semear({
        ...novaEmpresa(nome),
        cnpj: null,
        id,
        ativa: true,
        criadaEm: AGORA.toISOString(),
      });
    }
    projetoA = await criarProjetoId(empresaA, 'Projeto A');
    projetoB = await criarProjetoId(empresaB, 'Projeto B');
    app = createApp({
      repositorioEmpresas: repo,
      relogio: () => AGORA,
      verificador: criarVerificadorFalso(),
    });
  });

  describe('autenticação e papéis', () => {
    const rotas: [string, string][] = [
      ['get', '/api/admin/empresas'],
      ['post', '/api/admin/empresas'],
      ['get', '/api/admin/empresas/x'],
      ['patch', '/api/admin/empresas/x'],
      ['get', '/api/admin/empresas/x/projetos'],
      ['post', '/api/admin/empresas/x/projetos'],
      ['get', '/api/admin/empresas/x/projetos/y'],
      ['patch', '/api/admin/empresas/x/projetos/y'],
      ['get', '/api/empresa'],
      ['get', '/api/empresa/projetos'],
      ['get', '/api/empresa/projetos/y'],
    ];

    it.each(rotas)('%s %s sem token responde 401', async (metodo, caminho) => {
      const res = await request(app)[metodo as 'get'](caminho);

      expect(res.status).toBe(401);
      expect(typeof corpo(res).erro).toBe('string');
    });

    it.each(rotas)('%s %s com token inválido responde 401', async (metodo, caminho) => {
      const res = await request(app)[metodo as 'get'](caminho).set('Authorization', 'Bearer x');

      expect(res.status).toBe(401);
    });

    it.each(rotas.filter(([, c]) => c.startsWith('/api/admin')))(
      '%s %s com papel empresa responde 403',
      async (metodo, caminho) => {
        const res = await request(app)[metodo as 'get'](caminho).set(comoA);

        expect(res.status).toBe(403);
        expect(typeof corpo(res).erro).toBe('string');
      },
    );

    it.each(rotas.filter(([, c]) => c.startsWith('/api/empresa')))(
      '%s %s com papel admin responde 403 (área exclusiva da empresa)',
      async (metodo, caminho) => {
        const res = await request(app)[metodo as 'get'](caminho).set(comoAdmin);

        expect(res.status).toBe(403);
      },
    );

    it('também atende pela URL direta da função (sem /api)', async () => {
      expect((await request(app).get('/admin/empresas').set(comoAdmin)).status).toBe(200);
      expect((await request(app).get('/empresa/projetos').set(comoA)).status).toBe(200);
      expect((await request(app).get('/admin/empresas')).status).toBe(401);
    });
  });

  describe('admin: empresas', () => {
    it('lista todas as empresas', async () => {
      const res = await request(app).get('/api/admin/empresas').set(comoAdmin);

      expect(res.status).toBe(200);
      expect(
        (corpo(res).empresas ?? []).map((e: { nomeFantasia: string }) => e.nomeFantasia),
      ).toEqual(['Alfa', 'Beta']);
    });

    it('cadastra empresa válida (201), ativa e com CNPJ normalizado', async () => {
      const res = await request(app)
        .post('/api/admin/empresas')
        .set(comoAdmin)
        .send(novaEmpresa('Gama'));

      expect(res.status).toBe(201);
      expect(corpo(res).empresa).toMatchObject({
        nomeFantasia: 'Gama',
        cnpj: '11222333000181',
        ativa: true,
        criadaEm: AGORA.toISOString(),
      });
      expect(await repo.obterEmpresa(corpo(res).empresa?.id ?? '')).toEqual(corpo(res).empresa);
    });

    it('recusa cadastro inválido com 400 e erros por campo, sem gravar', async () => {
      const res = await request(app)
        .post('/api/admin/empresas')
        .set(comoAdmin)
        .send({ ...novaEmpresa('Gama'), cnpj: '11.222.333/0001-82', contatoEmail: 'x' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        erro: 'dados_invalidos',
        campos: { cnpj: 'cnpj_invalido', contatoEmail: 'email_invalido' },
      });
      expect(await repo.listarEmpresas()).toHaveLength(2);
    });

    it('recusa JSON malformado com 400 em JSON', async () => {
      const res = await request(app)
        .post('/api/admin/empresas')
        .set(comoAdmin)
        .set('Content-Type', 'application/json')
        .send('{"nome":');

      expect(res.status).toBe(400);
      expect(typeof corpo(res).erro).toBe('string');
    });

    it('consulta uma empresa pelo id e responde 404 para inexistente', async () => {
      const ok = await request(app).get(`/api/admin/empresas/${empresaB}`).set(comoAdmin);
      expect(ok.status).toBe(200);
      expect(corpo(ok).empresa?.nomeFantasia).toBe('Beta');

      const nao = await request(app).get('/api/admin/empresas/nao-existe').set(comoAdmin);
      expect(nao.status).toBe(404);
      expect(nao.body).toEqual({ erro: 'nao_encontrado' });
    });

    it('edita e encerra empresa (ativa: false) e reativa', async () => {
      const editada = await request(app)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ contatoNome: 'Nova Pessoa', ativa: false });

      expect(editada.status).toBe(200);
      expect(corpo(editada).empresa).toMatchObject({ contatoNome: 'Nova Pessoa', ativa: false });

      const reativada = await request(app)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ ativa: true });
      expect(corpo(reativada).empresa?.ativa).toBe(true);
    });

    // Decidido pelo Vinicius: encerrar empresa só marca como inativa; não encerra os projetos
    // nem desativa as contas de acesso.
    it('encerrar empresa não encerra os projetos nem desativa as contas', async () => {
      const contas = {
        criarContaEmpresa: vi.fn(),
        listarContasEmpresa: vi.fn(),
        definirAtiva: vi.fn(),
        gerarLinkDefinicaoSenha: vi.fn(),
      };
      const comContas = createApp({
        repositorioEmpresas: repo,
        relogio: () => AGORA,
        verificador: criarVerificadorFalso(),
        contas,
      });

      const res = await request(comContas)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ ativa: false });

      expect(res.status).toBe(200);
      expect(corpo(res).empresa?.ativa).toBe(false);
      const projetos = await request(comContas)
        .get(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin);
      expect(corpo(projetos).projetos?.map((p) => p.status)).toEqual(['ativo']);
      expect(contas.definirAtiva).not.toHaveBeenCalled();
    });

    it('edição inválida responde 400 e inexistente 404', async () => {
      const invalida = await request(app)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ nomeFantasia: '' });
      expect(invalida.status).toBe(400);
      expect(corpo(invalida).campos).toEqual({ nomeFantasia: 'obrigatorio' });

      const nao = await request(app)
        .patch('/api/admin/empresas/nao-existe')
        .set(comoAdmin)
        .send({ ativa: false });
      expect(nao.status).toBe(404);
    });
  });

  describe('admin: projetos de uma empresa', () => {
    it('lista só os projetos da empresa da rota', async () => {
      const res = await request(app).get(`/api/admin/empresas/${empresaA}/projetos`).set(comoAdmin);

      expect(res.status).toBe(200);
      expect((corpo(res).projetos ?? []).map((p: { nome: string }) => p.nome)).toEqual([
        'Projeto A',
      ]);
    });

    it('listar ou criar projeto de empresa inexistente responde 404', async () => {
      const lista = await request(app)
        .get('/api/admin/empresas/nao-existe/projetos')
        .set(comoAdmin);
      expect(lista.status).toBe(404);

      const cria = await request(app)
        .post('/api/admin/empresas/nao-existe/projetos')
        .set(comoAdmin)
        .send(novoProjeto);
      expect(cria.status).toBe(404);
    });

    it('cria projeto ativo vinculado à empresa (201)', async () => {
      const res = await request(app)
        .post(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin)
        .send({ ...novoProjeto, status: 'encerrado' });

      expect(res.status).toBe(201);
      expect(corpo(res).projeto).toMatchObject({
        ...novoProjeto,
        empresaId: empresaA,
        status: 'ativo',
      });
      expect(await repo.listarProjetos(empresaA)).toHaveLength(2);
      expect(await repo.listarProjetos(empresaB)).toHaveLength(1);
    });

    it('recusa projeto com período inválido (400)', async () => {
      const res = await request(app)
        .post(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin)
        .send({ ...novoProjeto, fimColeta: '2027-02-01' });

      expect(res.status).toBe(400);
      expect(corpo(res).campos).toEqual({ fimColeta: 'antes_do_inicio' });
    });

    // Decidido pelo Vinicius: empresa inativa fica só leitura, sem projeto novo nem reabrir projeto.
    it('empresa inativa não recebe projeto novo nem reabre projeto (409)', async () => {
      await repo.alterarProjeto(empresaA, projetoA, { status: 'encerrado' });
      await repo.alterarEmpresa(empresaA, { ativa: false });

      const cria = await request(app)
        .post(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin)
        .send(novoProjeto);
      expect(cria.status).toBe(409);
      expect(cria.body).toEqual({ erro: 'empresa_inativa' });

      const reabre = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ status: 'ativo' });
      expect(reabre.status).toBe(409);
      expect(reabre.body).toEqual({ erro: 'empresa_inativa' });
    });

    // B3: só leitura de verdade. Editar dados, estender o prazo ou reabrir dá 409; encerrar pode.
    it('projeto de empresa inativa: editar ou estender o prazo dá 409, encerrar continua possível', async () => {
      await repo.alterarEmpresa(empresaA, { ativa: false });

      for (const alteracao of [{ nome: 'Renomeado' }, { fimColeta: '2028-12-31' }]) {
        const res = await request(app)
          .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
          .set(comoAdmin)
          .send(alteracao);
        expect(res.status).toBe(409);
        expect(res.body).toEqual({ erro: 'empresa_inativa' });
      }
      expect((await repo.obterProjeto(empresaA, projetoA))?.nome).toBe('Projeto A');

      const encerra = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ status: 'encerrado' });
      expect(encerra.status).toBe(200);
      expect(corpo(encerra).projeto?.status).toBe('encerrado');
    });

    it('empresa inativa: editar dados dá 409; reativar continua possível', async () => {
      await repo.alterarEmpresa(empresaA, { ativa: false });

      const edita = await request(app)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ nomeFantasia: 'Nova' });
      expect(edita.status).toBe(409);
      expect(edita.body).toEqual({ erro: 'empresa_inativa' });
      expect((await repo.obterEmpresa(empresaA))?.nomeFantasia).toBe('Alfa');

      const reativa = await request(app)
        .patch(`/api/admin/empresas/${empresaA}`)
        .set(comoAdmin)
        .send({ ativa: true });
      expect(reativa.status).toBe(200);
      expect(corpo(reativa).empresa?.ativa).toBe(true);
    });

    it('consulta, edita e encerra projeto', async () => {
      const get = await request(app)
        .get(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin);
      expect(get.status).toBe(200);
      expect(corpo(get).projeto?.nome).toBe('Projeto A');

      const res = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ status: 'encerrado', fimColeta: '2027-03-20' });
      expect(res.status).toBe(200);
      expect(corpo(res).projeto).toMatchObject({ status: 'encerrado', fimColeta: '2027-03-20' });
    });

    it('edição de projeto valida o período contra o valor atual (400)', async () => {
      const res = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ fimColeta: '2027-01-01' });

      expect(res.status).toBe(400);
      expect(corpo(res).campos).toEqual({ fimColeta: 'antes_do_inicio' });
    });

    it('projeto de outra empresa não é alcançável pela rota de uma empresa diferente (404)', async () => {
      const get = await request(app)
        .get(`/api/admin/empresas/${empresaA}/projetos/${projetoB}`)
        .set(comoAdmin);
      expect(get.status).toBe(404);

      const patch = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoB}`)
        .set(comoAdmin)
        .send({ status: 'encerrado' });
      expect(patch.status).toBe(404);
      expect((await repo.obterProjeto(empresaB, projetoB))?.status).toBe('ativo');
    });
  });

  describe('ids de rota malformados (B1) respondem 404 antes do repositório', () => {
    const MALFORMADOS = ['e1%2Fprojetos%2Fp1', 'a%2Fb', '%2E%2E', '.', '__name__', 'x'.repeat(129)];

    const espiarRepositorio = () =>
      (
        [
          'obterEmpresa',
          'alterarEmpresa',
          'listarProjetos',
          'criarProjeto',
          'obterProjeto',
          'alterarProjeto',
        ] as const
      ).map((m) => vi.spyOn(repo, m));

    it.each(MALFORMADOS)('admin: empresaId %j', async (id) => {
      const espioes = espiarRepositorio();
      const respostas = await Promise.all([
        request(app).get(`/api/admin/empresas/${id}`).set(comoAdmin),
        request(app).patch(`/api/admin/empresas/${id}`).set(comoAdmin).send({ contatoNome: 'X' }),
        request(app).get(`/api/admin/empresas/${id}/projetos`).set(comoAdmin),
        request(app).post(`/api/admin/empresas/${id}/projetos`).set(comoAdmin).send(novoProjeto),
        request(app).get(`/api/admin/empresas/${id}/projetos/${projetoA}`).set(comoAdmin),
        request(app)
          .patch(`/api/admin/empresas/${id}/projetos/${projetoA}`)
          .set(comoAdmin)
          .send({ nome: 'X' }),
      ]);

      for (const res of respostas) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ erro: 'nao_encontrado' });
      }
      for (const espiao of espioes) expect(espiao).not.toHaveBeenCalled();
    });

    it.each(MALFORMADOS)('admin e empresa: projetoId %j', async (id) => {
      const espioes = espiarRepositorio();
      const respostas = await Promise.all([
        request(app).get(`/api/admin/empresas/${empresaA}/projetos/${id}`).set(comoAdmin),
        request(app)
          .patch(`/api/admin/empresas/${empresaA}/projetos/${id}`)
          .set(comoAdmin)
          .send({ nome: 'X' }),
        request(app).get(`/api/empresa/projetos/${id}`).set(comoA),
      ]);

      for (const res of respostas) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ erro: 'nao_encontrado' });
      }
      for (const espiao of espioes) expect(espiao).not.toHaveBeenCalled();
    });
  });

  describe('dados autenticados nunca vão para cache (I1)', () => {
    it('rotas do admin e da empresa respondem Cache-Control: no-store', async () => {
      const respostas = await Promise.all([
        request(app).get('/api/admin/empresas').set(comoAdmin),
        request(app).get(`/api/admin/empresas/${empresaA}`).set(comoAdmin),
        request(app).get(`/api/admin/empresas/${empresaA}/projetos`).set(comoAdmin),
        request(app).get(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`).set(comoAdmin),
        request(app).get('/api/empresa').set(comoA),
        request(app).get('/api/empresa/projetos').set(comoA),
        request(app).get(`/api/empresa/projetos/${projetoA}`).set(comoA),
        request(app).get('/api/empresa/projetos/nao-existe').set(comoA),
        request(app).get('/api/admin/empresas'),
      ]);

      for (const res of respostas) expect(res.headers['cache-control']).toBe('no-store');
    });
  });

  describe('situação derivada do projeto (relógio das dependências, America/Sao_Paulo)', () => {
    const appEm = (instante: string) =>
      createApp({
        repositorioEmpresas: repo,
        relogio: () => new Date(instante),
        verificador: criarVerificadorFalso(),
      });

    it('admin e empresa recebem situacao "agendado" antes do início', async () => {
      const admin = await request(app)
        .get(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin);
      const empresa = await request(app).get('/api/empresa/projetos').set(comoA);

      expect(admin.body).toMatchObject({
        projeto: { status: 'ativo', situacao: 'agendado', motivoEncerramento: null },
      });
      expect(corpo(empresa).projetos?.[0]).toMatchObject({ situacao: 'agendado' });
    });

    it('"em-coleta" dentro do período e "encerrado" por prazo depois do fim', async () => {
      const dentro = await request(appEm('2027-03-31T23:00:00-03:00'))
        .get(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin);
      const depois = await request(appEm('2027-04-01T00:00:00-03:00'))
        .get(`/api/empresa/projetos/${projetoA}`)
        .set(comoA);

      expect(corpo(dentro).projetos?.[0]).toMatchObject({ situacao: 'em-coleta' });
      expect(depois.body).toMatchObject({
        projeto: { status: 'ativo', situacao: 'encerrado', motivoEncerramento: 'prazo' },
      });
    });

    it('empresa encerrada: projeto ativo vem como "pausado" no admin e na área da empresa', async () => {
      const app15 = appEm('2027-03-15T12:00:00-03:00');
      await repo.alterarEmpresa(empresaA, { ativa: false });

      const respostas = await Promise.all([
        request(app15).get(`/api/admin/empresas/${empresaA}/projetos`).set(comoAdmin),
        request(app15).get(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`).set(comoAdmin),
        request(app15).get('/api/empresa/projetos').set(comoA),
        request(app15).get(`/api/empresa/projetos/${projetoA}`).set(comoA),
      ]);
      const situacoes = respostas.map((r) => {
        const c = corpo(r);
        return (c.projeto ?? c.projetos?.[0]) as unknown as { situacao: string };
      });

      expect(situacoes.map((p) => p.situacao)).toEqual([
        'pausado',
        'pausado',
        'pausado',
        'pausado',
      ]);

      const encerra = await request(app15)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ status: 'encerrado' });
      expect(encerra.body).toMatchObject({
        projeto: { situacao: 'encerrado', motivoEncerramento: 'equipe' },
      });
      // Empresa B segue ativa: nada muda para ela.
      const b = await request(app15).get(`/api/admin/empresas/${empresaB}/projetos`).set(comoAdmin);
      expect(corpo(b).projetos?.[0]).toMatchObject({ situacao: 'em-coleta' });
    });

    it('respostas de projeto dizem se a empresa está ativa (empresaAtiva, I1-R3)', async () => {
      await repo.alterarEmpresa(empresaA, { ativa: false });

      const respostas = await Promise.all([
        request(app).get(`/api/admin/empresas/${empresaA}/projetos`).set(comoAdmin),
        request(app).get(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`).set(comoAdmin),
        request(app).get('/api/empresa/projetos').set(comoA),
        request(app).get(`/api/empresa/projetos/${projetoA}`).set(comoA),
        request(app)
          .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
          .set(comoAdmin)
          .send({ status: 'encerrado' }),
        request(app).get(`/api/admin/empresas/${empresaB}/projetos/${projetoB}`).set(comoAdmin),
      ]);
      const ativa = respostas.map((r) => {
        const c = r.body as {
          projeto?: { empresaAtiva: boolean };
          projetos?: { empresaAtiva: boolean }[];
        };
        return (c.projeto ?? c.projetos?.[0])?.empresaAtiva;
      });

      expect(ativa).toEqual([false, false, false, false, false, true]);
    });

    it('criar e alterar projeto não leem a empresa de novo depois da transação (S2-R3)', async () => {
      const obter = vi.spyOn(repo, 'obterEmpresa');

      const cria = await request(app)
        .post(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin)
        .send(novoProjeto);
      const altera = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ nome: 'Renomeado' });

      expect(cria.body).toMatchObject({ projeto: { empresaAtiva: true } });
      expect(altera.body).toMatchObject({ projeto: { nome: 'Renomeado', empresaAtiva: true } });
      expect(obter).not.toHaveBeenCalled();
    });

    it('criar e encerrar devolvem a situação já calculada', async () => {
      const criado = await request(app)
        .post(`/api/admin/empresas/${empresaA}/projetos`)
        .set(comoAdmin)
        .send(novoProjeto);
      const encerrado = await request(app)
        .patch(`/api/admin/empresas/${empresaA}/projetos/${projetoA}`)
        .set(comoAdmin)
        .send({ status: 'encerrado' });

      expect(criado.body).toMatchObject({ projeto: { situacao: 'agendado' } });
      expect(encerrado.body).toMatchObject({
        projeto: { situacao: 'encerrado', motivoEncerramento: 'equipe' },
      });
    });
  });

  describe('área da empresa e isolamento entre empresas', () => {
    it('a empresa vê os próprios dados', async () => {
      const res = await request(app).get('/api/empresa').set(comoA);

      expect(res.status).toBe(200);
      expect(corpo(res).empresa).toMatchObject({ id: empresaA, nomeFantasia: 'Alfa' });
    });

    it('a empresa A lista só os próprios projetos e a B só os dela', async () => {
      const a = await request(app).get('/api/empresa/projetos').set(comoA);
      const b = await request(app).get('/api/empresa/projetos').set(comoB);

      expect((corpo(a).projetos ?? []).map((p: { id: string }) => p.id)).toEqual([projetoA]);
      expect((corpo(b).projetos ?? []).map((p: { id: string }) => p.id)).toEqual([projetoB]);
    });

    it('a empresa A consulta o próprio projeto e recebe 404 no projeto da B', async () => {
      const proprio = await request(app).get(`/api/empresa/projetos/${projetoA}`).set(comoA);
      expect(proprio.status).toBe(200);
      expect(corpo(proprio).projeto?.id).toBe(projetoA);

      const alheio = await request(app).get(`/api/empresa/projetos/${projetoB}`).set(comoA);
      expect(alheio.status).toBe(404);
      expect(JSON.stringify(alheio.body)).not.toContain('Projeto B');
    });

    it('a empresa A não lê nem altera a empresa B pelas rotas de admin (403, sem efeito)', async () => {
      const leitura = await request(app).get(`/api/admin/empresas/${empresaB}`).set(comoA);
      expect(leitura.status).toBe(403);

      const escrita = await request(app)
        .patch(`/api/admin/empresas/${empresaB}`)
        .set(comoA)
        .send({ ativa: false });
      expect(escrita.status).toBe(403);
      expect((await repo.obterEmpresa(empresaB))?.ativa).toBe(true);

      const projeto = await request(app)
        .patch(`/api/admin/empresas/${empresaB}/projetos/${projetoB}`)
        .set(comoA)
        .send({ status: 'encerrado' });
      expect(projeto.status).toBe(403);
      expect((await repo.obterProjeto(empresaB, projetoB))?.status).toBe('ativo');
    });

    it('a empresa não altera nem cria projeto nem pela própria área (sem rota de escrita)', async () => {
      const cria = await request(app).post('/api/empresa/projetos').set(comoA).send(novoProjeto);
      const altera = await request(app)
        .patch(`/api/empresa/projetos/${projetoA}`)
        .set(comoA)
        .send({ status: 'encerrado' });

      expect(cria.status).toBe(404);
      expect(altera.status).toBe(404);
      expect(await repo.listarProjetos(empresaA)).toHaveLength(1);
      expect((await repo.obterProjeto(empresaA, projetoA))?.status).toBe('ativo');
    });

    it('empresa inativa continua vendo os próprios projetos (só leitura)', async () => {
      await repo.alterarEmpresa(empresaA, { ativa: false });

      const res = await request(app).get('/api/empresa/projetos').set(comoA);

      expect(res.status).toBe(200);
      expect(corpo(res).projetos).toHaveLength(1);
    });

    it('papel empresa sem empresaId no token responde 403', async () => {
      const semEmpresa = createApp({
        repositorioEmpresas: repo,
        verificador: verificadorFalso({ t: { uid: 'u', papel: 'empresa' } }),
      });

      const res = await request(semEmpresa)
        .get('/api/empresa/projetos')
        .set('Authorization', 'Bearer t');

      expect(res.status).toBe(403);
    });
  });

  it('falha do banco responde 500 genérico, sem vazar detalhes', async () => {
    vi.spyOn(repo, 'listarEmpresas').mockRejectedValue(new Error('detalhe interno do banco'));
    const erroLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app).get('/api/admin/empresas').set(comoAdmin);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ erro: 'erro_interno' });
    expect(JSON.stringify(erroLog.mock.calls)).not.toContain('detalhe interno');
    erroLog.mockRestore();
  });
});
