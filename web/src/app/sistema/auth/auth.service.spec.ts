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
  /** provedor.sair() fica pendente até o teste concluir ou falhar. */
  function sairPendente(provedor: ProvedorAuthFalso) {
    let concluir: () => void = () => undefined;
    let falhar: (erro: Error) => void = () => undefined;
    provedor.sair = () => {
      provedor.saidas++;
      return new Promise<void>((resolver, rejeitar) => {
        concluir = () => {
          resolver();
        };
        falhar = (erro) => {
          rejeitar(erro);
        };
      });
    };
    return {
      concluir: () => {
        concluir();
      },
      falhar: (erro: Error) => {
        falhar(erro);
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
