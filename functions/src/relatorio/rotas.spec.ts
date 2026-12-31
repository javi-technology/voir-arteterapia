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

function projeto(
  empresaId: string,
  projetoId: string,
  nome: string,
  extra: Partial<ProjetoDoRelatorio['projeto']> = {},
  empresaAtiva = true,
): ProjetoDoRelatorio {
  return {
    empresa: { id: empresaId, nomeFantasia: `Empresa ${empresaId}` },
    empresaAtiva,
    projeto: {
      id: projetoId,
      nome,
      inicioColeta: '2026-03-01',
      fimColeta: '2026-03-31',
      status: 'encerrado',
      ...extra,
    },
  };
}

/** Banco em memória: projetos e respostas sempre sob a empresa dona. */
function criarFonte(): FonteRelatorio & { chamadas: string[] } {
  const projetos: Record<string, ProjetoDoRelatorio> = {
    'emp-a/proj-a': projeto('emp-a', 'proj-a', 'Clima 2026 A'),
    'emp-a/proj-pequeno': projeto('emp-a', 'proj-pequeno', 'Projeto pequeno'),
    'emp-b/proj-b': projeto('emp-b', 'proj-b', 'Clima 2026 B'),
    // Relógio dos testes: 2026-04-02.
    'emp-a/proj-em-coleta': projeto('emp-a', 'proj-em-coleta', 'Em coleta', {
      status: 'ativo',
      fimColeta: '2026-04-30',
    }),
    'emp-a/proj-prazo': projeto('emp-a', 'proj-prazo', 'Prazo vencido', { status: 'ativo' }),
    'emp-a/proj-coleta-pequena': projeto('emp-a', 'proj-coleta-pequena', 'Coleta pequena', {
      status: 'ativo',
      fimColeta: '2026-04-30',
    }),
    // Empresa encerrada (inativa): projeto que estaria em coleta fica "pausado" (#3).
    'emp-a/proj-pausado': projeto(
      'emp-a',
      'proj-pausado',
      'Pausado',
      { status: 'ativo', fimColeta: '2026-04-30' },
      false,
    ),
    'emp-a/proj-inativa-encerrado': projeto(
      'emp-a',
      'proj-inativa-encerrado',
      'Inativa encerrado',
      {},
      false,
    ),
    'emp-a/proj-agendado': projeto('emp-a', 'proj-agendado', 'Agendado', {
      status: 'ativo',
      inicioColeta: '2026-05-01',
      fimColeta: '2026-05-31',
    }),
  };
  const cinco = [{ a1: 4 }, { a1: 4 }, { a1: 3 }, { a1: 4 }, { a1: 4 }, { a1: 2 }];
  const respostas: Record<string, RespostasIndividuais[]> = {
    'emp-a/proj-a/v2': [{ a1: 4 }, { a1: 4 }, { a1: 3 }, { a1: 4 }, { a1: 4 }],
    'emp-a/proj-pequeno/v2': [{ a1: 1 }, { a1: 2 }],
    'emp-b/proj-b/v2': [{ a1: 0 }, { a1: 0 }, { a1: 0 }, { a1: 0 }, { a1: 0 }],
    'emp-a/proj-em-coleta/v2': cinco,
    'emp-a/proj-prazo/v2': cinco,
    'emp-a/proj-coleta-pequena/v2': [{ a1: 1 }, { a1: 2 }],
    'emp-a/proj-pausado/v2': cinco,
    'emp-a/proj-inativa-encerrado/v2': cinco,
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
        situacao: 'encerrado',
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
      motivo: 'limiar',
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

  it.each([ROTA_EMPRESA_A, `${ROTA_EMPRESA_A}/pdf`])(
    'empresa sem empresaId nas claims recebe 403 sem_empresa (%s)',
    async (rota) => {
      usuarios['token-sem-empresa'] = { uid: 'u-x', papel: 'empresa' };
      const { app, fonteRelatorio } = montar();

      const res = await request(app).get(rota).set('Authorization', 'Bearer token-sem-empresa');

      expect(res.status).toBe(403);
      expect(res.body).toEqual({ erro: 'sem_empresa' });
      expect(fonteRelatorio.chamadas).toEqual([]);
    },
  );

  it('empresa com empresaId que não é um segmento válido recebe 403 sem_empresa', async () => {
    usuarios['token-empresa-torta'] = { uid: 'u-y', papel: 'empresa', empresaId: 'emp-a/x' };
    const { app, fonteRelatorio } = montar();

    const res = await request(app)
      .get(ROTA_EMPRESA_A)
      .set('Authorization', 'Bearer token-empresa-torta');

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ erro: 'sem_empresa' });
    expect(fonteRelatorio.chamadas).toEqual([]);
  });
});

describe('IDs de rota do relatório (segmento único antes do Firestore)', () => {
  const invalidos = [
    'emp-a%2Fprojetos%2Fx',
    '%2E%2E',
    '.',
    '__x__',
    'a.b',
    'a%20b',
    'x'.repeat(129),
  ];

  it.each(invalidos)(
    'empresaId inválido (%s) na rota do admin responde 404 sem ler nada',
    async (id) => {
      const { app, fonteRelatorio } = montar();

      for (const sufixo of ['', '/pdf']) {
        const res = await request(app)
          .get(`/api/admin/empresas/${id}/projetos/proj-a/relatorio${sufixo}`)
          .set('Authorization', 'Bearer token-admin');

        expect(res.status).toBe(404);
        expect(res.headers['cache-control']).toContain('no-store');
      }
      expect(fonteRelatorio.chamadas).toEqual([]);
    },
  );

  it.each(invalidos)('projetoId inválido (%s) responde 404 sem ler nada', async (id) => {
    const { app, fonteRelatorio } = montar();

    for (const rota of [
      `/api/admin/empresas/emp-a/projetos/${id}/relatorio`,
      `/api/admin/empresas/emp-a/projetos/${id}/relatorio/pdf`,
      `/api/empresa/projetos/${id}/relatorio`,
      `/api/empresa/projetos/${id}/relatorio/pdf`,
    ]) {
      const res = await request(app)
        .get(rota)
        .set('Authorization', rota.includes('/admin/') ? 'Bearer token-admin' : 'Bearer token-a');

      expect(res.status).toBe(404);
    }
    expect(fonteRelatorio.chamadas).toEqual([]);
  });

  it('aceita IDs com letras, números, hífen e sublinhado', async () => {
    const { app, fonteRelatorio } = montar();

    await request(app)
      .get('/api/admin/empresas/Emp_9-z/projetos/P_1-x/relatorio')
      .set('Authorization', 'Bearer token-admin');

    expect(fonteRelatorio.chamadas).toEqual(['projeto:Emp_9-z/P_1-x']);
  });
});

describe('Cache-Control nas rotas do relatório', () => {
  const casos: [string, string | undefined][] = [
    [ROTA_ADMIN_A, undefined],
    [`${ROTA_ADMIN_A}/pdf`, undefined],
    [ROTA_EMPRESA_A, undefined],
    [`${ROTA_EMPRESA_A}/pdf`, undefined],
    [ROTA_ADMIN_A, 'token-a'],
    [ROTA_EMPRESA_A, 'token-admin'],
    [ROTA_EMPRESA_A, 'token-a'],
    [`${ROTA_EMPRESA_A}/pdf`, 'token-a'],
    ['/api/empresa/projetos/nao-existe/relatorio', 'token-a'],
    ['/api/empresa/projetos/proj-pequeno/relatorio/pdf', 'token-a'],
  ];

  it.each(casos)(
    '%s (token %s) responde com no-store, inclusive em 401, 403, 404 e 409',
    async (rota, token) => {
      const { app } = montar();

      const pedido = request(app).get(rota);
      const res = await (token ? pedido.set('Authorization', `Bearer ${token}`) : pedido);

      expect(res.headers['cache-control']).toContain('no-store');
    },
  );
});

describe('limiar de anonimato e textos livres (caminhos de borda)', () => {
  function montarCom(respostas: RespostasIndividuais[]) {
    const fonte = criarFonte();
    const fonteRelatorio: FonteRelatorio = {
      buscarProjeto: (empresaId, projetoId) => fonte.buscarProjeto(empresaId, projetoId),
      listarRespostas: () => Promise.resolve(respostas),
    };
    return createApp({
      verificador,
      fonteRelatorio,
      questionarioRelatorio: questionario,
      relogio: () => new Date('2026-04-02T15:00:00Z'),
    });
  }

  it.each([
    ['0 respostas (ou só de versões antigas, que a fonte não devolve)', 0],
    ['4 respostas', 4],
  ])('%s: bloqueado, só com a contagem, e sem PDF', async (_nome, total) => {
    const app = montarCom(Array.from({ length: total }, () => ({ a1: 4 })));

    const json = await request(app).get(ROTA_EMPRESA_A).set('Authorization', 'Bearer token-a');
    const pdf = await request(app)
      .get(`${ROTA_EMPRESA_A}/pdf`)
      .set('Authorization', 'Bearer token-a');

    expect((json.body as { resultado: unknown }).resultado).toEqual({
      status: 'bloqueado',
      totalRespondentes: total,
      limiarMinimo: 5,
      motivo: 'limiar',
    });
    expect(pdf.status).toBe(409);
  });

  it('pede à fonte só as respostas da versão atual do questionário', async () => {
    const { app, fonteRelatorio } = montar();

    await request(app).get(ROTA_EMPRESA_A).set('Authorization', 'Bearer token-a');

    expect(fonteRelatorio.chamadas).toContain('respostas:emp-a/proj-a/v2');
    expect(fonteRelatorio.chamadas.filter((c) => c.startsWith('respostas:'))).toHaveLength(1);
  });

  it('não devolve textos livres nem campos desconhecidos das respostas', async () => {
    const segredo = 'texto livre que identifica alguém';
    const app = montarCom(
      Array.from({ length: 5 }, () => ({ a1: 3, comentario: segredo, a2: segredo })),
    );

    const res = await request(app).get(ROTA_EMPRESA_A).set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain(segredo);
    expect(JSON.stringify(res.body)).not.toContain('comentario');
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

describe('ataque de diferença (decidido pelo Vinicius): a empresa só vê o relatório com o projeto encerrado', () => {
  const EM_COLETA = '/api/empresa/projetos/proj-em-coleta/relatorio';

  it('projeto em coleta, mesmo acima do limiar: a empresa recebe bloqueado coleta_em_andamento, só com a contagem', async () => {
    const { app } = montar();

    const res = await request(app).get(EM_COLETA).set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(200);
    const corpo = res.body as { resultado: unknown; projeto: { situacao: string } };
    expect(corpo.resultado).toEqual({
      status: 'bloqueado',
      motivo: 'coleta_em_andamento',
      totalRespondentes: 6,
      limiarMinimo: 5,
    });
    expect(corpo.projeto.situacao).toBe('em-coleta');
  });

  it('projeto em coleta: a empresa não baixa PDF (409)', async () => {
    const { app } = montar();

    const res = await request(app).get(`${EM_COLETA}/pdf`).set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ erro: 'relatorio_bloqueado' });
  });

  it('o admin continua vendo o parcial do projeto em coleta', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/admin/empresas/emp-a/projetos/proj-em-coleta/relatorio')
      .set('Authorization', 'Bearer token-admin');

    expect((res.body as { resultado: { status: string } }).resultado.status).toBe('liberado');
  });

  it('projeto ativo com o prazo vencido conta como encerrado pela situação da #3 e libera para a empresa', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/empresa/projetos/proj-prazo/relatorio')
      .set('Authorization', 'Bearer token-a');

    const corpo = res.body as { resultado: { status: string }; projeto: { situacao: string } };
    expect(corpo.resultado.status).toBe('liberado');
    expect(corpo.projeto.situacao).toBe('encerrado');
  });
});

describe('rodada 1 do Prumo', () => {
  it.each([
    [ROTA_ADMIN_A, 'token-admin'],
    [`${ROTA_ADMIN_A}/pdf`, 'token-admin'],
    [`${ROTA_EMPRESA_A}/pdf`, 'token-a'],
    [ROTA_EMPRESA_A, undefined],
    ['/api/empresa/projetos/nao-existe/relatorio', 'token-a'],
    ['/api/empresa/projetos/proj-pequeno/relatorio/pdf', 'token-a'],
  ])('I1. %s (token %s) responde com X-Content-Type-Options: nosniff', async (rota, token) => {
    const { app } = montar();

    const pedido = request(app).get(rota);
    const res = await (token ? pedido.set('Authorization', `Bearer ${token}`) : pedido);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it.each([
    ['em coleta com menos de 5 respostas', 'proj-coleta-pequena', 2],
    ['agendado, sem respostas', 'proj-agendado', 0],
  ])(
    'I2. empresa em projeto %s recebe coleta_em_andamento (não limiar) e PDF 409',
    async (_nome, projetoId, total) => {
      const { app } = montar();
      const rota = `/api/empresa/projetos/${projetoId}/relatorio`;

      const json = await request(app).get(rota).set('Authorization', 'Bearer token-a');
      const pdf = await request(app).get(`${rota}/pdf`).set('Authorization', 'Bearer token-a');

      expect((json.body as { resultado: unknown }).resultado).toEqual({
        status: 'bloqueado',
        motivo: 'coleta_em_andamento',
        totalRespondentes: total,
        limiarMinimo: 5,
      });
      expect(pdf.status).toBe(409);
    },
  );

  it('I2. admin no projeto em coleta com menos de 5 respostas continua vendo o motivo limiar', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/admin/empresas/emp-a/projetos/proj-coleta-pequena/relatorio')
      .set('Authorization', 'Bearer token-admin');

    expect((res.body as { resultado: { motivo: string } }).resultado.motivo).toBe('limiar');
  });

  it('S5. empresa com projeto encerrado e menos de 5 respostas continua com motivo limiar', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/empresa/projetos/proj-pequeno/relatorio')
      .set('Authorization', 'Bearer token-a');

    expect((res.body as { resultado: { motivo: string } }).resultado.motivo).toBe('limiar');
  });
});

describe('projeto pausado (empresa encerrada, situação da #3)', () => {
  const PAUSADO = '/api/empresa/projetos/proj-pausado/relatorio';

  it('empresa vê o pausado bloqueado com motivo coleta_pausada, só com a contagem', async () => {
    const { app } = montar();

    const res = await request(app).get(PAUSADO).set('Authorization', 'Bearer token-a');

    const corpo = res.body as { resultado: unknown; projeto: { situacao: string } };
    expect(corpo.projeto.situacao).toBe('pausado');
    expect(corpo.resultado).toEqual({
      status: 'bloqueado',
      motivo: 'coleta_pausada',
      totalRespondentes: 6,
      limiarMinimo: 5,
    });
  });

  it('empresa não baixa o PDF do pausado (409)', async () => {
    const { app } = montar();

    const res = await request(app).get(`${PAUSADO}/pdf`).set('Authorization', 'Bearer token-a');

    expect(res.status).toBe(409);
  });

  it('admin continua vendo o parcial do pausado', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/admin/empresas/emp-a/projetos/proj-pausado/relatorio')
      .set('Authorization', 'Bearer token-admin');

    const corpo = res.body as { resultado: { status: string }; projeto: { situacao: string } };
    expect(corpo.projeto.situacao).toBe('pausado');
    expect(corpo.resultado.status).toBe('liberado');
  });

  it('empresa inativa com projeto encerrado continua lendo o relatório (só leitura)', async () => {
    const { app } = montar();

    const res = await request(app)
      .get('/api/empresa/projetos/proj-inativa-encerrado/relatorio')
      .set('Authorization', 'Bearer token-a');

    const corpo = res.body as { resultado: { status: string }; projeto: { situacao: string } };
    expect(corpo.projeto.situacao).toBe('encerrado');
    expect(corpo.resultado.status).toBe('liberado');
    expect(JSON.stringify(corpo)).not.toContain('empresaAtiva');
  });
});
