import type { ConfigFirebase } from '../config';
import type { ProvedorAuth } from './provedor-auth';
import { ErroProvedorAuth, type UsuarioProvedor } from './provedor-auth.tipos';

type ModuloAuth = typeof import('firebase/auth');
type Auth = import('firebase/auth').Auth;

/**
 * Adaptador fino do Firebase Auth (SDK web). O SDK é carregado sob demanda, só quando o
 * sistema é aberto, para não pesar no site institucional.
 */
export class ProvedorAuthFirebase implements ProvedorAuth {
  private carregado: Promise<{ auth: Auth; sdk: ModuloAuth }> | undefined;

  constructor(private readonly config: ConfigFirebase) {}

  private carregar(): Promise<{ auth: Auth; sdk: ModuloAuth }> {
    this.carregado ??= (async () => {
      const [{ initializeApp, getApps, getApp }, sdk] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      const { emuladorAuth, ...opcoes } = this.config;
      const app = getApps().length ? getApp() : initializeApp(opcoes);
      const auth = sdk.getAuth(app);
      if (emuladorAuth) sdk.connectAuthEmulator(auth, emuladorAuth, { disableWarnings: true });
      return { auth, sdk };
    })();
    return this.carregado;
  }

  observar(ouvinte: (usuario: UsuarioProvedor | null) => void): () => void {
    let cancelar: (() => void) | undefined;
    let ativo = true;
    void this.carregar().then(({ auth, sdk }) => {
      if (!ativo) return;
      cancelar = sdk.onIdTokenChanged(auth, (usuario) => {
        if (!usuario) {
          ouvinte(null);
          return;
        }
        void usuario.getIdTokenResult().then(
          (resultado) => {
            ouvinte({ uid: usuario.uid, email: usuario.email, claims: resultado.claims });
          },
          () => {
            ouvinte(null);
          },
        );
      });
    });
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
