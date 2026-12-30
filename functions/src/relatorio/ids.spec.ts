import { idDeRotaValido } from './ids';

describe('idDeRotaValido (segmento único de documento no Firestore)', () => {
  it.each(['emp-a', 'Proj_9', 'a', 'A-b_C-1', 'x'.repeat(128)])('aceita %s', (id) => {
    expect(idDeRotaValido(id)).toBe(true);
  });

  it.each([
    '',
    '.',
    '..',
    'a/b',
    'a.b',
    '__x__',
    '__reservado__',
    'a b',
    'ação',
    'x'.repeat(129),
    'emp-a/projetos/x',
  ])('recusa %j', (id) => {
    expect(idDeRotaValido(id)).toBe(false);
  });

  it('recusa o que não é texto', () => {
    expect(idDeRotaValido(undefined)).toBe(false);
    expect(idDeRotaValido(['a'])).toBe(false);
    expect(idDeRotaValido(1)).toBe(false);
  });
});
