import { comSituacao, diaEmSaoPaulo, situacaoProjeto } from './situacao-projeto';

const projeto = { status: 'ativo' as const, inicioColeta: '2027-03-01', fimColeta: '2027-03-31' };
/** Instante a partir do horário de Brasília (UTC-3, sem horário de verão desde 2019). */
const sp = (dataHora: string) => new Date(`${dataHora}-03:00`);

describe('diaEmSaoPaulo', () => {
  it('usa o dia do fuso America/Sao_Paulo, não o de UTC', () => {
    expect(diaEmSaoPaulo(new Date('2027-03-01T02:59:59.999Z'))).toBe('2027-02-28');
    expect(diaEmSaoPaulo(new Date('2027-03-01T03:00:00.000Z'))).toBe('2027-03-01');
  });

  it('chega a 29/02 em ano bissexto (S3)', () => {
    expect(diaEmSaoPaulo(new Date('2028-03-01T02:59:59.999Z'))).toBe('2028-02-29');
    expect(diaEmSaoPaulo(sp('2028-02-29T23:59:59'))).toBe('2028-02-29');
  });

  it('monta YYYY-MM-DD pelas partes da data, sem depender do formato da locale (S3)', () => {
    const partes = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');

    expect(diaEmSaoPaulo(sp('2027-01-05T10:00:00'))).toBe('2027-01-05');
    expect(partes).toHaveBeenCalled();
    partes.mockRestore();
  });
});

describe('situacaoProjeto', () => {
  it('status encerrado à mão é sempre "encerrado" pela equipe, mesmo dentro do período', () => {
    expect(situacaoProjeto({ ...projeto, status: 'encerrado' }, sp('2027-03-15T12:00:00'))).toEqual(
      { situacao: 'encerrado', motivoEncerramento: 'equipe' },
    );
  });

  it('ativo antes do início é "agendado" (até 23:59:59 da véspera em SP)', () => {
    expect(situacaoProjeto(projeto, sp('2027-02-28T23:59:59'))).toEqual({
      situacao: 'agendado',
      motivoEncerramento: null,
    });
  });

  it('ativo a partir de 00:00 do início é "em-coleta"', () => {
    expect(situacaoProjeto(projeto, sp('2027-03-01T00:00:00')).situacao).toBe('em-coleta');
  });

  it('ativo até 23:59:59 do fim (inclusivo) continua "em-coleta"', () => {
    expect(situacaoProjeto(projeto, sp('2027-03-31T23:59:59')).situacao).toBe('em-coleta');
  });

  it('ativo depois do fim é "encerrado" por prazo', () => {
    expect(situacaoProjeto(projeto, sp('2027-04-01T00:00:00'))).toEqual({
      situacao: 'encerrado',
      motivoEncerramento: 'prazo',
    });
  });

  it('coleta de um dia: em coleta só naquele dia', () => {
    const umDia = { ...projeto, fimColeta: '2027-03-01' };
    expect(situacaoProjeto(umDia, sp('2027-03-01T23:59:59')).situacao).toBe('em-coleta');
    expect(situacaoProjeto(umDia, sp('2027-03-02T00:00:00')).situacao).toBe('encerrado');
  });

  it('a 21:00 do último dia em SP (já 00:00 do dia seguinte em UTC) ainda está em coleta', () => {
    expect(situacaoProjeto(projeto, new Date('2027-04-01T00:30:00.000Z')).situacao).toBe(
      'em-coleta',
    );
  });
});

describe('situacaoProjeto com a empresa encerrada (coleta pausada)', () => {
  const inativa = { empresaAtiva: false };

  it('ativo dentro do período ou ainda agendado fica "pausado"', () => {
    expect(situacaoProjeto(projeto, sp('2027-03-15T12:00:00'), inativa)).toEqual({
      situacao: 'pausado',
      motivoEncerramento: null,
    });
    expect(situacaoProjeto(projeto, sp('2027-02-01T12:00:00'), inativa)).toEqual({
      situacao: 'pausado',
      motivoEncerramento: null,
    });
  });

  it('encerrado (pela equipe ou por prazo) continua encerrado', () => {
    expect(
      situacaoProjeto({ ...projeto, status: 'encerrado' }, sp('2027-03-15T12:00:00'), inativa),
    ).toEqual({ situacao: 'encerrado', motivoEncerramento: 'equipe' });
    expect(situacaoProjeto(projeto, sp('2027-04-01T00:00:00'), inativa)).toEqual({
      situacao: 'encerrado',
      motivoEncerramento: 'prazo',
    });
  });

  it('sem a informação da empresa, considera ativa (como antes)', () => {
    expect(situacaoProjeto(projeto, sp('2027-03-15T12:00:00')).situacao).toBe('em-coleta');
  });
});

describe('comSituacao', () => {
  it('acrescenta situacao e motivoEncerramento sem mudar os campos gravados', () => {
    const p = { ...projeto, id: 'p1', empresaId: 'e1', nome: 'P', criadoEm: 'x' };

    expect(comSituacao(p, sp('2027-03-10T10:00:00'))).toEqual({
      ...p,
      situacao: 'em-coleta',
      motivoEncerramento: null,
      empresaAtiva: true,
    });
  });

  it('informa empresaAtiva, para a tela saber que o projeto só pode ser lido (I1-R3)', () => {
    const p = { ...projeto, id: 'p1', empresaId: 'e1', nome: 'P', criadoEm: 'x' };

    expect(comSituacao(p, sp('2027-03-10T10:00:00'), { empresaAtiva: false })).toMatchObject({
      situacao: 'pausado',
      empresaAtiva: false,
    });
  });
});
