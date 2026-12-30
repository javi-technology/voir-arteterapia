import type { Mock } from 'vitest';
import request from 'supertest';
import { createApp } from '../app';
import { type ContaEmpresa, ErroContas, type ServicoContas } from './contas';
import { criarVerificadorFalso, TOKENS_TESTE } from './verificador-falso';
import { criarAuthContasFalso } from './auth-contas-falso';
import { criarServicoContasFirebase } from './contas-firebase';

const CONTA_A: ContaEmpresa = { uid: 'c-a', email: 'rh@a.test', empresaId: 'emp-a', ativa: true };

type ContasFalsas = { [K in keyof ServicoContas]: Mock<ServicoContas[K]> };

function contasFalsas(): ContasFalsas {
  return {
    criarContaEmpresa: vi.fn().mockResolvedValue({
      conta: CONTA_A,
      linkDefinicaoSenha: 'https://link.test/?mode=resetPassword&oobCode=x',
    }),
    listarContasEmpresa: vi.fn().mockResolvedValue([CONTA_A]),
    definirAtiva: vi.fn().mockResolvedValue({ ...CONTA_A, ativa: false }),
    gerarLinkDefinicaoSenha: vi.fn().mockResolvedValue('https://link.test/?oobCode=y'),
  };
}

function montar(contas = contasFalsas()) {
  return { app: createApp({ verificador: criarVerificadorFalso(), contas }), contas };
}

const bearer = (token: string) => `Bearer ${token}`;

describe('GET /api/auth/eu', () => {
  it('devolve o usuário do token (admin)', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/auth/eu')
      .set('Authorization', bearer(TOKENS_TESTE.admin));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uid: 'uid-admin', papel: 'admin' });
  });

  it('devolve o usuário do token (empresa, com empresaId)', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/auth/eu')
      .set('Authorization', bearer(TOKENS_TESTE.empresaA));

    expect(res.body).toEqual({ uid: 'uid-empresa-a', papel: 'empresa', empresaId: 'emp-a' });
  });

  it('responde 401 sem token e com token inválido', async () => {
    const { app } = montar();

    expect((await request(app).get('/api/auth/eu')).status).toBe(401);
    expect(
      (await request(app).get('/api/auth/eu').set('Authorization', bearer('expirado'))).status,
    ).toBe(401);
  });
});

describe('/api/admin/contas: só o admin gerencia contas', () => {
  const chamadas = [
    ['GET', '/api/admin/contas'],
    ['POST', '/api/admin/contas'],
    ['PATCH', '/api/admin/contas/c-a'],
    ['POST', '/api/admin/contas/c-a/link-senha'],
  ] as const;

  function chamar(app: ReturnType<typeof createApp>, metodo: string, caminho: string) {
    const agente = request(app);
    return metodo === 'GET'
      ? agente.get(caminho)
      : metodo === 'PATCH'
        ? agente.patch(caminho).send({ ativa: false })
        : agente.post(caminho).send({ email: 'x@y.test', empresaId: 'emp-a' });
  }

  it.each(chamadas)('%s %s responde 401 sem token', async (metodo, caminho) => {
    const { app, contas } = montar();

    const res = await chamar(app, metodo, caminho);

    expect(res.status).toBe(401);
    Object.values(contas).forEach((fn) => {
      expect(fn).not.toHaveBeenCalled();
    });
  });

  it.each(chamadas)('%s %s responde 403 para empresa', async (metodo, caminho) => {
    const { app, contas } = montar();

    const res = await chamar(app, metodo, caminho).set(
      'Authorization',
      bearer(TOKENS_TESTE.empresaA),
    );

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ erro: 'sem_permissao' });
    Object.values(contas).forEach((fn) => {
      expect(fn).not.toHaveBeenCalled();
    });
  });
});

describe('POST /api/admin/contas', () => {
  it('cria conta de empresa e devolve o link de definição de senha (201)', async () => {
    const { app, contas } = montar();

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: '  RH@A.test ', empresaId: 'emp-a' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      conta: CONTA_A,
      linkDefinicaoSenha: 'https://link.test/?mode=resetPassword&oobCode=x',
      validadeLinkHoras: 1,
      linkUsoUnico: true,
    });
    expect(contas.criarContaEmpresa).toHaveBeenCalledWith({
      email: 'rh@a.test',
      empresaId: 'emp-a',
    });
  });

  it('nunca cria admin: ignora papel enviado no corpo', async () => {
    const { app, contas } = montar();

    await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: 'rh@a.test', empresaId: 'emp-a', papel: 'admin' });

    expect(contas.criarContaEmpresa).toHaveBeenCalledWith({
      email: 'rh@a.test',
      empresaId: 'emp-a',
    });
  });

  it.each([
    [{}, ['email', 'empresaId']],
    [{ email: 'sem-arroba', empresaId: 'emp-a' }, ['email']],
    [{ email: 'rh@a.test', empresaId: 'com/barra' }, ['empresaId']],
    [{ email: 'rh@a.test', empresaId: '' }, ['empresaId']],
    [{ email: 42, empresaId: ['emp-a'] }, ['email', 'empresaId']],
  ])('responde 400 com dados inválidos (%j)', async (corpo, campos) => {
    const { app, contas } = montar();

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send(corpo);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ erro: 'dados_invalidos', campos });
    expect(contas.criarContaEmpresa).not.toHaveBeenCalled();
  });

  it('responde 409 quando o e-mail já está em uso', async () => {
    const contas = contasFalsas();
    contas.criarContaEmpresa.mockRejectedValue(new ErroContas('email_em_uso'));
    const { app } = montar(contas);

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: 'rh@a.test', empresaId: 'emp-a' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ erro: 'email_em_uso' });
  });

  it('responde 500 genérico, sem detalhes, em erro inesperado', async () => {
    const contas = contasFalsas();
    contas.criarContaEmpresa.mockRejectedValue(new Error('falha rh@a.test'));
    const { app } = montar(contas);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: 'rh@a.test', empresaId: 'emp-a' });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ erro: 'erro_interno' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('rh@a.test');
    log.mockRestore();
  });
});

describe('GET /api/admin/contas', () => {
  it('lista as contas de empresa, com filtro opcional por empresaId', async () => {
    const { app, contas } = montar();

    const res = await request(app)
      .get('/api/admin/contas?empresaId=emp-a')
      .set('Authorization', bearer(TOKENS_TESTE.admin));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ contas: [CONTA_A] });
    expect(contas.listarContasEmpresa).toHaveBeenCalledWith({ empresaId: 'emp-a' });
  });

  it('sem filtro lista todas', async () => {
    const { app, contas } = montar();

    await request(app).get('/api/admin/contas').set('Authorization', bearer(TOKENS_TESTE.admin));

    expect(contas.listarContasEmpresa).toHaveBeenCalledWith({});
  });
});

describe('PATCH /api/admin/contas/:uid', () => {
  it('desativa a conta', async () => {
    const { app, contas } = montar();

    const res = await request(app)
      .patch('/api/admin/contas/c-a')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ ativa: false });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ conta: { ...CONTA_A, ativa: false } });
    expect(contas.definirAtiva).toHaveBeenCalledWith('c-a', false);
  });

  it('responde 400 quando ativa não é booleano', async () => {
    const { app } = montar();

    const res = await request(app)
      .patch('/api/admin/contas/c-a')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ ativa: 'nao' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ erro: 'dados_invalidos', campos: ['ativa'] });
  });

  it('responde 404 para conta inexistente ou que não é de empresa', async () => {
    const contas = contasFalsas();
    contas.definirAtiva.mockRejectedValue(new ErroContas('conta_nao_encontrada'));
    const { app } = montar(contas);

    const res = await request(app)
      .patch('/api/admin/contas/uid-admin')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ ativa: false });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ erro: 'conta_nao_encontrada' });
  });
});

describe('POST /api/admin/contas/:uid/link-senha', () => {
  it('gera novo link de definição de senha', async () => {
    const { app, contas } = montar();

    const res = await request(app)
      .post('/api/admin/contas/c-a/link-senha')
      .set('Authorization', bearer(TOKENS_TESTE.admin));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      linkDefinicaoSenha: 'https://link.test/?oobCode=y',
      validadeLinkHoras: 1,
      linkUsoUnico: true,
    });
    expect(contas.gerarLinkDefinicaoSenha).toHaveBeenCalledWith('c-a');
  });
});

describe('respostas autenticadas sem cache e validações extras', () => {
  it.each([
    ['GET', '/api/auth/eu'],
    ['GET', '/api/admin/contas'],
    ['POST', '/api/admin/contas/c-a/link-senha'],
  ])('%s %s responde com Cache-Control: no-store', async (metodo, caminho) => {
    const { app } = montar();
    const agente = request(app);
    const req = metodo === 'GET' ? agente.get(caminho) : agente.post(caminho);

    const res = await req.set('Authorization', bearer(TOKENS_TESTE.admin));

    expect(res.status).toBeLessThan(300);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('recusa e-mail com mais de 254 caracteres sem chamar o serviço', async () => {
    const { app, contas } = montar();

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: `${'a'.repeat(250)}@x.test`, empresaId: 'emp-a' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ erro: 'dados_invalidos', campos: ['email'] });
    expect(contas.criarContaEmpresa).not.toHaveBeenCalled();
  });

  it('e-mail recusado pelo Firebase responde 400 dados_invalidos', async () => {
    const contas = contasFalsas();
    contas.criarContaEmpresa.mockRejectedValue(new ErroContas('email_invalido'));
    const { app } = montar(contas);

    const res = await request(app)
      .post('/api/admin/contas')
      .set('Authorization', bearer(TOKENS_TESTE.admin))
      .send({ email: 'rh@a.test', empresaId: 'emp-a' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ erro: 'dados_invalidos', campos: ['email'] });
  });
});

// Falha fechada (QA da Lupa): com o serviço real sobre um Auth falso com estado. Se o link falhar
// e o deleteUser também, a resposta é 500 e a conta nunca fica ativa com claims.
describe('POST /api/admin/contas: falha fechada com o serviço real de contas', () => {
  function comAuthFalso() {
    const falso = criarAuthContasFalso();
    const contas = criarServicoContasFirebase(() => falso.auth as never);
    const app = createApp({ verificador: criarVerificadorFalso(), contas });
    const enviar = () =>
      request(app)
        .post('/api/admin/contas')
        .set('Authorization', bearer(TOKENS_TESTE.admin))
        .send({ email: 'rh@a.test', empresaId: 'emp-a' });
    return { falso, enviar };
  }

  it('link e deleteUser falhando: 500 erro_interno, conta desativada e sem claims, log sem o e-mail', async () => {
    const { falso, enviar } = comAuthFalso();
    falso.falhar('generatePasswordResetLink');
    falso.falhar('deleteUser');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await enviar();

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ erro: 'erro_interno' });
    expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
    expect(falso.exposta).toBe(false);
    expect(JSON.stringify(log.mock.calls)).not.toContain('rh@a.test');
    log.mockRestore();
  });

  it('link falhando com o deleteUser funcionando: a conta não existe e nada ficou exposto', async () => {
    const { falso, enviar } = comAuthFalso();
    falso.falhar('generatePasswordResetLink');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await enviar();

    expect(res.status).toBe(500);
    expect(falso.usuarios.size).toBe(0);
    expect(falso.exposta).toBe(false);
    log.mockRestore();
  });
});
