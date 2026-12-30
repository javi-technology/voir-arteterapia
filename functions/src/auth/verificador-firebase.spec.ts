import { criarVerificadorFirebase, usuarioDasClaims } from './verificador-firebase';

describe('usuarioDasClaims', () => {
  it('reconhece o admin', () => {
    expect(usuarioDasClaims({ uid: 'u1', papel: 'admin' })).toEqual({ uid: 'u1', papel: 'admin' });
  });

  it('reconhece a empresa com empresaId', () => {
    expect(usuarioDasClaims({ uid: 'u2', papel: 'empresa', empresaId: 'emp-a' })).toEqual({
      uid: 'u2',
      papel: 'empresa',
      empresaId: 'emp-a',
    });
  });

  it('não leva empresaId para o admin, mesmo se presente nas claims', () => {
    expect(usuarioDasClaims({ uid: 'u1', papel: 'admin', empresaId: 'emp-a' })).toEqual({
      uid: 'u1',
      papel: 'admin',
    });
  });

  it.each([
    ['sem papel', { uid: 'u3' }],
    ['papel desconhecido', { uid: 'u3', papel: 'funcionario' }],
    ['empresa sem empresaId', { uid: 'u3', papel: 'empresa' }],
    ['empresa com empresaId vazio', { uid: 'u3', papel: 'empresa', empresaId: '' }],
    ['empresa com empresaId não textual', { uid: 'u3', papel: 'empresa', empresaId: 42 }],
  ])('recusa token %s', (_caso, claims) => {
    expect(() => usuarioDasClaims(claims)).toThrow();
  });
});

describe('criarVerificadorFirebase', () => {
  it('verifica o token checando revogação e conta desativada', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({ uid: 'u1', papel: 'admin' });
    const verificador = criarVerificadorFirebase(() => ({ verifyIdToken }));

    await expect(verificador.verificar('abc')).resolves.toEqual({ uid: 'u1', papel: 'admin' });
    expect(verifyIdToken).toHaveBeenCalledWith('abc', true);
  });

  it('rejeita quando o Firebase rejeita o token', async () => {
    const verifyIdToken = vi.fn().mockRejectedValue(new Error('auth/id-token-revoked'));
    const verificador = criarVerificadorFirebase(() => ({ verifyIdToken }));

    await expect(verificador.verificar('abc')).rejects.toThrow();
  });

  it('rejeita token válido sem papel reconhecido', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({ uid: 'u1' });
    const verificador = criarVerificadorFirebase(() => ({ verifyIdToken }));

    await expect(verificador.verificar('abc')).rejects.toThrow();
  });

  it('só obtém o Auth no primeiro uso (lazy)', async () => {
    const obterAuth = vi.fn(() => ({
      verifyIdToken: vi.fn().mockResolvedValue({ uid: 'u1', papel: 'admin' }),
    }));
    const verificador = criarVerificadorFirebase(obterAuth);
    expect(obterAuth).not.toHaveBeenCalled();

    await verificador.verificar('abc');
    expect(obterAuth).toHaveBeenCalledTimes(1);
  });
});
