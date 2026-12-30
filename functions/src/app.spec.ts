import request from 'supertest';
import { createApp } from './app';

describe('api (Express)', () => {
  const app = createApp();

  it('GET /api/health responde 200 com { ok: true } (caminho via rewrite do Hosting)', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('GET /health responde 200 com { ok: true } (URL direta da função)', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('rota desconhecida responde 404 em JSON', async () => {
    const res = await request(app).get('/api/nao-existe');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, error: 'not_found' });
  });

  it('não expõe o cabeçalho X-Powered-By', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('JSON malformado responde 400 em JSON, sem detalhes do erro', async () => {
    const res = await request(app)
      .post('/api/admin/contas')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ erro: 'requisicao_invalida' });
  });
});
