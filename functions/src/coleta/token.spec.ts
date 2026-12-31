import { FORMATO_TOKEN, gerarToken } from './token';

describe('token de coleta', () => {
  it('tem 256 bits aleatórios em base64url (43 caracteres, seguro para URL)', () => {
    const token = gerarToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(FORMATO_TOKEN.test(token)).toBe(true);
  });

  it('não se repete (não adivinhável)', () => {
    const tokens = new Set(Array.from({ length: 1000 }, gerarToken));

    expect(tokens.size).toBe(1000);
  });

  it('FORMATO_TOKEN recusa valores fora do formato antes de qualquer leitura no banco', () => {
    for (const ruim of ['', 'curto', 'a'.repeat(44), `${'a'.repeat(42)}/`, '../coletas/x']) {
      expect(FORMATO_TOKEN.test(ruim)).toBe(false);
    }
  });
});
