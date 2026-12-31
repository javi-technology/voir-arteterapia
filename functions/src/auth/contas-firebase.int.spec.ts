import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import request from 'supertest';
import { createApp } from '../app';
import { RepositorioEmpresasEmMemoria } from '../dominio/repositorio-memoria';
import { ErroContas } from './contas';
import { criarVerificadorFalso, TOKENS_TESTE } from './verificador-falso';
import { criarServicoContasFirebase } from './contas-firebase';
import { criarVerificadorFirebase } from './verificador-firebase';

const PROJECT_ID = 'demo-voirarteterapia';

async function limparContas(): Promise<void> {
  const host = process.env['FIREBASE_AUTH_EMULATOR_HOST'];
  await fetch(`http://${String(host)}/emulator/v1/projects/${PROJECT_ID}/accounts`, {
    method: 'DELETE',
  });
}

describe('ServicoContas no Firebase Auth (emulador)', () => {
  let app: App;
  let auth: Auth;

  beforeAll(() => {
    if (!process.env['FIREBASE_AUTH_EMULATOR_HOST']) {
      throw new Error('Rode com o emulador do Auth: npm run test:integracao');
    }
    app = initializeApp({ projectId: PROJECT_ID }, 'contas-int');
    auth = getAuth(app);
  });

  afterAll(async () => {
    await deleteApp(app);
  });

  beforeEach(async () => {
    await limparContas();
  });

  function servico() {
    return criarServicoContasFirebase(() => auth);
  }

  it('cria a conta de empresa com claims de empresa e devolve o link de definição de senha', async () => {
    const { conta, linkDefinicaoSenha } = await servico().criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });

    expect(conta).toEqual({
      uid: expect.any(String) as string,
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
      ativa: true,
    });
    expect(linkDefinicaoSenha).toMatch(/mode=resetPassword/);
    expect(linkDefinicaoSenha).toMatch(/oobCode=/);
    const usuario = await auth.getUser(conta.uid);
    expect(usuario.customClaims).toEqual({ papel: 'empresa', empresaId: 'emp-a' });
    expect(usuario.passwordHash).toBeUndefined();
  });

  it('o link só pode ser usado uma vez (o segundo uso é recusado)', async () => {
    const { linkDefinicaoSenha } = await servico().criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });
    const oobCode = new URL(linkDefinicaoSenha).searchParams.get('oobCode');
    const host = String(process.env['FIREBASE_AUTH_EMULATOR_HOST']);
    const definir = (senha: string) =>
      fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oobCode, newPassword: senha }),
      });

    expect((await definir('Primeira-senha-1')).ok).toBe(true);
    expect((await definir('Segunda-senha-2')).ok).toBe(false);
  });

  it('usa a URL de continuação configurada no link, quando houver', async () => {
    const comUrl = criarServicoContasFirebase(() => auth, {
      urlContinuacao: 'https://sistema.exemplo.test/sistema/entrar',
    });

    const { linkDefinicaoSenha } = await comUrl.criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });

    expect(decodeURIComponent(linkDefinicaoSenha)).toContain(
      'continueUrl=https://sistema.exemplo.test/sistema/entrar',
    );
  });

  it('recusa e-mail já usado por outra conta', async () => {
    await servico().criarContaEmpresa({ email: 'rh@empresa-a.test', empresaId: 'emp-a' });

    await expect(
      servico().criarContaEmpresa({ email: 'rh@empresa-a.test', empresaId: 'emp-b' }),
    ).rejects.toEqual(new ErroContas('email_em_uso'));
  });

  it('lista só contas de empresa (nunca admins), com filtro opcional por empresa', async () => {
    const admin = await auth.createUser({ email: 'admin@voir.test' });
    await auth.setCustomUserClaims(admin.uid, { papel: 'admin' });
    await auth.createUser({ email: 'sem-papel@x.test' });
    await servico().criarContaEmpresa({ email: 'a1@empresa-a.test', empresaId: 'emp-a' });
    await servico().criarContaEmpresa({ email: 'a2@empresa-a.test', empresaId: 'emp-a' });
    await servico().criarContaEmpresa({ email: 'b1@empresa-b.test', empresaId: 'emp-b' });

    const todas = await servico().listarContasEmpresa();
    const soA = await servico().listarContasEmpresa({ empresaId: 'emp-a' });

    expect(todas.map((c) => c.email).sort()).toEqual([
      'a1@empresa-a.test',
      'a2@empresa-a.test',
      'b1@empresa-b.test',
    ]);
    expect(soA.map((c) => c.email).sort()).toEqual(['a1@empresa-a.test', 'a2@empresa-a.test']);
  });

  it('desativa a conta e revoga as sessões abertas; depois reativa', async () => {
    const { conta } = await servico().criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });

    const desativada = await servico().definirAtiva(conta.uid, false);

    expect(desativada.ativa).toBe(false);
    const usuario = await auth.getUser(conta.uid);
    expect(usuario.disabled).toBe(true);
    expect(usuario.tokensValidAfterTime).toBeDefined();

    const reativada = await servico().definirAtiva(conta.uid, true);
    expect(reativada.ativa).toBe(true);
    expect((await auth.getUser(conta.uid)).disabled).toBe(false);
  });

  it('gera um novo link de definição de senha para conta de empresa', async () => {
    const { conta } = await servico().criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });

    await expect(servico().gerarLinkDefinicaoSenha(conta.uid)).resolves.toMatch(/oobCode=/);
  });

  it('não altera nem gera link para admin (conta_nao_encontrada)', async () => {
    const admin = await auth.createUser({ email: 'admin@voir.test' });
    await auth.setCustomUserClaims(admin.uid, { papel: 'admin' });

    await expect(servico().definirAtiva(admin.uid, false)).rejects.toEqual(
      new ErroContas('conta_nao_encontrada'),
    );
    await expect(servico().gerarLinkDefinicaoSenha(admin.uid)).rejects.toEqual(
      new ErroContas('conta_nao_encontrada'),
    );
    expect((await auth.getUser(admin.uid)).disabled).toBe(false);
  });

  it('responde conta_nao_encontrada para uid inexistente', async () => {
    await expect(servico().definirAtiva('nao-existe', false)).rejects.toEqual(
      new ErroContas('conta_nao_encontrada'),
    );
  });

  it('desativar revoga na hora um ID token ainda válido (o verificador da api recusa)', async () => {
    const host = String(process.env['FIREBASE_AUTH_EMULATOR_HOST']);
    const rest = (caminho: string, corpo: object) =>
      fetch(`http://${host}/identitytoolkit.googleapis.com/v1/${caminho}?key=demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      }).then((r) => r.json() as Promise<Record<string, unknown>>);
    const { conta, linkDefinicaoSenha } = await servico().criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });
    const oobCode = new URL(linkDefinicaoSenha).searchParams.get('oobCode');
    await rest('accounts:resetPassword', { oobCode, newPassword: 'Senha-forte-1' });
    const login = await rest('accounts:signInWithPassword', {
      email: 'rh@empresa-a.test',
      password: 'Senha-forte-1',
      returnSecureToken: true,
    });
    const idToken = String(login['idToken']);
    const verificador = criarVerificadorFirebase(() => auth);
    await expect(verificador.verificar(idToken)).resolves.toMatchObject({ empresaId: 'emp-a' });

    // tokensValidAfterTime tem resolução de segundos: espera virar o segundo do token.
    await new Promise((r) => setTimeout(r, 1100));
    await servico().definirAtiva(conta.uid, false);

    await expect(verificador.verificar(idToken)).rejects.toThrow();
  });

  // Falha fechada (QA da Lupa): o encerramento cai logo depois do createUser.
  function cenarioCorrida(deleteUserFalha: boolean) {
    const repo = new RepositorioEmpresasEmMemoria();
    repo.semear({
      id: 'emp-a',
      nomeFantasia: 'A',
      razaoSocial: 'A Ltda',
      cnpj: null,
      contatoNome: 'C',
      contatoEmail: 'c@a.test',
      ativa: true,
      criadaEm: '2027-01-01T00:00:00.000Z',
    });
    const authComCorrida = {
      createUser: async (p: Parameters<Auth['createUser']>[0]) => {
        const u = await auth.createUser(p);
        await repo.alterarEmpresa('emp-a', { ativa: false });
        return u;
      },
      setCustomUserClaims: auth.setCustomUserClaims.bind(auth),
      generatePasswordResetLink: auth.generatePasswordResetLink.bind(auth),
      listUsers: auth.listUsers.bind(auth),
      getUser: auth.getUser.bind(auth),
      updateUser: auth.updateUser.bind(auth),
      revokeRefreshTokens: auth.revokeRefreshTokens.bind(auth),
      deleteUser: deleteUserFalha
        ? () => Promise.reject(new Error('deleteUser indisponível'))
        : auth.deleteUser.bind(auth),
    };
    const app = createApp({
      verificador: criarVerificadorFalso(),
      repositorioEmpresas: repo,
      contas: criarServicoContasFirebase(() => authComCorrida),
    });
    return request(app)
      .post('/api/admin/contas')
      .set('Authorization', `Bearer ${TOKENS_TESTE.admin}`)
      .send({ email: 'corrida@empresa-a.test', empresaId: 'emp-a' });
  }

  it('corrida (QA da Lupa): empresa encerrada enquanto o Auth cria a conta dá 409 e a conta é desfeita', async () => {
    const res = await cenarioCorrida(false);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ erro: 'empresa_inativa' });
    await expect(auth.getUserByEmail('corrida@empresa-a.test')).rejects.toMatchObject({
      code: 'auth/user-not-found',
    });
  });

  it('corrida com deleteUser falhando: 500 e a conta fica desativada e sem claims', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await cenarioCorrida(true);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ erro: 'erro_interno' });
    const usuario = await auth.getUserByEmail('corrida@empresa-a.test');
    expect(usuario.disabled).toBe(true);
    expect(usuario.customClaims ?? {}).toEqual({});
    log.mockRestore();
  });

  it('link falhando e deleteUser falhando: a conta fica desativada e sem claims', async () => {
    const quebrado = criarServicoContasFirebase(() => ({
      createUser: auth.createUser.bind(auth),
      setCustomUserClaims: auth.setCustomUserClaims.bind(auth),
      generatePasswordResetLink: () => Promise.reject(new Error('link falhou')),
      listUsers: auth.listUsers.bind(auth),
      getUser: auth.getUser.bind(auth),
      updateUser: auth.updateUser.bind(auth),
      revokeRefreshTokens: auth.revokeRefreshTokens.bind(auth),
      deleteUser: () => Promise.reject(new Error('deleteUser indisponível')),
    }));

    const erro: unknown = await quebrado
      .criarContaEmpresa({ email: 'rh@empresa-a.test', empresaId: 'emp-a' })
      .catch((e: unknown) => e);

    expect(erro).not.toBeInstanceOf(ErroContas);
    const usuario = await auth.getUserByEmail('rh@empresa-a.test');
    expect(usuario.disabled).toBe(true);
    expect(usuario.customClaims ?? {}).toEqual({});
  });

  it('fluxo normal: o usuário nasce desativado, o link é gerado antes de ativar e funciona depois', async () => {
    const estados: { etapa: string; disabled: boolean }[] = [];
    const observado = criarServicoContasFirebase(() => ({
      createUser: auth.createUser.bind(auth),
      setCustomUserClaims: auth.setCustomUserClaims.bind(auth),
      generatePasswordResetLink: async (
        email: string,
        s?: Parameters<Auth['generatePasswordResetLink']>[1],
      ) => {
        const u = await auth.getUserByEmail(email);
        estados.push({ etapa: 'link', disabled: u.disabled });
        return auth.generatePasswordResetLink(email, s);
      },
      listUsers: auth.listUsers.bind(auth),
      getUser: auth.getUser.bind(auth),
      updateUser: auth.updateUser.bind(auth),
      revokeRefreshTokens: auth.revokeRefreshTokens.bind(auth),
      deleteUser: auth.deleteUser.bind(auth),
    }));

    const { conta, linkDefinicaoSenha } = await observado.criarContaEmpresa({
      email: 'rh@empresa-a.test',
      empresaId: 'emp-a',
    });

    expect(estados).toEqual([{ etapa: 'link', disabled: true }]);
    const usuario = await auth.getUser(conta.uid);
    expect(usuario.disabled).toBe(false);
    expect(usuario.customClaims).toEqual({ papel: 'empresa', empresaId: 'emp-a' });
    const host = String(process.env['FIREBASE_AUTH_EMULATOR_HOST']);
    const rest = (caminho: string, corpo: object) =>
      fetch(`http://${host}/identitytoolkit.googleapis.com/v1/${caminho}?key=demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      });
    const oobCode = new URL(linkDefinicaoSenha).searchParams.get('oobCode');
    expect(
      (await rest('accounts:resetPassword', { oobCode, newPassword: 'Senha-forte-1' })).ok,
    ).toBe(true);
    const login = await rest('accounts:signInWithPassword', {
      email: 'rh@empresa-a.test',
      password: 'Senha-forte-1',
      returnSecureToken: true,
    });
    expect(login.ok).toBe(true);
  });
});
