import { TestBed } from '@angular/core/testing';
import { AuthService, ErroEntrar } from './auth.service';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ErroProvedorAuth,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from './provedor-auth-falso';

function montar(): { auth: AuthService; provedor: ProvedorAuthFalso } {
  TestBed.configureTestingModule({
    providers: [provideProvedorAuthFalso()],
  });
  return {
    auth: TestBed.inject(AuthService),
    provedor: TestBed.inject(ProvedorAuthFalso),
  };
}

describe('AuthService: estado da sessão', () => {
  it('começa carregando até o provedor responder', () => {
    const { auth } = montar();

    expect(auth.estado()).toBe('carregando');
    expect(auth.usuario()).toBeNull();
  });

  it('fica anônimo quando não há sessão', async () => {
    const { auth, provedor } = montar();

    provedor.emitir(null);
    await auth.pronto();

    expect(auth.estado()).toBe('anonimo');
    expect(auth.usuario()).toBeNull();
  });

  it('reconhece o admin pelas custom claims', async () => {
    const { auth, provedor } = montar();

    provedor.emitir(ADMIN_PROVEDOR);
    await auth.pronto();

    expect(auth.estado()).toBe('autenticado');
    expect(auth.usuario()).toEqual({ uid: 'uid-admin', email: 'admin@voir.test', papel: 'admin' });
  });

  it('reconhece a empresa e o empresaId', () => {
    const { auth, provedor } = montar();

    provedor.emitir(EMPRESA_A_PROVEDOR);

    expect(auth.usuario()).toEqual({
      uid: 'uid-a',
      email: 'rh@empresa-a.test',
      papel: 'empresa',
      empresaId: 'emp-a',
    });
  });

  it.each([
    ['sem papel', {}],
    ['papel desconhecido', { papel: 'funcionario' }],
    ['empresa sem empresaId', { papel: 'empresa' }],
  ])('conta autenticada %s fica sem papel (sem acesso)', (_caso, claims) => {
    const { auth, provedor } = montar();

    provedor.emitir({ uid: 'u', email: 'x@y.test', claims });

    expect(auth.estado()).toBe('autenticado');
    expect(auth.usuario()?.papel).toBeNull();
  });

  it('indica a página inicial de cada papel', () => {
    const { auth, provedor } = montar();

    provedor.emitir(ADMIN_PROVEDOR);
    expect(auth.paginaInicial()).toBe('/sistema/admin');
    provedor.emitir(EMPRESA_A_PROVEDOR);
    expect(auth.paginaInicial()).toBe('/sistema/empresa');
    provedor.emitir({ uid: 'u', email: null, claims: {} });
    expect(auth.paginaInicial()).toBe('/sistema/acesso-negado');
    provedor.emitir(null);
    expect(auth.paginaInicial()).toBe('/sistema/entrar');
  });
});

describe('AuthService: entrar e sair', () => {
  it('entra com e-mail (sem espaços) e senha', async () => {
    const { auth, provedor } = montar();

    await auth.entrar('  rh@empresa-a.test ', 'segredo');

    expect(provedor.entradas).toEqual([{ email: 'rh@empresa-a.test', senha: 'segredo' }]);
  });

  it.each([
    ['auth/invalid-credential', 'credenciais_invalidas'],
    ['auth/wrong-password', 'credenciais_invalidas'],
    ['auth/user-not-found', 'credenciais_invalidas'],
    ['auth/invalid-email', 'credenciais_invalidas'],
    ['auth/user-disabled', 'conta_desativada'],
    ['auth/too-many-requests', 'muitas_tentativas'],
    ['auth/network-request-failed', 'sem_conexao'],
    ['auth/qualquer-outro', 'erro_desconhecido'],
  ] as const)('traduz o erro %s para %s', async (codigoFirebase, codigo) => {
    const { auth, provedor } = montar();
    provedor.erroAoEntrar = new ErroProvedorAuth(codigoFirebase);

    await expect(auth.entrar('a@b.test', 'x')).rejects.toEqual(new ErroEntrar(codigo));
  });

  it('entrar atualiza a sessão antes de resolver (sem esperar o aviso do provedor)', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(null);
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;

    await auth.entrar('rh@empresa-a.test', 'x');

    expect(auth.estado()).toBe('autenticado');
    expect(auth.usuario()?.papel).toBe('empresa');
    expect(auth.paginaInicial()).toBe('/sistema/empresa');
  });

  it('sai encerrando a sessão no provedor', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);

    await auth.sair();

    expect(provedor.saidas).toBe(1);
    expect(auth.estado()).toBe('anonimo');
    expect(auth.usuario()).toBeNull();
  });

  it('entrega o ID token atual (ou null sem sessão)', async () => {
    const { auth, provedor } = montar();

    expect(await auth.token()).toBeNull();
    provedor.emitir(ADMIN_PROVEDOR);
    expect(await auth.token()).toBe('id-token-teste');
  });
});

describe('AuthService: geração da sessão', () => {
  it('não muda na renovação do token da mesma conta e muda na troca, na saída e no novo login', () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const inicial = auth.geracaoSessao();

    provedor.emitir({ ...ADMIN_PROVEDOR });
    expect(auth.geracaoSessao()).toBe(inicial);

    provedor.emitir(EMPRESA_A_PROVEDOR);
    const trocada = auth.geracaoSessao();
    expect(trocada).not.toBe(inicial);

    provedor.emitir(null);
    provedor.emitir(EMPRESA_A_PROVEDOR);
    expect(auth.geracaoSessao()).not.toBe(trocada);
  });

  it('expirarSessao com a geração de uma sessão anterior não faz nada', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const antiga = auth.geracaoSessao();
    provedor.emitir(EMPRESA_A_PROVEDOR);

    await expect(auth.expirarSessao(antiga)).resolves.toBe(false);
    expect(provedor.saidas).toBe(0);
    await expect(auth.expirarSessao(auth.geracaoSessao())).resolves.toBe(true);
    expect(provedor.saidas).toBe(1);
  });
});

describe('AuthService: nova sessão durante uma saída ainda em voo', () => {
  /** provedor.sair() fica pendente até o teste concluir ou falhar (em ordem). */
  function sairPendente(provedor: ProvedorAuthFalso) {
    provedor.segurarSaidas();
    return {
      concluir: () => {
        provedor.concluirSaida();
      },
      falhar: (erro: Error) => {
        provedor.falharSaida(erro);
      },
    };
  }

  const esperar = () => new Promise((r) => setTimeout(r, 0));

  it.each(['resolve', 'rejeita'] as const)(
    'login de B durante expirarSessao(A): quando o provedor.sair() %s, B continua e devolve false',
    async (fim) => {
      const { auth, provedor } = montar();
      provedor.emitir(ADMIN_PROVEDOR);
      const saida = sairPendente(provedor);

      const expiracao = auth.expirarSessao(auth.geracaoSessao());
      provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
      await auth.entrar('rh@empresa-a.test', 'x');
      await esperar(); // o aviso do provedor sobre B já chegou
      if (fim === 'resolve') saida.concluir();
      else saida.falhar(new Error('signOut falhou'));

      await expect(expiracao).resolves.toBe(false);
      expect(auth.usuario()?.uid).toBe('uid-a');
      expect(auth.estado()).toBe('autenticado');
    },
  );

  it.each(['resolve', 'rejeita'] as const)(
    'B chega por outra aba durante expirarSessao(A): quando o provedor.sair() %s, B continua e devolve false',
    async (fim) => {
      const { auth, provedor } = montar();
      provedor.emitir(ADMIN_PROVEDOR);
      const saida = sairPendente(provedor);

      const expiracao = auth.expirarSessao(auth.geracaoSessao());
      provedor.emitir(EMPRESA_A_PROVEDOR);
      if (fim === 'resolve') saida.concluir();
      else saida.falhar(new Error('signOut falhou'));

      await expect(expiracao).resolves.toBe(false);
      expect(auth.usuario()?.uid).toBe('uid-a');
      expect(auth.estado()).toBe('autenticado');
    },
  );

  it('sem nova sessão, expirarSessao com o provedor.sair() falhando ainda encerra e devolve true', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const saida = sairPendente(provedor);

    const expiracao = auth.expirarSessao(auth.geracaoSessao());
    saida.falhar(new Error('signOut falhou'));

    await expect(expiracao).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
    expect(auth.estado()).toBe('anonimo');
  });

  it('login de B durante sair() de A: quando o provedor.sair() resolve, B continua', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const saida = sairPendente(provedor);

    const saindo = auth.sair();
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
    await auth.entrar('rh@empresa-a.test', 'x');
    await esperar(); // o aviso do provedor sobre B já chegou
    saida.concluir();
    await saindo;

    expect(auth.usuario()?.uid).toBe('uid-a');
    expect(auth.estado()).toBe('autenticado');
  });

  it('B chega por outra aba durante sair() de A: quando o provedor.sair() rejeita, o erro sobe e B continua', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const saida = sairPendente(provedor);

    const saindo = auth.sair();
    provedor.emitir(EMPRESA_A_PROVEDOR);
    saida.falhar(new Error('signOut falhou'));

    await expect(saindo).rejects.toThrow('signOut falhou');
    expect(auth.usuario()?.uid).toBe('uid-a');
    expect(auth.estado()).toBe('autenticado');
  });

  it('expirarSessao libera a trava depois de terminar (uma nova expiração funciona)', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const saida = sairPendente(provedor);
    const primeira = auth.expirarSessao(auth.geracaoSessao());
    provedor.emitir(EMPRESA_A_PROVEDOR);
    saida.falhar(new Error('x'));
    await primeira;

    const segunda = auth.expirarSessao(auth.geracaoSessao());
    saida.concluir();

    await expect(segunda).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
  });
});

describe('AuthService: expiração da sessão atual enquanto a de uma anterior está em voo', () => {
  const esperar = () => new Promise((r) => setTimeout(r, 0));

  /** A ativa, expirarSessao(A) pendente e B entrando pelo caminho pedido. */
  async function bEntraDuranteExpiracaoDeA(via: 'login' | 'outra aba') {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const expiracaoA = auth.expirarSessao(auth.geracaoSessao());
    if (via === 'login') {
      provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
      await auth.entrar('rh@empresa-a.test', 'x');
      await esperar();
    } else {
      provedor.emitir(EMPRESA_A_PROVEDOR);
    }
    return { auth, provedor, expiracaoA };
  }

  it.each(['login', 'outra aba'] as const)(
    'B entra por %s durante expirarSessao(A) pendente e o 401 de B encerra B antes de A concluir',
    async (via) => {
      const { auth, provedor, expiracaoA } = await bEntraDuranteExpiracaoDeA(via);

      const expiracaoB = auth.expirarSessao(auth.geracaoSessao());
      expect(provedor.saidas).toBe(2);
      provedor.concluirSaida(); // A
      await expect(expiracaoA).resolves.toBe(false);
      expect(auth.usuario()?.uid).toBe('uid-a');
      provedor.concluirSaida(); // B

      await expect(expiracaoB).resolves.toBe(true);
      expect(auth.usuario()).toBeNull();
      expect(auth.estado()).toBe('anonimo');
    },
  );

  it.each(['resolve', 'rejeita'] as const)(
    'quando o provedor.sair() de A %s, o fim de A não libera a trava de B (outro 401 de B continua deduplicado)',
    async (fim) => {
      const { auth, provedor, expiracaoA } = await bEntraDuranteExpiracaoDeA('outra aba');
      const geracaoB = auth.geracaoSessao();
      const expiracaoB = auth.expirarSessao(geracaoB);

      if (fim === 'resolve') provedor.concluirSaida();
      else provedor.falharSaida(new Error('signOut falhou'));
      await expiracaoA;
      await expect(auth.expirarSessao(geracaoB)).resolves.toBe(false);
      expect(provedor.saidas).toBe(2);

      provedor.concluirSaida();
      await expect(expiracaoB).resolves.toBe(true);
      expect(auth.usuario()).toBeNull();
    },
  );

  it('B encerrado antes de A concluir: A concluindo depois devolve true e não ressuscita ninguém', async () => {
    const { auth, provedor, expiracaoA } = await bEntraDuranteExpiracaoDeA('outra aba');
    const expiracaoB = auth.expirarSessao(auth.geracaoSessao());
    provedor.concluirSaida(1); // B conclui antes de A
    await expect(expiracaoB).resolves.toBe(true);
    provedor.concluirSaida();

    await expect(expiracaoA).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
    expect(auth.estado()).toBe('anonimo');
  });
});

describe('AuthService: 401 ou erro de token durante uma saída voluntária (sair)', () => {
  const esperar = () => new Promise((r) => setTimeout(r, 0));

  it('expirarSessao(A) durante sair() de A devolve false e não chama o provedor de novo', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const geracaoA = auth.geracaoSessao();

    const saindo = auth.sair();
    const expiracao = auth.expirarSessao(geracaoA);
    await expect(expiracao).resolves.toBe(false);
    expect(provedor.saidas).toBe(1);

    provedor.concluirSaida();
    await saindo;
    expect(auth.usuario()).toBeNull();
    expect(auth.estado()).toBe('anonimo');
  });

  it('se o sair() de A falha, a trava é liberada e um 401 posterior de A encerra a sessão', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const geracaoA = auth.geracaoSessao();

    const saindo = auth.sair();
    provedor.falharSaida(new Error('signOut falhou'));
    await expect(saindo).rejects.toThrow('signOut falhou');
    expect(auth.usuario()?.uid).toBe('uid-admin');

    const expiracao = auth.expirarSessao(geracaoA);
    provedor.concluirSaida();
    await expect(expiracao).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
  });

  it('login de B durante sair() de A pendente: o 401 de B encerra B', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const saindo = auth.sair();
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
    await auth.entrar('rh@empresa-a.test', 'x');
    await esperar();
    const expiracaoB = auth.expirarSessao(auth.geracaoSessao());
    provedor.concluirSaida(); // A
    await saindo;
    expect(auth.usuario()?.uid).toBe('uid-a');
    provedor.concluirSaida(); // B

    await expect(expiracaoB).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
  });

  it('login de B durante sair() de A: quando o provedor.sair() rejeita, o erro sobe e B continua', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const saindo = auth.sair();
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;
    await auth.entrar('rh@empresa-a.test', 'x');
    await esperar();
    provedor.falharSaida(new Error('signOut falhou'));

    await expect(saindo).rejects.toThrow('signOut falhou');
    expect(auth.usuario()?.uid).toBe('uid-a');
    expect(auth.estado()).toBe('autenticado');
  });
});

describe('AuthService: outras intercalações com operações em voo', () => {
  it('outra aba sai durante sair() de A: termina anônimo sem erro', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const saindo = auth.sair();
    provedor.emitir(null);
    provedor.concluirSaida();

    await expect(saindo).resolves.toBeUndefined();
    expect(auth.usuario()).toBeNull();
    expect(auth.estado()).toBe('anonimo');
  });

  it('outra aba sai durante expirarSessao(A): termina anônimo e devolve true', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const expiracao = auth.expirarSessao(auth.geracaoSessao());
    provedor.emitir(null);
    provedor.concluirSaida();

    await expect(expiracao).resolves.toBe(true);
    expect(auth.estado()).toBe('anonimo');
  });

  it('Sair clicado durante expirarSessao(A): as duas terminam e a sessão fica anônima', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const expiracao = auth.expirarSessao(auth.geracaoSessao());
    const saindo = auth.sair();
    provedor.concluirSaida();
    provedor.concluirSaida();

    await expect(expiracao).resolves.toBe(true);
    await expect(saindo).resolves.toBeUndefined();
    expect(auth.usuario()).toBeNull();
    expect(auth.estado()).toBe('anonimo');
  });

  it('renovação do token da mesma conta durante expirarSessao(A) não impede o encerramento', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();

    const expiracao = auth.expirarSessao(auth.geracaoSessao());
    provedor.emitir({ ...ADMIN_PROVEDOR });
    provedor.concluirSaida();

    await expect(expiracao).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
  });

  /** Login de B que fica pendente até o teste resolver ou rejeitar. */
  function entrarPendente(provedor: ProvedorAuthFalso) {
    let resolver: (u: typeof EMPRESA_A_PROVEDOR) => void = () => undefined;
    let rejeitar: (e: Error) => void = () => undefined;
    provedor.entrar = () =>
      new Promise((res, rej) => {
        resolver = res;
        rejeitar = rej;
      });
    return {
      resolver: (u: typeof EMPRESA_A_PROVEDOR) => {
        resolver(u);
      },
      rejeitar: (e: Error) => {
        rejeitar(e);
      },
    };
  }

  it('401 de A com o login de B ainda pendente encerra A e, quando o login conclui, B entra', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    const login = entrarPendente(provedor);

    const entrando = auth.entrar('rh@empresa-a.test', 'x');
    await expect(auth.expirarSessao(auth.geracaoSessao())).resolves.toBe(true);
    expect(auth.usuario()).toBeNull();
    login.resolver(EMPRESA_A_PROVEDOR);
    await entrando;

    expect(auth.usuario()?.uid).toBe('uid-a');
    expect(auth.estado()).toBe('autenticado');
  });

  it('login de B que falha durante expirarSessao(A): o erro sobe e a sessão fica anônima', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(ADMIN_PROVEDOR);
    provedor.segurarSaidas();
    const login = entrarPendente(provedor);

    const expiracao = auth.expirarSessao(auth.geracaoSessao());
    const entrando = auth.entrar('rh@empresa-a.test', 'errada');
    login.rejeitar(new ErroProvedorAuth('auth/invalid-credential'));
    await expect(entrando).rejects.toBeInstanceOf(ErroEntrar);
    provedor.concluirSaida();

    await expect(expiracao).resolves.toBe(true);
    expect(auth.estado()).toBe('anonimo');
  });

  it('401 de uma requisição feita sem sessão não encerra a sessão B que entrou depois', async () => {
    const { auth, provedor } = montar();
    provedor.emitir(null);
    const geracaoAnonima = auth.geracaoSessao();
    provedor.emitir(EMPRESA_A_PROVEDOR);

    await expect(auth.expirarSessao(geracaoAnonima)).resolves.toBe(false);
    expect(provedor.saidas).toBe(0);
    expect(auth.usuario()?.uid).toBe('uid-a');
  });
});
