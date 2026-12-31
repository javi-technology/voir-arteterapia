import request from 'supertest';
import { createApp } from '../app';
import type { VerificadorToken } from '../auth/tipos';
import type { DefinicaoQuestionario } from './modelo';
import type { FonteRelatorio } from './fonte';

vi.mock('./pdf', async (original) => ({
  ...(await original<typeof import('./pdf')>()),
  gerarPdfRelatorio: () => Promise.reject(new Error('falha interna ao desenhar')),
}));

const verificador: VerificadorToken = {
  verificar: () => Promise.resolve({ uid: 'u-admin', papel: 'admin' }),
};

const questionario: DefinicaoQuestionario = {
  id: 'q',
  versao: 'v1',
  escalas: { cinco: { valores: [0, 1, 2, 3, 4], rotulos: ['0', '1', '2', '3', '4'] } },
  dimensoes: [
    {
      id: 'apoio',
      nome: 'Apoio',
      sentido: 'maior-melhor',
      escala: 'cinco',
      itens: [{ id: 'a1', texto: 'A1' }],
    },
  ],
};

const fonteRelatorio: FonteRelatorio = {
  buscarProjeto: () =>
    Promise.resolve({
      empresa: { id: 'emp-a', nomeFantasia: 'Empresa A' },
      empresaAtiva: true,
      projeto: {
        id: 'proj-a',
        nome: 'Clima',
        inicioColeta: '2026-03-01',
        fimColeta: '2026-03-31',
        status: 'encerrado',
      },
    }),
  listarRespostas: () => Promise.resolve(Array.from({ length: 5 }, () => ({ a1: 3 }))),
};

describe('falha interna na geração do PDF', () => {
  it('S5. responde 500 com no-store e nosniff, sem pendurar a resposta', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({
      verificador,
      fonteRelatorio,
      questionarioRelatorio: questionario,
      relogio: () => new Date('2026-04-02T15:00:00Z'),
    });

    const res = await request(app)
      .get('/api/admin/empresas/emp-a/projetos/proj-a/relatorio/pdf')
      .set('Authorization', 'Bearer x')
      .timeout(5000);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ erro: 'erro_interno' });
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    erro.mockRestore();
  });
});
