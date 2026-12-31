/**
 * Só para testes: Auth falso com estado, para conferir que nenhuma falha na criação de conta
 * deixa um usuário ATIVO e COM claims (`exposta`). Cada método é um `vi.fn`-compatível simples;
 * os testes trocam o comportamento com `falhar`.
 */
export interface UsuarioFalso {
  disabled: boolean;
  claims: Record<string, unknown> | null;
}

type Metodo =
  'createUser' | 'setCustomUserClaims' | 'generatePasswordResetLink' | 'updateUser' | 'deleteUser';

export function criarAuthContasFalso() {
  const usuarios = new Map<string, UsuarioFalso>();
  const chamadas: string[] = [];
  const falhas = new Map<string, (args: unknown[]) => boolean>();
  let exposta = false;

  const conferir = (): void => {
    for (const u of usuarios.values()) {
      if (!u.disabled && u.claims && Object.keys(u.claims).length > 0) exposta = true;
    }
  };

  /** Registra a chamada, falha se pedido e aplica o efeito. */
  const metodo =
    <A extends unknown[], R>(nome: Metodo, efeito: (...args: A) => R) =>
    (...args: A): Promise<R> => {
      chamadas.push(nome);
      const falha = falhas.get(nome);
      if (falha?.(args)) return Promise.reject(new Error(`${nome} falhou`));
      const r = efeito(...args);
      conferir();
      return Promise.resolve(r);
    };

  const auth = {
    createUser: metodo('createUser', (p: { email?: string; disabled?: boolean }) => {
      usuarios.set('novo', { disabled: p.disabled ?? false, claims: null });
      return { uid: 'novo' };
    }),
    setCustomUserClaims: metodo(
      'setCustomUserClaims',
      (uid: string, claims: Record<string, unknown> | null) => {
        const u = usuarios.get(uid);
        if (u) u.claims = claims;
      },
    ),
    generatePasswordResetLink: metodo('generatePasswordResetLink', () => 'https://link?oobCode=1'),
    updateUser: metodo('updateUser', (uid: string, p: { disabled?: boolean }) => {
      const u = usuarios.get(uid);
      if (u && p.disabled !== undefined) u.disabled = p.disabled;
      return { uid };
    }),
    deleteUser: metodo('deleteUser', (uid: string) => {
      usuarios.delete(uid);
    }),
    listUsers: () => Promise.resolve({ users: [] }),
    getUser: () => Promise.reject(new Error('não usado')),
    revokeRefreshTokens: () => Promise.resolve(),
  };

  return {
    auth,
    usuarios,
    chamadas,
    /** Faz o método falhar (sempre, ou quando `quando(args)` for verdadeiro). */
    falhar(nome: Metodo, quando: (args: unknown[]) => boolean = () => true): void {
      falhas.set(nome, quando);
    },
    /** Algum usuário ficou ativo e com claims em algum momento. */
    get exposta(): boolean {
      return exposta;
    },
  };
}
