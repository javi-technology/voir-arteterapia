import express, { type Express } from 'express';
import request from 'supertest';
import {
  exigirAcessoEmpresa,
  exigirAutenticacao,
  exigirPapel,
  podeAcessarEmpresa,
} from './middlewares';
import type { UsuarioAutenticado, VerificadorToken } from './tipos';

const ADMIN: UsuarioAutenticado = { uid: 'u-admin', papel: 'admin' };
const EMPRESA_A: UsuarioAutenticado = { uid: 'u-a', papel: 'empresa', empresaId: 'emp-a' };
const EMPRESA_B: UsuarioAutenticado = { uid: 'u-b', papel: 'empresa', empresaId: 'emp-b' };

const TOKENS: Record<string, UsuarioAutenticado> = {
  'token-admin': ADMIN,
  'token-a': EMPRESA_A,
  'token-b': EMPRESA_B,
};

const verificador: VerificadorToken = {
  verificar: (token) => {
    const usuario = TOKENS[token];
    return usuario ? Promise.resolve(usuario) : Promise.reject(new Error('token inválido'));
  },
};

function appDeTeste(): Express {
  const app = express();
  const autenticar = exigirAutenticacao(verificador);
  app.get('/eu', autenticar, (req, res) => {
    res.json(req.usuario);
  });
  app.get('/so-admin', autenticar, exigirPapel('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/so-empresa', autenticar, exigirPapel('empresa'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get(
    '/empresas/:empresaId',
    autenticar,
    exigirAcessoEmpresa((req) => req.params['empresaId']),
    (req, res) => {
      res.json({ empresaId: req.params['empresaId'] });
    },
  );
  return app;
}

describe('exigirAutenticacao', () => {
  const app = appDeTeste();

  it('responde 401 sem o cabeçalho Authorization', async () => {
    const res = await request(app).get('/eu');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ erro: 'nao_autenticado' });
  });

  it.each(['token-admin', 'Basic token-admin', 'Bearer', 'Bearer '])(
    'responde 401 com Authorization malformado (%s)',
    async (valor) => {
      const res = await request(app).get('/eu').set('Authorization', valor);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ erro: 'nao_autenticado' });
    },
  );

  it('responde 401 com token inválido, expirado ou revogado', async () => {
    const res = await request(app).get('/eu').set('Authorization', 'Bearer token-falso');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ erro: 'token_invalido' });
  });

  it('preenche req.usuario com o usuário verificado', async () => {
    const res = await request(app).get('/eu').set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(EMPRESA_A);
  });
});

describe('exigirPapel', () => {
  const app = appDeTeste();

  it('deixa o admin passar em rota de admin', async () => {
    const res = await request(app).get('/so-admin').set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(200);
  });

  it('responde 403 para empresa em rota de admin', async () => {
    const res = await request(app).get('/so-admin').set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ erro: 'sem_permissao' });
  });

  it('responde 403 para admin em rota exclusiva de empresa', async () => {
    const res = await request(app).get('/so-empresa').set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(403);
  });

  it('responde 401 se usado sem exigirAutenticacao antes', async () => {
    const solto = express();
    solto.get('/x', exigirPapel('admin'), (_req, res) => {
      res.json({ ok: true });
    });

    const res = await request(solto).get('/x');

    expect(res.status).toBe(401);
  });
});

describe('exigirAcessoEmpresa (isolamento entre empresas)', () => {
  const app = appDeTeste();

  it('deixa a empresa A acessar os próprios dados', async () => {
    const res = await request(app).get('/empresas/emp-a').set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ empresaId: 'emp-a' });
  });

  it('responde 403 quando a empresa A tenta acessar a empresa B', async () => {
    const res = await request(app).get('/empresas/emp-b').set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ erro: 'sem_permissao' });
  });

  it('responde 403 quando a empresa B tenta acessar a empresa A', async () => {
    const res = await request(app).get('/empresas/emp-a').set('Authorization', 'Bearer token-b');

    expect(res.status).toBe(403);
  });

  it('deixa o admin acessar qualquer empresa', async () => {
    for (const id of ['emp-a', 'emp-b']) {
      const res = await request(app)
        .get(`/empresas/${id}`)
        .set('Authorization', 'Bearer token-admin');

      expect(res.status).toBe(200);
    }
  });

  it('responde 401 sem token', async () => {
    const res = await request(app).get('/empresas/emp-a');

    expect(res.status).toBe(401);
  });

  it('responde 403 para empresa sem empresaId nas claims', async () => {
    const solto = express();
    solto.use((req, _res, next) => {
      req.usuario = { uid: 'u-x', papel: 'empresa' };
      next();
    });
    solto.get(
      '/empresas/:empresaId',
      exigirAcessoEmpresa((req) => req.params['empresaId']),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    const res = await request(solto).get('/empresas/undefined');

    expect(res.status).toBe(403);
  });

  it('responde 403 quando a rota não traz empresaId', async () => {
    const solto = express();
    solto.use((req, _res, next) => {
      req.usuario = EMPRESA_A;
      next();
    });
    solto.get(
      '/x',
      exigirAcessoEmpresa(() => undefined),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    const res = await request(solto).get('/x');

    expect(res.status).toBe(403);
  });
});

describe('podeAcessarEmpresa (defesa em profundidade)', () => {
  it('papel desconhecido com empresaId igual não acessa', () => {
    const estranho = {
      uid: 'x',
      papel: 'auditor',
      empresaId: 'emp-a',
    } as unknown as UsuarioAutenticado;

    expect(podeAcessarEmpresa(estranho, 'emp-a')).toBe(false);
  });
});
