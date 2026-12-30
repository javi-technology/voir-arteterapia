import { definirAdmin, lerArgumentos } from './admin-inicial';

function authFalso(claims: Record<string, unknown> | undefined) {
  return {
    getUserByEmail: vi
      .fn()
      .mockResolvedValue({ uid: 'u1', email: 'admin@voir.test', customClaims: claims }),
    setCustomUserClaims: vi.fn().mockResolvedValue(undefined),
    revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
  };
}

describe('definirAdmin (primeiro admin, só por script)', () => {
  it('dá o papel admin a um usuário existente e revoga as sessões para valer já', async () => {
    const auth = authFalso(undefined);

    await expect(definirAdmin(auth, 'admin@voir.test')).resolves.toBe('u1');

    expect(auth.getUserByEmail).toHaveBeenCalledWith('admin@voir.test');
    expect(auth.setCustomUserClaims).toHaveBeenCalledWith('u1', { papel: 'admin' });
    expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('u1');
  });

  it('recusa promover uma conta de empresa (evita misturar papéis)', async () => {
    const auth = authFalso({ papel: 'empresa', empresaId: 'emp-a' });

    await expect(definirAdmin(auth, 'admin@voir.test')).rejects.toThrow(/empresa/);
    expect(auth.setCustomUserClaims).not.toHaveBeenCalled();
  });
});

describe('lerArgumentos do script definir-admin', () => {
  it('lê --projeto e --email', () => {
    expect(lerArgumentos(['--projeto', 'demo-x', '--email', 'Admin@Voir.test'])).toEqual({
      projeto: 'demo-x',
      email: 'admin@voir.test',
    });
  });

  it.each([
    [['--email', 'a@b.test']],
    [['--projeto', 'demo-x']],
    [['--projeto', '--email', 'a@b.test']],
    [[]],
  ])('exige projeto e e-mail explícitos (%j)', (args) => {
    expect(() => lerArgumentos(args)).toThrow(/Uso:/);
  });
});
