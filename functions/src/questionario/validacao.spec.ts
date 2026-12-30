import { QUESTIONARIO, idsDosItens, type Questionario } from './definicao';
import { validarRespostas } from './validacao';

const completas = (valor = 2): Record<string, number> =>
  Object.fromEntries(idsDosItens(QUESTIONARIO).map((id) => [id, valor]));

describe('validarRespostas', () => {
  it('aceita respostas completas com valores da escala de cada item', () => {
    const resultado = validarRespostas(QUESTIONARIO, { respostas: completas() });

    expect(resultado).toEqual({ ok: true, respostas: completas() });
  });

  it('aceita os valores mínimo e máximo da escala', () => {
    expect(validarRespostas(QUESTIONARIO, { respostas: completas(0) }).ok).toBe(true);
    expect(validarRespostas(QUESTIONARIO, { respostas: completas(4) }).ok).toBe(true);
  });

  it.each([null, undefined, 'texto', 42, [], { respostas: null }, { respostas: [] }])(
    'recusa corpo malformado (%j)',
    (corpo) => {
      expect(validarRespostas(QUESTIONARIO, corpo)).toEqual({ ok: false, erro: 'corpo_invalido' });
    },
  );

  it('recusa envio incompleto e lista os itens que faltam, na ordem do questionário', () => {
    const respostas = completas();
    delete respostas['ritmo-2'];
    delete respostas['bem-estar-1'];

    expect(validarRespostas(QUESTIONARIO, { respostas })).toEqual({
      ok: false,
      erro: 'respostas_incompletas',
      faltando: ['ritmo-2', 'bem-estar-1'],
    });
  });

  it('recusa envio vazio como incompleto', () => {
    const resultado = validarRespostas(QUESTIONARIO, { respostas: {} });

    expect(resultado).toMatchObject({ ok: false, erro: 'respostas_incompletas' });
  });

  it.each([5, -1, 2.5, '2', null, true])('recusa valor fora da escala (%j)', (valor) => {
    const respostas: Record<string, unknown> = completas();
    respostas['apoio-1'] = valor;

    expect(validarRespostas(QUESTIONARIO, { respostas })).toEqual({
      ok: false,
      erro: 'resposta_invalida',
      item: 'apoio-1',
    });
  });

  it('recusa item que não existe no questionário', () => {
    const respostas = { ...completas(), 'item-inventado': 1 };

    expect(validarRespostas(QUESTIONARIO, { respostas })).toEqual({
      ok: false,
      erro: 'item_desconhecido',
      item: 'item-inventado',
    });
  });

  it('recusa campos extras no corpo (nada de nome, e-mail ou outro identificador)', () => {
    for (const extra of [{ nome: 'Ana' }, { email: 'a@b.c' }, { setor: 'RH' }]) {
      expect(validarRespostas(QUESTIONARIO, { respostas: completas(), ...extra })).toEqual({
        ok: false,
        erro: 'campos_nao_permitidos',
      });
    }
  });

  it('valida cada item pela própria escala quando ela sobrescreve a da dimensão', () => {
    const q: Questionario = {
      ...QUESTIONARIO,
      escalas: {
        curta: { valores: [0, 1], rotulos: ['Não', 'Sim'] },
        longa: { valores: [0, 1, 2, 3], rotulos: ['0', '1', '2', '3'] },
      },
      dimensoes: [
        {
          id: 'd',
          nome: 'D',
          sentido: 'maior-melhor',
          escala: 'curta',
          itens: [
            { id: 'a', texto: 'A' },
            { id: 'b', texto: 'B', escala: 'longa' },
          ],
        },
      ],
    };

    expect(validarRespostas(q, { respostas: { a: 1, b: 3 } }).ok).toBe(true);
    expect(validarRespostas(q, { respostas: { a: 3, b: 3 } })).toMatchObject({ item: 'a' });
  });

  it('devolve uma cópia só com os itens do questionário (sem herdar protótipo)', () => {
    const respostas = Object.assign(Object.create({ herdado: 1 }) as object, completas());

    const resultado = validarRespostas(QUESTIONARIO, { respostas });

    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(Object.keys(resultado.respostas)).toEqual(idsDosItens(QUESTIONARIO));
  });

  describe('endurecimento (S4)', () => {
    const primeiro = idsDosItens(QUESTIONARIO)[0] ?? '';

    it.each([NaN, Infinity, -Infinity])('recusa valor numérico não finito (%s)', (valor) => {
      const respostas: Record<string, unknown> = { ...completas(), [primeiro]: valor };

      expect(validarRespostas(QUESTIONARIO, { respostas })).toEqual({
        ok: false,
        erro: 'resposta_invalida',
        item: primeiro,
      });
    });

    it.each(['__proto__', 'constructor', 'prototype'])(
      'recusa a chave %s nas respostas (vinda do JSON.parse) sem poluir o protótipo',
      (chave) => {
        const respostas = JSON.parse(
          `{${JSON.stringify(chave)}: {"poluido": 1}, ${idsDosItens(QUESTIONARIO)
            .map((id) => `${JSON.stringify(id)}: 2`)
            .join(', ')}}`,
        ) as unknown;

        expect(validarRespostas(QUESTIONARIO, { respostas })).toEqual({
          ok: false,
          erro: 'item_desconhecido',
          item: chave,
        });
        expect(({} as Record<string, unknown>)['poluido']).toBeUndefined();
      },
    );

    it.each(['__proto__', 'constructor', 'prototype'])(
      'recusa a chave %s no corpo (fora de respostas)',
      (chave) => {
        const corpo = JSON.parse(
          `{"respostas": ${JSON.stringify(completas())}, ${JSON.stringify(chave)}: {}}`,
        ) as unknown;

        expect(validarRespostas(QUESTIONARIO, corpo)).toEqual({
          ok: false,
          erro: 'campos_nao_permitidos',
        });
      },
    );
  });
});
