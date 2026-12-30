import { ErroContas } from './contas';
import { criarServicoContasFirebase, validarUrlContinuacao } from './contas-firebase';

function authFalso() {
  return {
    createUser: vi.fn().mockResolvedValue({ uid: 'novo' }),
    setCustomUserClaims: vi.fn().mockResolvedValue(undefined),
    generatePasswordResetLink: vi.fn().mockResolvedValue('https://link?oobCode=1'),
    deleteUser: vi.fn().mockResolvedValue(undefined),
    listUsers: vi.fn(),
    getUser: vi.fn(),
    updateUser: vi.fn(),
    revokeRefreshTokens: vi.fn(),
  };
}

describe('validarUrlContinuacao', () => {
  it.each([
    [undefined, undefined],
    ['', undefined],
    ['   ', undefined],
    ['  https://sistema.voir.test/sistema/entrar  ', 'https://sistema.voir.test/sistema/entrar'],
  ])('aceita %j como %j', (valor, esperado) => {
    expect(validarUrlContinuacao(valor, false)).toBe(esperado);
  });

  it.each([
    'http://malicioso.test',
    'http://localhost:5210/sistema/entrar',
    'javascript:alert(1)',
    'ftp://x.test',
    'não é url',
  ])('recusa %j fora do emulador', (valor) => {
    expect(() => validarUrlContinuacao(valor, false)).toThrow(/URL_DEFINICAO_SENHA/);
  });

  it.each(['http://localhost:5210/sistema/entrar', 'http://127.0.0.1:5210/sistema/entrar'])(
    'aceita %j só com o emulador do Auth',
    (valor) => {
      expect(validarUrlContinuacao(valor, true)).toBe(valor);
    },
  );

  it.each([
    'https://u:p@sistema.voir.test/sistema/entrar',
    'https://usuario@sistema.voir.test/sistema/entrar',
    'http://u:p@localhost:5210/sistema/entrar',
  ])('recusa %j com usuário ou senha embutidos', (valor) => {
    expect(() => validarUrlContinuacao(valor, true)).toThrow(/URL_DEFINICAO_SENHA/);
  });

  it('mesmo com o emulador, recusa http para outros hosts', () => {
    expect(() => validarUrlContinuacao('http://malicioso.test', true)).toThrow();
  });
});

describe('criarContaEmpresa: falhas', () => {
  it('URL de continuação inválida falha antes de criar o usuário', async () => {
    const auth = authFalso();
    const servico = criarServicoContasFirebase(() => auth, {
      urlContinuacao: 'http://malicioso.test',
      emulador: false,
    });

    await expect(
      servico.criarContaEmpresa({ email: 'rh@a.test', empresaId: 'emp-a' }),
    ).rejects.toThrow(/URL_DEFINICAO_SENHA/);
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it('desfaz a criação (deleteUser) se as claims falharem', async () => {
    const auth = authFalso();
    auth.setCustomUserClaims.mockRejectedValue(new Error('falhou'));
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa({ email: 'rh@a.test', empresaId: 'emp-a' }),
    ).rejects.toThrow('falhou');
    expect(auth.deleteUser).toHaveBeenCalledWith('novo');
  });

  it('desfaz a criação se o link falhar, e relança o erro original mesmo se o rollback falhar', async () => {
    const auth = authFalso();
    auth.generatePasswordResetLink.mockRejectedValue(new Error('link falhou'));
    auth.deleteUser.mockRejectedValue(new Error('rollback falhou'));
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa({ email: 'rh@a.test', empresaId: 'emp-a' }),
    ).rejects.toThrow('link falhou');
    expect(auth.deleteUser).toHaveBeenCalledWith('novo');
  });

  it('revalida depois das claims e antes do link: recusa desfaz a conta e não gera link', async () => {
    const auth = authFalso();
    const ordem: string[] = [];
    auth.setCustomUserClaims.mockImplementation(() => {
      ordem.push('claims');
      return Promise.resolve();
    });
    const recusa = new ErroContas('empresa_inativa');
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa(
        { email: 'rh@a.test', empresaId: 'emp-a' },
        {
          revalidarAntesDoLink: () => {
            ordem.push('revalidar');
            return Promise.reject(recusa);
          },
        },
      ),
    ).rejects.toBe(recusa);
    expect(ordem).toEqual(['claims', 'revalidar']);
    expect(auth.deleteUser).toHaveBeenCalledWith('novo');
    expect(auth.generatePasswordResetLink).not.toHaveBeenCalled();
  });

  it('se o rollback da revalidação falhar, relança o erro da revalidação', async () => {
    const auth = authFalso();
    auth.deleteUser.mockRejectedValue(new Error('rollback falhou'));
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa(
        { email: 'rh@a.test', empresaId: 'emp-a' },
        { revalidarAntesDoLink: () => Promise.reject(new ErroContas('empresa_inativa')) },
      ),
    ).rejects.toEqual(new ErroContas('empresa_inativa'));
    expect(auth.deleteUser).toHaveBeenCalledWith('novo');
  });

  it('e-mail recusado pelo Firebase vira erro de dados (email_invalido)', async () => {
    const auth = authFalso();
    auth.createUser.mockRejectedValue({ code: 'auth/invalid-email' });
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa({ email: 'rh@a.test', empresaId: 'emp-a' }),
    ).rejects.toEqual(new ErroContas('email_invalido'));
  });
});

describe('listarContasEmpresa: claims defensivas', () => {
  it('ignora conta de empresa com empresaId em branco', async () => {
    const auth = authFalso();
    auth.listUsers.mockResolvedValue({
      users: [
        {
          uid: 'a',
          email: 'a@x.test',
          disabled: false,
          customClaims: { papel: 'empresa', empresaId: '  ' },
        },
        {
          uid: 'b',
          email: 'b@x.test',
          disabled: false,
          customClaims: { papel: 'empresa', empresaId: 'emp-b' },
        },
      ],
    });
    const servico = criarServicoContasFirebase(() => auth);

    expect((await servico.listarContasEmpresa()).map((c) => c.uid)).toEqual(['b']);
  });
});
