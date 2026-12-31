import * as fs from 'node:fs';
import type { RelatorioDoProjeto } from './tipos';

vi.mock('node:fs', async (original) => {
  const real = await original<typeof import('node:fs')>();
  return { ...real, readFileSync: vi.fn(real.readFileSync), existsSync: vi.fn(real.existsSync) };
});

const { gerarPdfRelatorio } = await import('./pdf');

const RELATORIO: RelatorioDoProjeto = {
  empresa: { id: 'emp-a', nomeFantasia: 'Padaria Aurora' },
  projeto: {
    id: 'proj-a',
    nome: 'Clima',
    inicioColeta: '2026-03-01',
    fimColeta: '2026-03-31',
    status: 'encerrado',
    situacao: 'encerrado',
  },
  questionario: { id: 'q', versao: 'v1' },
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
        id: 'a',
        nome: 'Apoio',
        sentido: 'maior-melhor',
        pontuacao: 70,
        faixa: 'favoravel',
        respondentes: 5,
      },
    ],
    resumo: { favoravel: 1, intermediario: 0, risco: 0 },
  },
};

describe('S3. ativos do PDF memorizados no módulo', () => {
  it('não relê o logo nem procura a pasta de ativos a cada PDF', async () => {
    await gerarPdfRelatorio(RELATORIO);
    vi.mocked(fs.readFileSync).mockClear();
    vi.mocked(fs.existsSync).mockClear();

    await gerarPdfRelatorio(RELATORIO);

    const leiturasDoLogo = vi
      .mocked(fs.readFileSync)
      .mock.calls.filter(([caminho]) => String(caminho).includes('logo-voir.svg'));
    expect(leiturasDoLogo).toHaveLength(0);
    expect(fs.existsSync).not.toHaveBeenCalled();
  });
});
