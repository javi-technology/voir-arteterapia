import type { UsuarioProvedor } from './provedor-auth';
import { ProvedorAuthFirebase, type SdkCarregado } from './provedor-auth-firebase';

const DADOS_CONFIG = { apiKey: 'k', authDomain: 'd', projectId: 'demo' };
const CONFIG = () => Promise.resolve(DADOS_CONFIG);

interface Pendente {
  resolver: (claims: Record<string, unknown>) => void;
  rejeitar: (erro: unknown) => void;
}

/** Usuário do SDK cujo getIdTokenResult fica pendente até o teste resolver. */
function usuarioSdk(uid: string, pendentes: Pendente[]) {
  return {
    uid,
    email: `${uid}@x.test`,
    getIdTokenResult: () =>
      new Promise<{ claims: Record<string, unknown> }>((resolver, rejeitar) => {
        pendentes.push({
          resolver: (claims) => {
            resolver({ claims });
          },
          rejeitar,
        });
      }),
  };
}

function sdkFalso() {
  let disparar: ((usuario: unknown) => void) | undefined;
  const cancelar = vi.fn();
  const sdk = {
    onIdTokenChanged: vi.fn((_auth: unknown, cb: (usuario: unknown) => void) => {
      disparar = cb;
      return cancelar;
    }),
    signInWithEmailAndPassword: vi.fn(),
    signOut: vi.fn(),
  };
  const carregado = { auth: { currentUser: null }, sdk } as unknown as SdkCarregado;
  return {
    carregado,
    cancelar,
    disparar: (usuario: unknown) => {
      disparar?.(usuario);
    },
  };
}

const esperar = () => new Promise((r) => setTimeout(r, 0));

describe('ProvedorAuthFirebase.observar', () => {
  it('descarta o resultado atrasado de uma sessão já encerrada (logout no meio)', async () => {
    const falso = sdkFalso();
    const provedor = new ProvedorAuthFirebase(CONFIG, () => Promise.resolve(falso.carregado));
    const recebidos: (UsuarioProvedor | null)[] = [];
    const pendentes: Pendente[] = [];
    provedor.observar((u) => recebidos.push(u));
    await esperar();

    falso.disparar(usuarioSdk('a', pendentes));
    falso.disparar(null);
    pendentes[0]?.resolver({ papel: 'admin' });
    await esperar();

    expect(recebidos).toEqual([null]);
  });

  it('na troca de conta, só vale o resultado da última (mesmo se a anterior resolver depois)', async () => {
    const falso = sdkFalso();
    const provedor = new ProvedorAuthFirebase(CONFIG, () => Promise.resolve(falso.carregado));
    const recebidos: (UsuarioProvedor | null)[] = [];
    const pendentes: Pendente[] = [];
    provedor.observar((u) => recebidos.push(u));
    await esperar();

    falso.disparar(usuarioSdk('a', pendentes));
    falso.disparar(usuarioSdk('b', pendentes));
    pendentes[1]?.resolver({ papel: 'empresa', empresaId: 'emp-b' });
    await esperar();
    pendentes[0]?.resolver({ papel: 'admin' });
    await esperar();

    expect(recebidos.map((u) => u?.uid)).toEqual(['b']);
  });

  it('erro atrasado de uma sessão anterior também é descartado', async () => {
    const falso = sdkFalso();
    const provedor = new ProvedorAuthFirebase(CONFIG, () => Promise.resolve(falso.carregado));
    const recebidos: (UsuarioProvedor | null)[] = [];
    const pendentes: Pendente[] = [];
    provedor.observar((u) => recebidos.push(u));
    await esperar();

    falso.disparar(usuarioSdk('a', pendentes));
    falso.disparar(usuarioSdk('b', pendentes));
    pendentes[1]?.resolver({ papel: 'admin' });
    await esperar();
    pendentes[0]?.rejeitar(new Error('rede'));
    await esperar();

    expect(recebidos.map((u) => u?.uid)).toEqual(['b']);
  });

  it('não avisa nada depois de cancelar a inscrição', async () => {
    const falso = sdkFalso();
    const provedor = new ProvedorAuthFirebase(CONFIG, () => Promise.resolve(falso.carregado));
    const recebidos: (UsuarioProvedor | null)[] = [];
    const pendentes: Pendente[] = [];
    const cancelar = provedor.observar((u) => recebidos.push(u));
    await esperar();

    falso.disparar(usuarioSdk('a', pendentes));
    cancelar();
    pendentes[0]?.resolver({ papel: 'admin' });
    await esperar();

    expect(recebidos).toEqual([]);
    expect(falso.cancelar).toHaveBeenCalled();
  });

  it('falha ao carregar o SDK fecha a sessão (avisa null) e permite tentar de novo', async () => {
    const falso = sdkFalso();
    const carregar = vi
      .fn<() => Promise<SdkCarregado>>()
      .mockRejectedValueOnce(new Error('chunk'))
      .mockResolvedValue(falso.carregado);
    const provedor = new ProvedorAuthFirebase(CONFIG, carregar);
    const recebidos: (UsuarioProvedor | null)[] = [];

    provedor.observar((u) => recebidos.push(u));
    await esperar();
    expect(recebidos).toEqual([null]);

    await provedor.sair();
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('falha ao carregar depois de cancelar não avisa ninguém', async () => {
    const provedor = new ProvedorAuthFirebase(CONFIG, () => Promise.reject(new Error('chunk')));
    const recebidos: (UsuarioProvedor | null)[] = [];

    provedor.observar((u) => recebidos.push(u))();
    await esperar();

    expect(recebidos).toEqual([]);
  });

  it('falha ao obter a configuração fecha a sessão (avisa null) e permite tentar de novo', async () => {
    const falso = sdkFalso();
    const obterConfig = vi
      .fn<typeof CONFIG>()
      .mockRejectedValueOnce(new Error('init.json indisponível'))
      .mockResolvedValue(DADOS_CONFIG);
    const carregar = vi.fn(() => Promise.resolve(falso.carregado));
    const provedor = new ProvedorAuthFirebase(obterConfig, carregar);
    const recebidos: (UsuarioProvedor | null)[] = [];

    provedor.observar((u) => recebidos.push(u));
    await esperar();
    expect(recebidos).toEqual([null]);
    expect(carregar).not.toHaveBeenCalled();

    await provedor.sair();
    expect(obterConfig).toHaveBeenCalledTimes(2);
    expect(carregar).toHaveBeenCalledWith(DADOS_CONFIG);
  });
});
