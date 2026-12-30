import { idDocumentoValido } from './validacao';

describe('idDocumentoValido (B1: ids de rota antes do Firestore)', () => {
  it.each(['emp-a', 'e1', 'AbC_123-x', 'x'.repeat(128), 'Kq3nV0rT8sYpLm2wXz9a'])(
    'aceita id simples de documento (%s)',
    (id) => {
      expect(idDocumentoValido(id)).toBe(true);
    },
  );

  it.each([
    ['vazio', ''],
    ['barra (caminho aninhado)', 'e1/projetos/p1'],
    ['barra simples', 'a/b'],
    ['ponto', '.'],
    ['dois pontos', '..'],
    ['ponto no meio', 'a.b'],
    ['reservado do Firestore', '__name__'],
    ['reservado com prefixo e sufixo', '__x__'],
    ['espaço', 'a b'],
    ['acima de 128', 'x'.repeat(129)],
    ['acento', 'empresa-ç'],
  ])('recusa %s', (_caso, id) => {
    expect(idDocumentoValido(id)).toBe(false);
  });

  it('recusa o que não é texto', () => {
    expect(idDocumentoValido(undefined)).toBe(false);
    expect(idDocumentoValido(42)).toBe(false);
    expect(idDocumentoValido(['e1'])).toBe(false);
  });
});
