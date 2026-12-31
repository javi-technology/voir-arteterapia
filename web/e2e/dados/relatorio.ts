import type {
  Faixa,
  RelatorioDoProjeto,
  ResultadoDimensao,
} from '../../src/app/features/sistema/relatorio/relatorio.tipos';

/** Relatório fictício (dados inventados) para os testes no navegador e os prints da QA. */
const d = (
  id: string,
  nome: string,
  sentido: 'maior-melhor' | 'maior-pior',
  pontuacao: number | null,
  faixa: Faixa | null,
  respondentes = 23,
): ResultadoDimensao => ({ id, nome, sentido, pontuacao, faixa, respondentes });
const dimensoes: ResultadoDimensao[] = [
  d('ritmo', 'Ritmo de trabalho', 'maior-pior', 71.2, 'risco'),
  d('emocionais', 'Exigências emocionais', 'maior-pior', 58.4, 'intermediario'),
  d('influencia', 'Influência no trabalho', 'maior-melhor', 46.9, 'intermediario'),
  d('desenvolvimento', 'Possibilidades de desenvolvimento', 'maior-melhor', 74.5, 'favoravel'),
  d('sentido', 'Sentido do trabalho', 'maior-melhor', 82.6, 'favoravel'),
  d('reconhecimento', 'Reconhecimento', 'maior-melhor', 31.8, 'risco'),
  d('apoio-chefia', 'Apoio da chefia', 'maior-melhor', 68.0, 'favoravel'),
  d('apoio-colegas', 'Apoio dos colegas', 'maior-melhor', 77.3, 'favoravel'),
  d('confianca', 'Confiança na gestão', 'maior-melhor', 52.7, 'intermediario'),
  d('justica', 'Justiça e respeito', 'maior-melhor', 49.1, 'intermediario'),
  d('inseguranca', 'Insegurança no emprego', 'maior-pior', 36.4, 'intermediario'),
  d('conflito', 'Conflito trabalho-família', 'maior-pior', 69.9, 'risco'),
  d('satisfacao', 'Satisfação no trabalho', 'maior-melhor', 61.5, 'intermediario'),
  d('estresse', 'Estresse', 'maior-pior', 44.0, 'intermediario'),
  d('burnout', 'Esgotamento', 'maior-pior', 28.2, 'favoravel'),
  d('assedio', 'Comportamentos ofensivos', 'maior-pior', null, null, 3),
];
const resumo = { favoravel: 0, intermediario: 0, risco: 0 };
for (const x of dimensoes) if (x.faixa) resumo[x.faixa]++;
export const RELATORIO_LIBERADO: RelatorioDoProjeto = {
  empresa: { id: 'emp-a', nomeFantasia: 'Padaria Aurora Ltda.' },
  projeto: {
    id: 'proj-a',
    nome: 'Clima e saúde emocional 2026',
    inicioColeta: '2026-03-02',
    fimColeta: '2026-03-27',
    status: 'encerrado',
    situacao: 'encerrado',
  },
  questionario: { id: 'copsoq-ii-placeholder', versao: 'placeholder-1' },
  configuracao: {
    limiarMinimoRespondentes: 5,
    faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
    rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
  },
  geradoEm: '2026-04-02T15:00:00.000Z',
  resultado: { status: 'liberado', totalRespondentes: 23, dimensoes, resumo },
};

export const RELATORIO_BLOQUEADO: RelatorioDoProjeto = {
  ...RELATORIO_LIBERADO,
  projeto: {
    ...RELATORIO_LIBERADO.projeto,
    status: 'ativo',
    situacao: 'em-coleta',
    fimColeta: '2026-04-30',
  },
  resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 3, limiarMinimo: 5 },
};

/** Decidido pelo Vinicius: durante a coleta a empresa vê só a contagem, mesmo acima do limiar. */
export const RELATORIO_EM_COLETA: RelatorioDoProjeto = {
  ...RELATORIO_BLOQUEADO,
  resultado: {
    status: 'bloqueado',
    motivo: 'coleta_em_andamento',
    totalRespondentes: 12,
    limiarMinimo: 5,
  },
};
