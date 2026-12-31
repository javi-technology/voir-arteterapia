import request from 'supertest';
import express, { type Express } from 'express';
import { createApp } from '../app';
import type { UsuarioAutenticado, VerificadorToken } from '../auth/tipos';
import { QUESTIONARIO, idsDosItens } from '../questionario/definicao';
import {
  criarRepositorioColetaMemoria,
  type RepositorioColetaMemoria,
} from './repositorio-memoria';
import { SEMENTE } from './repositorio.contrato';

const USUARIOS: Record<string, UsuarioAutenticado> = {
  'tk-admin': { uid: 'u-admin', papel: 'admin' },
  'tk-empresa-a': { uid: 'u-a', papel: 'empresa', empresaId: 'empresa-a' },
  'tk-empresa-b': { uid: 'u-b', papel: 'empresa', empresaId: 'empresa-b' },
  'tk-empresa-sem': { uid: 'u-sem', papel: 'empresa' },
};

const verificador: VerificadorToken = {
  verificar: (token) => {
    const usuario = USUARIOS[token];
    return usuario ? Promise.resolve(usuario) : Promise.reject(new Error('inválido'));
  },
};

const TOKEN_NOVO = 'T'.repeat(43);
/** 10/03/2027 12:00 em São Paulo: dentro do período (01 a 31/03) do projeto da semente. */
const DENTRO = new Date('2027-03-10T15:00:00Z');

const completas = () => Object.fromEntries(idsDosItens(QUESTIONARIO).map((id) => [id, 3]));
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const ADMIN_A = '/api/admin/empresas/empresa-a/projetos/projeto-a/coleta';
const ADMIN_B = '/api/admin/empresas/empresa-b/projetos/projeto-b/coleta';

describe('rotas da coleta na api', () => {
  let repo: RepositorioColetaMemoria;
  let agora: Date;
  let app: Express;

  beforeEach(() => {
    repo = criarRepositorioColetaMemoria(SEMENTE);
    agora = DENTRO;
    app = createApp({
      verificador,
      relogio: () => agora,
      repositorioColeta: repo,
      gerarToken: () => TOKEN_NOVO,
    });
  });

  const abrirA = () => request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));

  describe('admin: gerar, reabrir e encerrar o link', () => {
    it('abrir gera o link e devolve token, situação e caminho público', async () => {
      const res = await abrirA();

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        token: TOKEN_NOVO,
        aberta: true,
        situacao: 'aberta',
        caminho: `/responder/${TOKEN_NOVO}`,
      });
    });

    it('consultar projeto sem link devolve situação sem_link', async () => {
      const res = await request(app).get(ADMIN_A).set(bearer('tk-admin'));

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ token: null, aberta: false, situacao: 'sem_link', caminho: null });
    });

    it('encerrar fecha a coleta mantendo o token; reabrir usa o mesmo link', async () => {
      await abrirA();

      const fechada = await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));
      expect(fechada.status).toBe(200);
      expect(fechada.body).toMatchObject({ token: TOKEN_NOVO, aberta: false, situacao: 'fechada' });

      const reaberta = await abrirA();
      expect(reaberta.body).toMatchObject({ token: TOKEN_NOVO, aberta: true });
    });

    it('encerrar projeto sem link responde 409 sem_link', async () => {
      const res = await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ erro: 'sem_link' });
    });

    it('não abre coleta de projeto encerrado nem depois do fim (409 projeto_encerrado)', async () => {
      agora = new Date('2027-04-01T03:00:00Z');

      const res = await abrirA();

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ erro: 'projeto_encerrado' });
    });

    it('não abre coleta de empresa inativa (409 empresa_inativa, PENDENTE)', async () => {
      repo = criarRepositorioColetaMemoria({
        ...SEMENTE,
        empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'A', ativa: false } },
      });
      app = createApp({ verificador, relogio: () => agora, repositorioColeta: repo });

      const res = await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ erro: 'empresa_inativa' });
    });

    it('pode abrir antes do início: o link já pode ser distribuído (situação nao_iniciada)', async () => {
      agora = new Date('2027-02-20T15:00:00Z');

      const res = await abrirA();

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ aberta: true, situacao: 'nao_iniciada' });
    });

    it.each([
      ['empresa inexistente', '/api/admin/empresas/empresa-x/projetos/projeto-a/coleta'],
      ['projeto de outra empresa', '/api/admin/empresas/empresa-a/projetos/projeto-b/coleta'],
    ])('404 projeto_nao_encontrado para %s', async (_caso, caminho) => {
      for (const req of [
        request(app).get(caminho),
        request(app).post(`${caminho}/abrir`),
        request(app).post(`${caminho}/encerrar`),
      ]) {
        const res = await req.set(bearer('tk-admin'));
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
      }
    });
  });

  describe('admin: autenticação e papel', () => {
    it.each([
      ['GET', ADMIN_A],
      ['POST', `${ADMIN_A}/abrir`],
      ['POST', `${ADMIN_A}/encerrar`],
    ])('%s %s sem token = 401; token inválido = 401; empresa = 403', async (metodo, caminho) => {
      const chamar = () =>
        metodo === 'GET' ? request(app).get(caminho) : request(app).post(caminho);

      expect((await chamar()).status).toBe(401);
      expect((await chamar().set(bearer('tk-falso'))).status).toBe(401);
      const comoEmpresa = await chamar().set(bearer('tk-empresa-a'));
      expect(comoEmpresa.status).toBe(403);
      expect(comoEmpresa.body).toEqual({ erro: 'sem_permissao' });
    });

    it('empresa não consegue abrir nem encerrar a coleta nem da própria empresa', async () => {
      await abrirA();
      await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-empresa-a'));

      expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta?.aberta).toBe(true);
    });
  });

  describe('empresa: ver e copiar o link do próprio projeto', () => {
    const EMPRESA_A = '/api/empresa/projetos/projeto-a/coleta';

    it('vê o link do próprio projeto', async () => {
      await abrirA();

      const res = await request(app).get(EMPRESA_A).set(bearer('tk-empresa-a'));

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        token: TOKEN_NOVO,
        aberta: true,
        situacao: 'aberta',
        caminho: `/responder/${TOKEN_NOVO}`,
      });
    });

    it('isolamento: empresa B não vê o link de projeto da empresa A (404, sem vazar existência)', async () => {
      await abrirA();

      const res = await request(app).get(EMPRESA_A).set(bearer('tk-empresa-b'));

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
    });

    it('sem token = 401; admin na rota da empresa = 403', async () => {
      expect((await request(app).get(EMPRESA_A)).status).toBe(401);
      expect((await request(app).get(EMPRESA_A).set(bearer('tk-admin'))).status).toBe(403);
    });
  });

  describe('público: abrir o questionário pelo link (sem login)', () => {
    it('devolve empresa, projeto e questionário sem pedir autenticação', async () => {
      await abrirA();

      const res = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        empresa: 'Empresa A',
        projeto: 'Clima 2027',
        questionario: JSON.parse(JSON.stringify(QUESTIONARIO)) as unknown,
        minimoRespondentes: 5,
      });
    });

    it('não deixa o link ser guardado em cache compartilhado', async () => {
      await abrirA();

      const res = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      expect(res.headers['cache-control']).toBe('no-store');
    });

    it.each(['x'.repeat(43), 'curto', '..%2Fcoletas'])(
      '404 coleta_nao_encontrada para token desconhecido ou malformado (%s)',
      async (token) => {
        await abrirA();

        const res = await request(app).get(`/api/coleta/${token}`);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ erro: 'coleta_nao_encontrada' });
      },
    );

    it('410 coleta_encerrada quando o admin fechou, o projeto encerrou ou passou do fim', async () => {
      await abrirA();
      await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));

      const fechada = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);
      expect(fechada.status).toBe(410);
      expect(fechada.body).toEqual({ erro: 'coleta_encerrada' });

      await abrirA();
      agora = new Date('2027-04-01T03:00:00Z');
      expect((await request(app).get(`/api/coleta/${TOKEN_NOVO}`)).status).toBe(410);
    });

    it('409 coleta_nao_iniciada antes do início', async () => {
      agora = new Date('2027-02-20T15:00:00Z');
      await abrirA();

      const res = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ erro: 'coleta_nao_iniciada', inicioColeta: '2027-03-01' });
    });

    it('agendada e indisponível não vazam nome da empresa nem do projeto', async () => {
      agora = new Date('2027-02-20T15:00:00Z');
      await abrirA();
      const agendada = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      agora = DENTRO;
      await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));
      const fechada = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      for (const res of [agendada, fechada]) {
        const texto = JSON.stringify(res.body);
        expect(texto).not.toContain('Empresa A');
        expect(texto).not.toContain('Clima 2027');
        expect(Object.keys(res.body as object).sort()).toEqual(
          res === agendada ? ['erro', 'inicioColeta'] : ['erro'],
        );
      }
    });

    it('410 neutro também para empresa inativa e projeto encerrado (mesmo corpo)', async () => {
      await abrirA();
      const inativa = criarRepositorioColetaMemoria({
        empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'A', ativa: false } },
        projetos: {
          ...SEMENTE.projetos,
          'empresa-a': {
            'projeto-a': {
              nome: 'Clima 2027',
              inicioColeta: '2027-03-01',
              fimColeta: '2027-03-31',
              status: 'ativo',
              coleta: { token: TOKEN_NOVO, aberta: true },
            },
          },
        },
      });
      app = createApp({ verificador, relogio: () => agora, repositorioColeta: inativa });

      const res = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);

      expect(res.status).toBe(410);
      expect(res.body).toEqual({ erro: 'coleta_encerrada' });
    });
  });

  describe('público: enviar respostas (anônimas)', () => {
    const enviar = (corpo: unknown, cabecalhos: Record<string, string> = {}) =>
      request(app)
        .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
        .set(cabecalhos)
        .send(corpo as object);

    it('201 e grava exatamente respostas, dia (São Paulo) e versão do questionário', async () => {
      await abrirA();
      agora = new Date('2027-03-11T02:30:00Z'); // ainda 10/03 em São Paulo

      const res = await enviar(
        { respostas: completas() },
        { 'User-Agent': 'Navegador/1.0', 'X-Forwarded-For': '203.0.113.7' },
      );

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true });
      expect(repo.respostas('empresa-a', 'projeto-a')).toEqual([
        { respostas: completas(), dia: '2027-03-10', versaoQuestionario: QUESTIONARIO.versao },
      ]);
    });

    it('anonimato: nada de IP, user-agent, token de login ou horário vai para o banco', async () => {
      await abrirA();

      await enviar(
        { respostas: completas() },
        {
          ...bearer('tk-empresa-a'),
          'User-Agent': 'Navegador/1.0',
          'X-Forwarded-For': '203.0.113.7',
        },
      );

      const [gravada] = repo.respostas('empresa-a', 'projeto-a');
      expect(Object.keys(gravada ?? {}).sort()).toEqual(['dia', 'respostas', 'versaoQuestionario']);
      const texto = JSON.stringify(gravada);
      for (const proibido of ['203.0.113.7', 'Navegador', 'u-a', 'tk-empresa-a', 'T15:', 'Z"']) {
        expect(texto).not.toContain(proibido);
      }
    });

    it('a resposta fica só no projeto do link (isolamento entre empresas)', async () => {
      await abrirA();

      await enviar({ respostas: completas() });

      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(1);
      expect(repo.respostas('empresa-b', 'projeto-b')).toHaveLength(0);
    });

    it('400 respostas_incompletas listando o que falta, sem gravar nada', async () => {
      await abrirA();
      const respostas = completas();
      delete respostas['apoio-2'];

      const res = await enviar({ respostas });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ erro: 'respostas_incompletas', faltando: ['apoio-2'] });
      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
    });

    it.each([
      [
        { respostas: { ...completas(), 'ritmo-1': 9 } },
        { erro: 'resposta_invalida', item: 'ritmo-1' },
      ],
      [{ respostas: completas(), email: 'a@b.c' }, { erro: 'campos_nao_permitidos' }],
      [{ respostas: { ...completas(), extra: 1 } }, { erro: 'item_desconhecido', item: 'extra' }],
      [[], { erro: 'corpo_invalido' }],
    ])('400 para envio inválido (%j)', async (corpo, erro) => {
      await abrirA();

      const res = await enviar(corpo);

      expect(res.status).toBe(400);
      expect(res.body).toEqual(erro);
      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
    });

    it('400 corpo_invalido para JSON malformado', async () => {
      await abrirA();

      const res = await request(app)
        .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
        .set('Content-Type', 'application/json')
        .send('{"respostas":');

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ erro: 'corpo_invalido' });
    });

    it('413 para corpo grande demais', async () => {
      await abrirA();

      const res = await enviar({ respostas: completas(), lixo: 'x'.repeat(20_000) });

      expect(res.status).toBe(413);
      expect(res.body).toEqual({ erro: 'corpo_grande_demais' });
    });

    it('404 para link inexistente; 410 para coleta encerrada; 409 antes do início — sem gravar', async () => {
      expect((await enviar({ respostas: completas() })).status).toBe(404);

      agora = new Date('2027-02-20T15:00:00Z');
      await abrirA();
      expect((await enviar({ respostas: completas() })).status).toBe(409);

      agora = DENTRO;
      await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));
      expect((await enviar({ respostas: completas() })).status).toBe(410);

      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
    });

    it('projeto encerrado pelo status não aceita respostas (410)', async () => {
      const encerrado = criarRepositorioColetaMemoria({
        ...SEMENTE,
        projetos: {
          ...SEMENTE.projetos,
          'empresa-a': {
            'projeto-a': {
              nome: 'Clima 2027',
              inicioColeta: '2027-03-01',
              fimColeta: '2027-03-31',
              status: 'encerrado',
              coleta: { token: TOKEN_NOVO, aberta: true },
            },
          },
        },
      });
      app = createApp({ verificador, relogio: () => agora, repositorioColeta: encerrado });

      expect((await enviar({ respostas: completas() })).status).toBe(410);
      expect(encerrado.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
    });
  });

  it('o link de outra empresa não abre o projeto da empresa A', async () => {
    await abrirA();
    const outro = 'O'.repeat(43);
    app = createApp({
      verificador,
      relogio: () => agora,
      repositorioColeta: repo,
      gerarToken: () => outro,
    });
    await request(app).post(`${ADMIN_B}/abrir`).set(bearer('tk-admin'));

    const res = await request(app).get(`/api/coleta/${outro}`);

    expect(res.body).toMatchObject({ empresa: 'Empresa B', projeto: 'Projeto B' });
  });
});

describe('rotas da coleta: cabeçalhos, IDs e limite do corpo (Prumo r1)', () => {
  let repo: RepositorioColetaMemoria;
  let app: Express;

  beforeEach(() => {
    repo = criarRepositorioColetaMemoria(SEMENTE);
    app = createApp({
      verificador,
      relogio: () => DENTRO,
      repositorioColeta: repo,
      gerarToken: () => TOKEN_NOVO,
    });
  });

  describe('I1: nenhuma resposta da coleta fica em cache (o token é segredo)', () => {
    it.each([
      ['GET', ADMIN_A, 'tk-admin'],
      ['POST', `${ADMIN_A}/abrir`, 'tk-admin'],
      ['POST', `${ADMIN_A}/encerrar`, 'tk-admin'],
      ['GET', '/api/empresa/projetos/projeto-a/coleta', 'tk-empresa-a'],
      ['GET', ADMIN_A, 'tk-invalido'],
    ])('%s %s (%s) responde Cache-Control: no-store', async (metodo, url, token) => {
      const res = await request(app)[metodo === 'GET' ? 'get' : 'post'](url).set(bearer(token));

      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('rotas que não são da coleta não ganham o cabeçalho', async () => {
      const res = await request(app).get('/api/health');

      expect(res.headers['cache-control']).toBeUndefined();
    });
  });

  describe('I2: empresaId e projetoId só como segmento único', () => {
    const invalidos = [
      'p1%2Frespostas%2Fr1',
      'a%2Fb',
      '%2E',
      '%2E%2E',
      '__x__',
      'a.b',
      'x'.repeat(129),
    ];

    it.each(invalidos)('admin: projetoId %s dá 404 sem tocar no repositório', async (id) => {
      const obter = vi.spyOn(repo, 'obterProjeto');
      const abrir = vi.spyOn(repo, 'abrirColeta');
      const encerrar = vi.spyOn(repo, 'encerrarColeta');
      const base = `/api/admin/empresas/empresa-a/projetos/${id}/coleta`;

      for (const res of [
        await request(app).get(base).set(bearer('tk-admin')),
        await request(app).post(`${base}/abrir`).set(bearer('tk-admin')),
        await request(app).post(`${base}/encerrar`).set(bearer('tk-admin')),
      ]) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
      }
      expect(obter).not.toHaveBeenCalled();
      expect(abrir).not.toHaveBeenCalled();
      expect(encerrar).not.toHaveBeenCalled();
    });

    it.each(invalidos)('admin: empresaId %s dá 404 sem tocar no repositório', async (id) => {
      const obter = vi.spyOn(repo, 'obterProjeto');

      const res = await request(app)
        .get(`/api/admin/empresas/${id}/projetos/projeto-a/coleta`)
        .set(bearer('tk-admin'));

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
      expect(obter).not.toHaveBeenCalled();
    });

    it.each(invalidos)('empresa: projetoId %s dá 404 sem tocar no repositório', async (id) => {
      const obter = vi.spyOn(repo, 'obterProjeto');

      const res = await request(app)
        .get(`/api/empresa/projetos/${id}/coleta`)
        .set(bearer('tk-empresa-a'));

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
      expect(obter).not.toHaveBeenCalled();
    });

    it('IDs válidos (letras, números, _ e -, até 128) continuam funcionando', async () => {
      const id = `p_${'x'.repeat(126)}`;
      const proprio = criarRepositorioColetaMemoria({
        ...SEMENTE,
        projetos: {
          'empresa-a': {
            [id]: {
              nome: 'P',
              inicioColeta: '2027-03-01',
              fimColeta: '2027-03-31',
              status: 'ativo',
            },
          },
        },
      });
      app = createApp({ verificador, relogio: () => DENTRO, repositorioColeta: proprio });

      const res = await request(app)
        .get(`/api/admin/empresas/empresa-a/projetos/${id}/coleta`)
        .set(bearer('tk-admin'));

      expect(res.status).toBe(200);
    });

    it('empresa sem empresaId no token: 403 sem_empresa, sem tocar no repositório', async () => {
      const obter = vi.spyOn(repo, 'obterProjeto');

      const res = await request(app)
        .get('/api/empresa/projetos/projeto-a/coleta')
        .set(bearer('tk-empresa-sem'));

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ erro: 'sem_empresa' });
      expect(obter).not.toHaveBeenCalled();
    });
  });

  describe('S1: a gravação e a abertura revalidam a coleta na mesma transação', () => {
    it('se a coleta fechou entre a checagem e a gravação: 410 coleta_encerrada', async () => {
      await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));
      const registrar = vi.spyOn(repo, 'registrarResposta').mockResolvedValue(false);

      const res = await request(app)
        .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
        .send({ respostas: completas() });

      expect(res.status).toBe(410);
      expect(res.body).toEqual({ erro: 'coleta_encerrada' });
      expect(registrar).toHaveBeenCalledWith(
        { empresaId: 'empresa-a', projetoId: 'projeto-a', token: TOKEN_NOVO },
        { respostas: completas(), dia: '2027-03-10', versaoQuestionario: QUESTIONARIO.versao },
        DENTRO,
      );
    });

    it.each([
      ['empresa_inativa', 409],
      ['projeto_encerrado', 409],
      ['projeto_nao_encontrado', 404],
    ] as const)('abrir recusado na transação (%s): %i', async (codigo, status) => {
      const abrir = vi.spyOn(repo, 'abrirColeta').mockResolvedValue({ ok: false, erro: codigo });

      const res = await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));

      expect(res.status).toBe(status);
      expect(res.body).toEqual({ erro: codigo });
      expect(abrir).toHaveBeenCalledWith('empresa-a', 'projeto-a', TOKEN_NOVO, DENTRO);
    });
  });

  describe('S1 (r2): encerrar usa só o que a transação leu', () => {
    it('não lê projeto nem empresa fora da transação e usa empresaAtiva dela', async () => {
      await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));
      const obterProjeto = vi.spyOn(repo, 'obterProjeto');
      const obterEmpresa = vi.spyOn(repo, 'obterEmpresa');
      vi.spyOn(repo, 'encerrarColeta').mockResolvedValue({
        ok: true,
        coleta: { token: TOKEN_NOVO, aberta: false },
        projeto: {
          nome: 'Clima 2027',
          inicioColeta: '2027-03-01',
          fimColeta: '2027-03-31',
          status: 'ativo',
          coleta: { token: TOKEN_NOVO, aberta: false },
        },
        empresaAtiva: false,
      });

      const res = await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ aberta: false, situacao: 'empresa_inativa' });
      expect(obterProjeto).not.toHaveBeenCalled();
      expect(obterEmpresa).not.toHaveBeenCalled();
    });

    it.each([
      ['projeto_nao_encontrado', 404],
      ['sem_link', 409],
    ] as const)('encerrar recusado na transação (%s): %i', async (codigo, status) => {
      vi.spyOn(repo, 'encerrarColeta').mockResolvedValue({ ok: false, erro: codigo });

      const res = await request(app).post(`${ADMIN_A}/encerrar`).set(bearer('tk-admin'));

      expect(res.status).toBe(status);
      expect(res.body).toEqual({ erro: codigo });
    });
  });

  describe('I3: limite de 16 kB também com o corpo já lido pelo Functions Framework', () => {
    /**
     * Simula o Cloud Functions v2: o stream já foi consumido e o corpo vem parseado, com
     * `rawBody` e `_body` (o express.json vê o pedido terminado e não aplica o limite).
     */
    function comCorpoPreLido(bruto: Buffer, corpo: unknown): Express {
      const externo = express();
      externo.use((req, _res, next) => {
        req.resume();
        req.on('end', () => {
          Object.assign(req, { _body: true, rawBody: bruto, body: corpo });
          next();
        });
      });
      externo.use(app);
      return externo;
    }

    it('rawBody acima de 16 kB: 413 corpo_grande_demais, sem ler o link nem gravar', async () => {
      await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));
      const resolver = vi.spyOn(repo, 'resolverToken');
      const corpo = { respostas: completas(), lixo: 'x'.repeat(20_000) };

      const res = await request(comCorpoPreLido(Buffer.from(JSON.stringify(corpo)), corpo))
        .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
        .set('Content-Type', 'application/json')
        .send('{}');

      expect(res.status).toBe(413);
      expect(res.body).toEqual({ erro: 'corpo_grande_demais' });
      expect(resolver).not.toHaveBeenCalled();
      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
    });

    it('rawBody dentro do limite: o corpo já parseado é aceito (201)', async () => {
      await request(app).post(`${ADMIN_A}/abrir`).set(bearer('tk-admin'));
      const corpo = { respostas: completas() };

      const res = await request(comCorpoPreLido(Buffer.from(JSON.stringify(corpo)), corpo))
        .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
        .set('Content-Type', 'application/json')
        .send('{}');

      expect(res.status).toBe(201);
      expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(1);
    });
  });
});

describe('rotas públicas com a empresa inativa (Prumo r2, I2)', () => {
  const ANTES_DO_INICIO = new Date('2027-02-20T15:00:00Z');
  let repo: RepositorioColetaMemoria;
  let app: Express;

  function comEmpresaInativa(agora: Date): void {
    repo = criarRepositorioColetaMemoria({
      empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'Empresa A', ativa: false } },
      projetos: {
        ...SEMENTE.projetos,
        'empresa-a': {
          'projeto-a': {
            nome: 'Clima 2027',
            inicioColeta: '2027-03-01',
            fimColeta: '2027-03-31',
            status: 'ativo',
            coleta: { token: TOKEN_NOVO, aberta: true },
          },
        },
      },
    });
    app = createApp({ verificador, relogio: () => agora, repositorioColeta: repo });
  }

  it('antes do início: GET e POST respondem 410 neutro, com no-store, e nada é gravado', async () => {
    comEmpresaInativa(ANTES_DO_INICIO);

    const ler = await request(app).get(`/api/coleta/${TOKEN_NOVO}`);
    const enviar = await request(app)
      .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
      .send({ respostas: completas() });

    for (const res of [ler, enviar]) {
      expect(res.status).toBe(410);
      expect(res.body).toEqual({ erro: 'coleta_encerrada' });
      expect(res.headers['cache-control']).toBe('no-store');
    }
    expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
  });

  it('dentro do período: POST /respostas com a empresa inativa não grava nada (410)', async () => {
    comEmpresaInativa(DENTRO);
    const registrar = vi.spyOn(repo, 'registrarResposta');

    const res = await request(app)
      .post(`/api/coleta/${TOKEN_NOVO}/respostas`)
      .send({ respostas: completas() });

    expect(res.status).toBe(410);
    expect(res.body).toEqual({ erro: 'coleta_encerrada' });
    expect(registrar).not.toHaveBeenCalled();
    expect(repo.respostas('empresa-a', 'projeto-a')).toHaveLength(0);
  });
});
