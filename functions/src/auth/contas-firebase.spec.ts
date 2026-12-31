import { ErroContas } from './contas';
import { criarAuthContasFalso } from './auth-contas-falso';
import {
  criarServicoContasFirebase,
  mensagemFalhaRollback,
  validarUrlContinuacao,
} from './contas-firebase';

/** Serviço sobre o Auth falso com estado (para conferir que a conta nunca fica exposta). */
function comEstado() {
  const falso = criarAuthContasFalso();
  const servico = criarServicoContasFirebase(
    () =>
      falso.auth as unknown as Parameters<
        typeof criarServicoContasFirebase
      >[0] extends () => infer A
        ? A
        : never,
  );
  return { falso, servico };
}

const NOVA = { email: 'rh@a.test', empresaId: 'emp-a' };
const CLAIMS = { papel: 'empresa', empresaId: 'emp-a' };
const recusar = () => Promise.reject(new ErroContas('empresa_inativa'));
/** Ativar é o updateUser com disabled: false (o rollback usa disabled: true). */
const ativando = (args: unknown[]) => (args[1] as { disabled?: boolean }).disabled === false;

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

  it('e-mail recusado pelo Firebase vira erro de dados (email_invalido)', async () => {
    const auth = authFalso();
    auth.createUser.mockRejectedValue({ code: 'auth/invalid-email' });
    const servico = criarServicoContasFirebase(() => auth);

    await expect(
      servico.criarContaEmpresa({ email: 'rh@a.test', empresaId: 'emp-a' }),
    ).rejects.toEqual(new ErroContas('email_invalido'));
  });
});

// Falha fechada por construção (QA da Lupa): o usuário nasce desativado, as claims só entram
// depois da revalidação e a conta só é ativada no fim. Em qualquer falha a conta é apagada; se
// o deleteUser falhar, ela é neutralizada (desativada, sem claims) e o erro vira 500.
describe('criarContaEmpresa: falha fechada', () => {
  it('fluxo normal: cria desativado, revalida, aplica claims, gera o link e só então ativa', async () => {
    const { falso, servico } = comEstado();
    const revalidar = vi.fn(() => {
      falso.chamadas.push('revalidar');
      return Promise.resolve();
    });

    const criada = await servico.criarContaEmpresa(NOVA, { revalidarAntesDoLink: revalidar });

    expect(falso.chamadas).toEqual([
      'createUser',
      'revalidar',
      'setCustomUserClaims',
      'generatePasswordResetLink',
      'updateUser',
    ]);
    expect(falso.usuarios.get('novo')).toEqual({ disabled: false, claims: CLAIMS });
    expect(falso.exposta).toBe(true); // só no fim, depois do link
    expect(criada).toEqual({
      conta: { uid: 'novo', email: 'rh@a.test', empresaId: 'emp-a', ativa: true },
      linkDefinicaoSenha: 'https://link?oobCode=1',
    });
  });

  it('cria o usuário desativado (createUser com disabled: true)', async () => {
    const { falso, servico } = comEstado();
    const createUser = vi.spyOn(falso.auth, 'createUser');

    await servico.criarContaEmpresa(NOVA);

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'rh@a.test', disabled: true }),
    );
  });

  it('revalidação recusada: sem claims, apaga o usuário e relança o 409 (deleteUser funcionou)', async () => {
    const { falso, servico } = comEstado();

    await expect(
      servico.criarContaEmpresa(NOVA, { revalidarAntesDoLink: recusar }),
    ).rejects.toEqual(new ErroContas('empresa_inativa'));
    expect(falso.chamadas).not.toContain('setCustomUserClaims');
    expect(falso.chamadas).not.toContain('generatePasswordResetLink');
    expect(falso.usuarios.has('novo')).toBe(false);
    expect(falso.exposta).toBe(false);
  });

  it('revalidação recusada e deleteUser falhando: erro interno (não 409), conta desativada e sem claims', async () => {
    const { falso, servico } = comEstado();
    falso.falhar('deleteUser');

    const erro: unknown = await servico
      .criarContaEmpresa(NOVA, { revalidarAntesDoLink: recusar })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(ErroContas);
    expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
    expect(falso.exposta).toBe(false);
  });

  it.each([
    ['as claims', 'setCustomUserClaims' as const, () => true],
    ['o link', 'generatePasswordResetLink' as const, () => true],
    ['a ativação', 'updateUser' as const, ativando],
  ])('%s falhando: apaga o usuário e relança o erro original', async (_nome, metodo, quando) => {
    const { falso, servico } = comEstado();
    falso.falhar(metodo, quando);

    await expect(servico.criarContaEmpresa(NOVA)).rejects.toThrow(`${metodo} falhou`);
    expect(falso.usuarios.has('novo')).toBe(false);
    expect(falso.exposta).toBe(false);
  });

  it.each([
    ['as claims', 'setCustomUserClaims' as const],
    ['o link', 'generatePasswordResetLink' as const],
  ])(
    '%s falhando e deleteUser falhando: erro interno, conta desativada e sem claims',
    async (_nome, metodo) => {
      const { falso, servico } = comEstado();
      falso.falhar(metodo, (args) => args[1] !== null); // limpar as claims ainda funciona
      falso.falhar('deleteUser');

      const erro: unknown = await servico.criarContaEmpresa(NOVA).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(Error);
      expect(erro).not.toBeInstanceOf(ErroContas);
      expect((erro as Error).message).not.toContain(`${metodo} falhou`);
      expect((erro as Error).message).toContain('novo');
      expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
      expect(falso.exposta).toBe(false);
    },
  );

  it('ativação falhando e deleteUser falhando: erro interno, conta desativada e sem claims', async () => {
    const { falso, servico } = comEstado();
    falso.falhar('updateUser', ativando);
    falso.falhar('deleteUser');

    const erro: unknown = await servico.criarContaEmpresa(NOVA).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(ErroContas);
    expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
    expect(falso.exposta).toBe(false);
  });

  // Dois gatilhos: recusa na revalidação (antes das claims, claimsAplicadas === false) e link
  // falhando (depois das claims, claimsAplicadas === true, como na issue-2).
  const gatilhos = [
    ['recusa na revalidação', () => ({ revalidarAntesDoLink: recusar })],
    [
      'link falhando',
      (f: ReturnType<typeof criarAuthContasFalso>) => {
        f.falhar('generatePasswordResetLink');
        return {};
      },
    ],
  ] as const;

  // Com a desativação e a limpeza das claims falhando: as claims só existem se foram aplicadas.
  it.each([
    [gatilhos[0][0], gatilhos[0][1], null],
    [gatilhos[1][0], gatilhos[1][1], CLAIMS],
  ] as const)(
    'se até a neutralização falhar (%s), ainda é erro interno e a conta nunca ficou ativa',
    async (_nome, preparar, claimsQueSobram) => {
      const { falso, servico } = comEstado();
      const opcoes = preparar(falso);
      falso.falhar('deleteUser');
      falso.falhar('updateUser');
      falso.falhar('setCustomUserClaims', (args) => args[1] === null);

      const erro: unknown = await servico.criarContaEmpresa(NOVA, opcoes).catch((e: unknown) => e);

      expect(erro).toBeInstanceOf(Error);
      expect(erro).not.toBeInstanceOf(ErroContas);
      expect((erro as Error).message).not.toMatch(/foi desativada|claims foram removidas/);
      expect((erro as Error).message).toContain('verifique manualmente');
      expect(falso.usuarios.get('novo')?.disabled).toBe(true);
      expect(falso.usuarios.get('novo')?.claims ?? null).toEqual(claimsQueSobram);
      expect(falso.exposta).toBe(false);
    },
  );

  it.each(gatilhos)(
    'o erro interno não leva o e-mail na mensagem (log sem dado pessoal; %s)',
    async (_nome, preparar) => {
      const { falso, servico } = comEstado();
      const opcoes = preparar(falso);
      falso.falhar('deleteUser');

      const erro = (await servico
        .criarContaEmpresa(NOVA, opcoes)
        .catch((e: unknown) => e)) as Error;

      expect(erro.message).not.toContain('rh@a.test');
    },
  );
});

// A mensagem do erro interno só afirma o que a neutralização confirmou (com o uid, sem o e-mail).
describe('criarContaEmpresa: mensagem do rollback sem deleteUser', () => {
  const desativacao = (args: unknown[]) => (args[1] as { disabled?: boolean }).disabled === true;
  const limpezaClaims = (args: unknown[]) => args[1] === null;

  async function falhaNoLink(
    configurar: (falso: ReturnType<typeof criarAuthContasFalso>) => void,
  ): Promise<Error> {
    const { falso, servico } = comEstado();
    falso.falhar('generatePasswordResetLink');
    falso.falhar('deleteUser');
    configurar(falso);
    const erro = (await servico.criarContaEmpresa(NOVA).catch((e: unknown) => e)) as Error;
    expect(erro.message).not.toContain('rh@a.test');
    expect(erro.cause).toEqual(new Error('deleteUser falhou'));
    return erro;
  }

  it('desativou e removeu as claims: diz as duas coisas', async () => {
    const erro = await falhaNoLink(() => undefined);

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida no rollback; foi desativada e as claims foram removidas.',
    );
  });

  it('só desativou: diz que a remoção das claims falhou', async () => {
    const erro = await falhaNoLink((falso) => {
      falso.falhar('setCustomUserClaims', limpezaClaims);
    });

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida no rollback; foi desativada, mas a remoção das claims falhou.',
    );
  });

  it('só removeu as claims: diz que a desativação falhou', async () => {
    const erro = await falhaNoLink((falso) => {
      falso.falhar('updateUser', desativacao);
    });

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida no rollback; as claims foram removidas, mas a desativação falhou.',
    );
  });

  it('nenhuma neutralização funcionou: não afirma nada e pede verificação manual', async () => {
    const erro = await falhaNoLink((falso) => {
      falso.falhar('updateUser', desativacao);
      falso.falhar('setCustomUserClaims', limpezaClaims);
    });

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida nem neutralizada no rollback; pode estar ativa com claims, verifique manualmente.',
    );
  });

  // Na #3 o caso sem claims aplicadas é alcançável: a revalidação recusa antes das claims.
  async function falhaNaRevalidacao(
    configurar: (falso: ReturnType<typeof criarAuthContasFalso>) => void,
  ) {
    const { falso, servico } = comEstado();
    falso.falhar('deleteUser');
    configurar(falso);
    const erro = (await servico
      .criarContaEmpresa(NOVA, { revalidarAntesDoLink: recusar })
      .catch((e: unknown) => e)) as Error;
    expect(erro).not.toBeInstanceOf(ErroContas);
    expect(erro.message).not.toContain('rh@a.test');
    expect(erro.cause).toEqual(new Error('deleteUser falhou'));
    expect(falso.chamadas).not.toContain('setCustomUserClaims');
    expect(falso.exposta).toBe(false);
    return { erro, falso };
  }

  it('recusa na revalidação, desativação funcionando: foi desativada (não havia claims aplicadas)', async () => {
    const { erro, falso } = await falhaNaRevalidacao(() => undefined);

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida no rollback; foi desativada (não havia claims aplicadas).',
    );
    expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
  });

  it('recusa na revalidação, desativação falhando: nem desativada, verifique manualmente', async () => {
    const { erro, falso } = await falhaNaRevalidacao((f) => {
      f.falhar('updateUser', desativacao);
    });

    expect(erro.message).toBe(
      'Conta novo não pôde ser removida nem desativada no rollback (não havia claims aplicadas); verifique manualmente.',
    );
    // Nasceu desativada e nunca recebeu claims: mesmo sem a neutralização, não ficou exposta.
    expect(falso.usuarios.get('novo')).toEqual({ disabled: true, claims: null });
  });

  it.each([
    [
      true,
      'Conta u1 não pôde ser removida no rollback; foi desativada (não havia claims aplicadas).',
    ],
    [
      false,
      'Conta u1 não pôde ser removida nem desativada no rollback (não havia claims aplicadas); verifique manualmente.',
    ],
  ])('sem claims aplicadas (desativou: %s): não fala em remover claims', (desativada, texto) => {
    expect(mensagemFalhaRollback('u1', { desativada, claims: 'nao_aplicadas' })).toBe(texto);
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
