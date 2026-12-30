import request from 'supertest';
import { createApp } from '../app';
import type { UsuarioAutenticado, VerificadorToken } from '../auth/tipos';
import type { DefinicaoQuestionario } from './modelo';
import type { FonteRelatorio, ProjetoDoRelatorio } from './fonte';
import type { RespostasIndividuais } from './tipos';

const usuarios: Record<string, UsuarioAutenticado> = {
  'token-admin': { uid: 'u-admin', papel: 'admin' },
  'token-a': { uid: 'u-a', papel: 'empresa', empresaId: 'emp-a' },
  'token-b': { uid: 'u-b', papel: 'empresa', empresaId: 'emp-b' },
};

const verificador: VerificadorToken = {
  verificar: (token) => {
    const usuario = usuarios[token];
    return usuario ? Promise.resolve(usuario) : Promise.reject(new Error('token inválido'));
  },
};

const questionario: DefinicaoQuestionario = {
  id: 'q-teste',
  versao: 'v2',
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

function projeto(empresaId: string, projetoId: string, nome: string): ProjetoDoRelatorio {
  return {
    empresa: { id: empresaId, nomeFantasia: `Empresa ${empresaId}` },
    projeto: {
      id: projetoId,
      nome,
      inicioColeta: '2026-03-01',
      fimColeta: '2026-03-31',
      status: 'encerrado',
    },
  };
}

/** Banco em memória: projetos e respostas sempre sob a empresa dona. */
function criarFonte(): FonteRelatorio & { chamadas: string[] } {
  const projetos: Record<string, ProjetoDoRelatorio> = {
    'emp-a/proj-a': projeto('emp-a', 'proj-a', 'Clima 2026 A'),
    'emp-a/proj-pequeno': projeto('emp-a', 'proj-pequeno', 'Projeto pequeno'),
    'emp-b/proj-b': projeto('emp-b', 'proj-b', 'Clima 2026 B'),
  };
  const respostas: Record<string, RespostasIndividuais[]> = {
    'emp-a/proj-a/v2': [{ a1: 4 }, { a1: 4 }, { a1: 3 }, { a1: 4 }, { a1: 4 }],
    'emp-a/proj-pequeno/v2': [{ a1: 1 }, { a1: 2 }],
    'emp-b/proj-b/v2': [{ a1: 0 }, { a1: 0 }, { a1: 0 }, { a1: 0 }, { a1: 0 }],
  };
  const chamadas: string[] = [];
  return {
    chamadas,
    buscarProjeto: (empresaId, projetoId) => {
      chamadas.push(`projeto:${empresaId}/${projetoId}`);
      return Promise.resolve(projetos[`${empresaId}/${projetoId}`] ?? null);
    },
    listarRespostas: (empresaId, projetoId, versao) => {
      chamadas.push(`respostas:${empresaId}/${projetoId}/${versao}`);
      return Promise.resolve(respostas[`${empresaId}/${projetoId}/${versao}`] ?? []);
    },
  };
}

function montar() {
  const fonteRelatorio = criarFonte();
  const app = createApp({
    verificador,
    fonteRelatorio,
    questionarioRelatorio: questionario,
    relogio: () => new Date('2026-04-02T15:00:00Z'),
  });
  return { app, fonteRelatorio };
}

const ROTA_ADMIN_A = '/api/admin/empresas/emp-a/projetos/proj-a/relatorio';
const ROTA_EMPRESA_A = '/api/empresa/projetos/proj-a/relatorio';

describe('GET relatório (JSON)', () => {
  it('admin vê o relatório liberado do projeto de qualquer empresa', async () => {
    const { app } = montar();

    const res = await request(app).get(ROTA_ADMIN_A).set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toEqual({
      empresa: { id: 'emp-a', nomeFantasia: 'Empresa emp-a' },
      projeto: {
        id: 'proj-a',
        nome: 'Clima 2026 A',
        inicioColeta: '2026-03-01',
        fimColeta: '2026-03-31',
        status: 'encerrado',
      },
      questionario: { id: 'q-teste', versao: 'v2' },
      configuracao: {
        limiarMinimoRespondentes: 5,
        faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
        rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
      },
      geradoEm: '2026-04-02T15:00:00.000Z',
      resultado: {
        status: 'liberado',
        totalRespondentes: 5,
        dimensoes: [
          {
            id: 'apoio',
            nome: 'Apoio',
            sentido: 'maior-melhor',
            pontuacao: 95,
            faixa: 'favoravel',
            respondentes: 5,
          },
        ],
        resumo: { favoravel: 1, intermediario: 0, risco: 0 },
      },
    });
  });

  it('empresa vê o relatório do próprio projeto pela rota da empresa', async () => {
    const { app, fonteRelatorio } = montar();

    const res = await request(app).get(ROTA_EMPRESA_A).set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect((res.body as { projeto: { nome: string } }).projeto.nome).toBe('Clima 2026 A');
    expect(fonteRelatorio.chamadas).toContain('respostas:emp-a/proj-a/v2');
  });

  it('abaixo do limiar responde bloqueado, só com a contagem', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/empresa/projetos/proj-pequeno/relatorio')
      .set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect((res.body as { resultado: unknown }).resultado).toEqual({
      status: 'bloqueado',
      totalRespondentes: 2,
      limiarMinimo: 5,
    });
  });

  it('projeto inexistente responde 404', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/admin/empresas/emp-a/projetos/nao-existe/relatorio')
      .set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ erro: 'projeto_nao_encontrado' });
  });
});

describe('isolamento entre empresas e papéis (relatório)', () => {
  const rotas = [ROTA_ADMIN_A, `${ROTA_ADMIN_A}/pdf`, ROTA_EMPRESA_A, `${ROTA_EMPRESA_A}/pdf`];

  it.each(rotas)('%s sem token responde 401', async (rota) => {
    const { app } = montar();

    const res = await request(app).get(rota);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ erro: expect.any(String) as string });
  });

  it.each(rotas)('%s com token inválido responde 401', async (rota) => {
    const { app } = montar();

    const res = await request(app).get(rota).set('Authorization', 'Bearer forjado');

    expect(res.status).toBe(401);
  });

  it.each([ROTA_ADMIN_A, `${ROTA_ADMIN_A}/pdf`])(
    '%s com token de empresa (mesmo a dona) responde 403',
    async (rota) => {
      const { app, fonteRelatorio } = montar();

      const res = await request(app).get(rota).set('Authorization', 'Bearer token-a');

      expect(res.status).toBe(403);
      expect(fonteRelatorio.chamadas).toEqual([]);
    },
  );

  it.each([ROTA_EMPRESA_A, `${ROTA_EMPRESA_A}/pdf`])(
    '%s com token de admin responde 403 (papel errado)',
    async (rota) => {
      const { app } = montar();

      const res = await request(app).get(rota).set('Authorization', 'Bearer token-admin');

      expect(res.status).toBe(403);
    },
  );

  it.each(['/api/empresa/projetos/proj-b/relatorio', '/api/empresa/projetos/proj-b/relatorio/pdf'])(
    'empresa A pedindo o projeto da empresa B (%s) recebe 404 e nada de B é lido',
    async (rota) => {
      const { app, fonteRelatorio } = montar();

      const res = await request(app).get(rota).set('Authorization', 'Bearer token-a');

      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain('Clima 2026 B');
      expect(fonteRelatorio.chamadas).toEqual(['projeto:emp-a/proj-b']);
    },
  );

  it('empresa sem empresaId nas claims recebe 403', async () => {
    usuarios['token-sem-empresa'] = { uid: 'u-x', papel: 'empresa' };
    const { app, fonteRelatorio } = montar();

    const res = await request(app)
      .get(ROTA_EMPRESA_A)
      .set('Authorization', 'Bearer token-sem-empresa');

    expect(res.status).toBe(403);
    expect(fonteRelatorio.chamadas).toEqual([]);
  });
});

describe('GET relatório em PDF', () => {
  it('admin baixa o PDF como anexo, sem cache compartilhado', async () => {
    const { app } = montar();

    const res = await request(app)
      .get(`${ROTA_ADMIN_A}/pdf`)
      .set('Authorization', 'Bearer token-admin')
      .buffer(true)
      .parse((resposta, fim) => {
        const partes: Buffer[] = [];
        resposta.on('data', (parte: Buffer) => partes.push(parte));
        resposta.on('end', () => {
          fim(null, Buffer.concat(partes));
        });
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="relatorio-copsoq-empresa-emp-a-clima-2026-a-2026-04-02.pdf"',
    );
    const pdf = res.body as Buffer;
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('empresa baixa o PDF do próprio projeto', async () => {
    const { app } = montar();

    const res = await request(app)
      .get(`${ROTA_EMPRESA_A}/pdf`)
      .set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
  });

  it('relatório bloqueado não gera PDF (409)', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/empresa/projetos/proj-pequeno/relatorio/pdf')
      .set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ erro: 'relatorio_bloqueado' });
  });
});
