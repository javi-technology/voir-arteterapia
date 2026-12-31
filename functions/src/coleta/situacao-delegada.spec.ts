import type { SituacaoProjeto } from '../dominio/situacao-projeto';
import type { ProjetoColeta } from './situacao';

// A coleta não recalcula datas: usa a situação derivada do projeto (#3). Aqui a função da #3 é
// trocada por um falso para provar que é ela quem decide.
const situacaoFalsa = vi.hoisted(() => {
  const estado: { valor: SituacaoProjeto; contextos: unknown[] } = {
    valor: 'em-coleta',
    contextos: [],
  };
  return estado;
});
vi.mock('../dominio/situacao-projeto', async (original) => ({
  ...(await original<typeof import('../dominio/situacao-projeto')>()),
  situacaoProjeto: (_projeto: unknown, _agora: unknown, contexto: unknown) => {
    situacaoFalsa.contextos.push(contexto);
    return {
      situacao: situacaoFalsa.valor,
      motivoEncerramento: situacaoFalsa.valor === 'encerrado' ? 'prazo' : null,
    };
  },
}));

const { situacaoColeta, motivoParaNaoAbrir, aceitaResposta } = await import('./situacao');

const projeto: ProjetoColeta = {
  nome: 'P',
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
  status: 'ativo',
  coleta: { token: 't', aberta: true },
};
const DENTRO_DAS_DATAS = new Date('2027-03-10T15:00:00Z');

describe('situacaoColeta usa situacaoProjeto (functions/src/dominio/situacao-projeto.ts)', () => {
  it.each([
    ['em-coleta', 'aberta'],
    ['agendado', 'nao_iniciada'],
    ['encerrado', 'encerrada'],
  ] as const)('situação do projeto %s → coleta %s', (doProjeto, esperada) => {
    situacaoFalsa.valor = doProjeto;

    expect(situacaoColeta(projeto, true, DENTRO_DAS_DATAS)).toBe(esperada);
  });

  it('em-coleta com o link fechado continua fechada (precisa dos dois)', () => {
    situacaoFalsa.valor = 'em-coleta';

    const fechado = { ...projeto, coleta: { token: 't', aberta: false } };
    expect(situacaoColeta(fechado, true, DENTRO_DAS_DATAS)).toBe('fechada');
  });

  it('pausado (empresa encerrada, #3) vira empresa_inativa, nunca aberta', () => {
    situacaoFalsa.valor = 'pausado';

    expect(situacaoColeta(projeto, true, DENTRO_DAS_DATAS)).toBe('empresa_inativa');
    expect(aceitaResposta(projeto, { ativa: true }, 't', DENTRO_DAS_DATAS)).toBe(false);
    expect(motivoParaNaoAbrir(projeto, { ativa: true }, DENTRO_DAS_DATAS)).toBe('empresa_inativa');
  });

  it('repassa empresaAtiva para situacaoProjeto', () => {
    situacaoFalsa.valor = 'em-coleta';
    situacaoFalsa.contextos = [];

    situacaoColeta(projeto, false, DENTRO_DAS_DATAS);
    motivoParaNaoAbrir(projeto, { ativa: true }, DENTRO_DAS_DATAS);

    expect(situacaoFalsa.contextos).toEqual([{ empresaAtiva: false }, { empresaAtiva: true }]);
  });
});
