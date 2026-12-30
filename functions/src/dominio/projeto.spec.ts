import { validarAlteracaoProjeto, validarNovoProjeto } from './projeto';

describe('validarNovoProjeto', () => {
  it('aceita nome e período de coleta (datas ISO de dia), começando ativo', () => {
    const r = validarNovoProjeto({
      nome: ' Clima 2027 ',
      inicioColeta: '2027-03-01',
      fimColeta: '2027-03-31',
    });

    expect(r).toEqual({
      ok: true,
      valor: { nome: 'Clima 2027', inicioColeta: '2027-03-01', fimColeta: '2027-03-31' },
    });
  });

  it('aceita coleta de um dia só (início igual ao fim)', () => {
    const r = validarNovoProjeto({
      nome: 'P',
      inicioColeta: '2027-03-01',
      fimColeta: '2027-03-01',
    });

    expect(r.ok).toBe(true);
  });

  it('recusa fim antes do início', () => {
    const r = validarNovoProjeto({
      nome: 'P',
      inicioColeta: '2027-03-10',
      fimColeta: '2027-03-01',
    });

    expect(r).toEqual({ ok: false, erros: { fimColeta: 'antes_do_inicio' } });
  });

  it('recusa datas ausentes, malformadas ou inexistentes', () => {
    const r = validarNovoProjeto({
      nome: 'P',
      inicioColeta: '2027-02-30',
      fimColeta: '01/03/2027',
    });

    expect(r).toEqual({
      ok: false,
      erros: { inicioColeta: 'data_invalida', fimColeta: 'data_invalida' },
    });
    expect(validarNovoProjeto({ nome: 'P' })).toEqual({
      ok: false,
      erros: { inicioColeta: 'obrigatorio', fimColeta: 'obrigatorio' },
    });
  });

  it('recusa nome vazio ou longo demais e corpo que não é objeto', () => {
    const base = { inicioColeta: '2027-03-01', fimColeta: '2027-03-02' };
    expect(validarNovoProjeto({ ...base, nome: '' })).toEqual({
      ok: false,
      erros: { nome: 'obrigatorio' },
    });
    expect(validarNovoProjeto({ ...base, nome: 'x'.repeat(201) })).toEqual({
      ok: false,
      erros: { nome: 'muito_longo' },
    });
    expect(validarNovoProjeto(undefined).ok).toBe(false);
  });

  it('ignora status e campos do servidor enviados pelo cliente', () => {
    const r = validarNovoProjeto({
      nome: 'P',
      inicioColeta: '2027-03-01',
      fimColeta: '2027-03-02',
      status: 'encerrado',
      criadoEm: 'x',
    });

    expect(r).toEqual({
      ok: true,
      valor: { nome: 'P', inicioColeta: '2027-03-01', fimColeta: '2027-03-02' },
    });
  });
});

describe('validarAlteracaoProjeto', () => {
  const atual = { inicioColeta: '2027-03-01', fimColeta: '2027-03-31' };

  it('aceita encerrar e reabrir pelo status', () => {
    expect(validarAlteracaoProjeto({ status: 'encerrado' }, atual)).toEqual({
      ok: true,
      valor: { status: 'encerrado' },
    });
    expect(validarAlteracaoProjeto({ status: 'ativo' }, atual)).toEqual({
      ok: true,
      valor: { status: 'ativo' },
    });
  });

  it('recusa status fora de ativo | encerrado', () => {
    expect(validarAlteracaoProjeto({ status: 'pausado' }, atual)).toEqual({
      ok: false,
      erros: { status: 'invalido' },
    });
  });

  it('valida o período combinando o campo novo com o valor atual', () => {
    expect(validarAlteracaoProjeto({ fimColeta: '2027-02-01' }, atual)).toEqual({
      ok: false,
      erros: { fimColeta: 'antes_do_inicio' },
    });
    expect(validarAlteracaoProjeto({ inicioColeta: '2027-03-15' }, atual)).toEqual({
      ok: true,
      valor: { inicioColeta: '2027-03-15' },
    });
  });

  it('recusa alteração vazia', () => {
    expect(validarAlteracaoProjeto({}, atual)).toEqual({
      ok: false,
      erros: { corpo: 'sem_alteracoes' },
    });
  });
});

describe('datas de ano bissexto (S3)', () => {
  it('aceita 29/02 em ano bissexto e recusa em ano comum', () => {
    const base = { nome: 'P', inicioColeta: '2028-02-01' };

    expect(validarNovoProjeto({ ...base, fimColeta: '2028-02-29' }).ok).toBe(true);
    expect(
      validarNovoProjeto({ ...base, inicioColeta: '2027-02-01', fimColeta: '2027-02-29' }),
    ).toEqual({
      ok: false,
      erros: { fimColeta: 'data_invalida' },
    });
  });
});
