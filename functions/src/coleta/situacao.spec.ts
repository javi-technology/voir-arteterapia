import { diaEmSaoPaulo, motivoParaNaoAbrir, situacaoColeta, type ProjetoColeta } from './situacao';

const projeto = (extra: Partial<ProjetoColeta> = {}): ProjetoColeta => ({
  nome: 'Projeto',
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
  status: 'ativo',
  coleta: { token: 't', aberta: true },
  ...extra,
});

/** Instante em America/Sao_Paulo (UTC-3, sem horário de verão desde 2019). */
const em = (local: string) => new Date(`${local}-03:00`);

describe('diaEmSaoPaulo', () => {
  it('converte o instante para o dia civil de America/Sao_Paulo', () => {
    expect(diaEmSaoPaulo(new Date('2027-03-10T12:00:00Z'))).toBe('2027-03-10');
  });

  it('antes das 03:00 UTC ainda é o dia anterior em São Paulo', () => {
    expect(diaEmSaoPaulo(new Date('2027-03-10T02:59:59Z'))).toBe('2027-03-09');
    expect(diaEmSaoPaulo(new Date('2027-03-10T03:00:00Z'))).toBe('2027-03-10');
  });
});

describe('situacaoColeta', () => {
  const ativa = true;

  it('aberta dentro do período, com link aberto, projeto ativo e empresa ativa', () => {
    expect(situacaoColeta(projeto(), ativa, em('2027-03-10T10:00:00'))).toBe('aberta');
  });

  it('o início vale a partir de 00:00 do dia em São Paulo', () => {
    expect(situacaoColeta(projeto(), ativa, em('2027-02-28T23:59:59'))).toBe('nao_iniciada');
    expect(situacaoColeta(projeto(), ativa, em('2027-03-01T00:00:00'))).toBe('aberta');
  });

  it('o fim é inclusivo até 23:59:59 do dia em São Paulo', () => {
    expect(situacaoColeta(projeto(), ativa, em('2027-03-31T23:59:59'))).toBe('aberta');
    expect(situacaoColeta(projeto(), ativa, em('2027-04-01T00:00:00'))).toBe('encerrada');
  });

  it('sem link gerado', () => {
    const semColeta = projeto();
    delete semColeta.coleta;
    expect(situacaoColeta(semColeta, ativa, em('2027-03-10T10:00:00'))).toBe('sem_link');
  });

  it('fechada manualmente pelo admin', () => {
    const p = projeto({ coleta: { token: 't', aberta: false } });
    expect(situacaoColeta(p, ativa, em('2027-03-10T10:00:00'))).toBe('fechada');
  });

  it('encerrada quando o projeto está encerrado, mesmo dentro do período', () => {
    const p = projeto({ status: 'encerrado' });
    expect(situacaoColeta(p, ativa, em('2027-03-10T10:00:00'))).toBe('encerrada');
  });

  it('empresa inativa não recebe respostas (PENDENTE de confirmação)', () => {
    expect(situacaoColeta(projeto(), false, em('2027-03-10T10:00:00'))).toBe('empresa_inativa');
  });

  it('empresa inativa com projeto encerrado (pela equipe ou por prazo): encerrada, como na #3', () => {
    const encerrado = projeto({ status: 'encerrado' });

    expect(situacaoColeta(encerrado, false, em('2027-03-10T10:00:00'))).toBe('encerrada');
    expect(situacaoColeta(projeto(), false, em('2027-04-02T10:00:00'))).toBe('encerrada');
    expect(situacaoColeta(projeto(), false, em('2027-03-10T10:00:00'))).toBe('empresa_inativa');
    expect(situacaoColeta(projeto(), false, em('2027-02-20T10:00:00'))).toBe('empresa_inativa');
  });
});

describe('motivoParaNaoAbrir (Prumo r2, I2)', () => {
  const inativa = { ativa: false };
  const ativa = { ativa: true };

  it('encerrado vence empresa_inativa (pela equipe ou por prazo), como a situação da #3', () => {
    expect(
      motivoParaNaoAbrir(projeto({ status: 'encerrado' }), inativa, em('2027-03-10T10:00:00')),
    ).toBe('projeto_encerrado');
    expect(motivoParaNaoAbrir(projeto(), inativa, em('2027-04-02T10:00:00'))).toBe(
      'projeto_encerrado',
    );
  });

  it('empresa inativa com o projeto agendado ou em coleta (pausado): empresa_inativa', () => {
    expect(motivoParaNaoAbrir(projeto(), inativa, em('2027-02-20T10:00:00'))).toBe(
      'empresa_inativa',
    );
    expect(motivoParaNaoAbrir(projeto(), inativa, em('2027-03-10T10:00:00'))).toBe(
      'empresa_inativa',
    );
  });

  it('empresa ativa, agendado ou em coleta: pode abrir; projeto ou empresa ausente: não encontrado', () => {
    expect(motivoParaNaoAbrir(projeto(), ativa, em('2027-02-20T10:00:00'))).toBeNull();
    expect(motivoParaNaoAbrir(projeto(), ativa, em('2027-03-10T10:00:00'))).toBeNull();
    expect(motivoParaNaoAbrir(null, ativa, em('2027-03-10T10:00:00'))).toBe(
      'projeto_nao_encontrado',
    );
    expect(motivoParaNaoAbrir(projeto(), null, em('2027-03-10T10:00:00'))).toBe(
      'projeto_nao_encontrado',
    );
  });
});
