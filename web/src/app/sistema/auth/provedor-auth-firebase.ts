import type { ConfigFirebase, ObterConfigFirebase } from '../config';
import type { ProvedorAuth } from './provedor-auth';
import { ErroProvedorAuth, type UsuarioProvedor } from './provedor-auth.tipos';

type ModuloAuth = typeof import('firebase/auth');
type Auth = import('firebase/auth').Auth;

/** SDK do Auth já carregado e inicializado. */
export interface SdkCarregado {
  auth: Auth;
  sdk: ModuloAuth;
}

/** Carrega o Firebase sob demanda (fora do bundle inicial) e liga o emulador, se houver. */
async function carregarSdkPadrao(config: ConfigFirebase): Promise<SdkCarregado> {
  const [{ initializeApp, getApps, getApp }, sdk] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
  ]);
  const { emuladorAuth, ...opcoes } = config;
  const app = getApps().length ? getApp() : initializeApp(opcoes);
  const auth = sdk.getAuth(app);
  if (emuladorAuth) sdk.connectAuthEmulator(auth, emuladorAuth, { disableWarnings: true });
  return { auth, sdk };
}

/**
 * Adaptador fino do Firebase Auth (SDK web). O SDK é carregado sob demanda, só quando o
 * sistema é aberto, para não pesar no site institucional.
 */
export class ProvedorAuthFirebase implements ProvedorAuth {
  private carregado: Promise<SdkCarregado> | undefined;

  constructor(
    private readonly obterConfig: ObterConfigFirebase,
    private readonly carregarSdk: (
      config: ConfigFirebase,
    ) => Promise<SdkCarregado> = carregarSdkPadrao,
  ) {}

  /**
   * Uma carga por vez (configuração e SDK); se falhar, sai do cache para a próxima chamada
   * tentar de novo.
   */
  private carregar(): Promise<SdkCarregado> {
    this.carregado ??= this.obterConfig()
      .then((config) => this.carregarSdk(config))
      .catch((erro: unknown) => {
        this.carregado = undefined;
        throw erro;
      });
    return this.carregado;
  }

  /**
   * Avisa a sessão atual e cada mudança. Só o resultado do último evento vale (contador de
   * sequência), nada é avisado depois de cancelar, e falha ao carregar o SDK avisa `null`
   * (falha fechada: sem sessão).
   */
  observar(ouvinte: (usuario: UsuarioProvedor | null) => void): () => void {
    let cancelar: (() => void) | undefined;
    let ativo = true;
    let sequencia = 0;
    this.carregar().then(
      ({ auth, sdk }) => {
        if (!ativo) return;
        cancelar = sdk.onIdTokenChanged(auth, (usuario) => {
          const atual = ++sequencia;
          const vigente = () => ativo && atual === sequencia;
          if (!usuario) {
            ouvinte(null);
            return;
          }
          usuario.getIdTokenResult().then(
            (resultado) => {
              if (vigente()) {
                ouvinte({ uid: usuario.uid, email: usuario.email, claims: resultado.claims });
              }
            },
            () => {
              if (vigente()) ouvinte(null);
            },
          );
        });
      },
      () => {
        if (ativo) ouvinte(null);
      },
    );
    return () => {
      ativo = false;
      cancelar?.();
    };
  }

  async entrar(email: string, senha: string): Promise<UsuarioProvedor> {
    const { auth, sdk } = await this.carregar();
    try {
      const { user } = await sdk.signInWithEmailAndPassword(auth, email, senha);
      const resultado = await user.getIdTokenResult();
      return { uid: user.uid, email: user.email, claims: resultado.claims };
    } catch (erro) {
      const codigo =
        typeof erro === 'object' && erro !== null && 'code' in erro ? String(erro.code) : 'erro';
      throw new ErroProvedorAuth(codigo);
    }
  }

  async sair(): Promise<void> {
    const { auth, sdk } = await this.carregar();
    await sdk.signOut(auth);
  }

  async obterToken(): Promise<string | null> {
    const { auth } = await this.carregar();
    return (await auth.currentUser?.getIdToken()) ?? null;
  }
}
