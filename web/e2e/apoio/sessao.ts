import type { Page, Route } from '@playwright/test';

/**
 * Sessão de teste no navegador pelo fluxo real de login da #2: a tela /sistema/entrar chama o
 * Firebase Auth (SDK web apontado para o emulador) e aqui as respostas do emulador são simuladas
 * com `page.route`. O ID token é um JWT sem assinatura, como o que o emulador emite, com as
 * custom claims do papel. Nada sai da máquina e nenhuma conta real é usada.
 */
export type PapelTeste = 'admin' | 'empresa';

const USUARIOS: Record<PapelTeste, { uid: string; email: string; claims: object }> = {
  admin: { uid: 'u-admin', email: 'admin@voir.test', claims: { papel: 'admin' } },
  empresa: {
    uid: 'u-empresa-a',
    email: 'rh@empresa-a.test',
    claims: { papel: 'empresa', empresaId: 'emp-a' },
  },
};

const base64url = (valor: object) => Buffer.from(JSON.stringify(valor)).toString('base64url');

export function tokenDeTeste(papel: PapelTeste): string {
  const { uid, email, claims } = USUARIOS[papel];
  const agora = Math.floor(Date.now() / 1000);
  const corpo = {
    iss: 'https://securetoken.google.com/demo-voirarteterapia',
    aud: 'demo-voirarteterapia',
    auth_time: agora,
    user_id: uid,
    sub: uid,
    iat: agora,
    exp: agora + 3600,
    email,
    email_verified: true,
    firebase: { identities: { email: [email] }, sign_in_provider: 'password' },
    ...claims,
  };
  return `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(corpo)}.`;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

/** Faz login como `papel` e termina na `url` pedida (o login devolve ao `retorno`). */
export async function entrarComo(page: Page, papel: PapelTeste, url: string): Promise<void> {
  const { uid, email } = USUARIOS[papel];
  const idToken = tokenDeTeste(papel);
  const responder = async (rota: Route, corpo: object) => {
    if (rota.request().method() === 'OPTIONS') {
      await rota.fulfill({ status: 204, headers: CORS });
      return;
    }
    await rota.fulfill({ status: 200, headers: CORS, json: corpo });
  };
  await page.route('**/identitytoolkit.googleapis.com/**', (rota) => {
    const caminho = new URL(rota.request().url()).pathname;
    if (caminho.endsWith('accounts:signInWithPassword')) {
      return responder(rota, {
        kind: 'identitytoolkit#VerifyPasswordResponse',
        localId: uid,
        email,
        idToken,
        refreshToken: `refresh-${uid}`,
        expiresIn: '3600',
        registered: true,
      });
    }
    return responder(rota, {
      kind: 'identitytoolkit#GetAccountInfoResponse',
      users: [{ localId: uid, email, emailVerified: true, providerUserInfo: [] }],
    });
  });
  await page.route('**/securetoken.googleapis.com/**', (rota) =>
    responder(rota, {
      id_token: idToken,
      refresh_token: `refresh-${uid}`,
      expires_in: '3600',
      user_id: uid,
    }),
  );

  await page.goto(`/sistema/entrar?retorno=${encodeURIComponent(url)}`);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('senha-de-teste');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((destino) => destino.pathname === url);
}

/** Claims do JWT enviado em `Authorization: Bearer <token>` (para conferir o papel). */
export function claimsDoBearer(cabecalho: string | undefined): unknown {
  const corpo = /^Bearer [^.]+\.([^.]+)\./.exec(cabecalho ?? '')?.[1];
  return corpo ? JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')) : null;
}
