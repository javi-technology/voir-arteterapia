import type { Auth } from 'firebase-admin/auth';

type AuthAdminInicial = Pick<
  Auth,
  'getUserByEmail' | 'setCustomUserClaims' | 'revokeRefreshTokens'
>;

const USO =
  'Uso: npm run definir-admin -w functions -- --projeto <id-do-projeto> --email <email-do-admin>';

/**
 * Dá o papel `admin` a um usuário que já existe no Firebase Auth. É o único jeito de criar um
 * admin: não existe endpoint para isso. Revoga as sessões para o novo papel valer no próximo login.
 */
export async function definirAdmin(auth: AuthAdminInicial, email: string): Promise<string> {
  const usuario = await auth.getUserByEmail(email);
  if (usuario.customClaims?.['papel'] === 'empresa') {
    throw new Error('Esta conta é de empresa; use outro e-mail para o admin.');
  }
  await auth.setCustomUserClaims(usuario.uid, { papel: 'admin' });
  await auth.revokeRefreshTokens(usuario.uid);
  return usuario.uid;
}

/** Lê `--projeto` e `--email` (ambos obrigatórios: nada de projeto implícito). */
export function lerArgumentos(args: readonly string[]): { projeto: string; email: string } {
  const valor = (nome: string): string | undefined => {
    const i = args.indexOf(nome);
    const v = i >= 0 ? args[i + 1] : undefined;
    return v && !v.startsWith('--') ? v : undefined;
  };
  const projeto = valor('--projeto');
  const email = valor('--email')?.trim().toLowerCase();
  if (!projeto || !email) throw new Error(USO);
  return { projeto, email };
}
