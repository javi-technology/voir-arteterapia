import type { ActionCodeSettings, Auth, UserRecord } from 'firebase-admin/auth';
import { type ContaEmpresa, ErroContas, type ServicoContas } from './contas';

export interface OpcoesContasFirebase {
  /**
   * Para onde a pessoa volta depois de definir a senha (ex.: `https://<domínio>/sistema/entrar`).
   * PENDENTE: domínio do sistema ainda não definido; sem ele, o link usa a página padrão do Firebase.
   */
  urlContinuacao?: string | undefined;
  /** Emulador do Auth em uso (aceita http em localhost). Padrão: FIREBASE_AUTH_EMULATOR_HOST definido. */
  emulador?: boolean;
}

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1']);

/**
 * Valida a URL de volta depois de definir a senha (`URL_DEFINICAO_SENHA`): vazia vira ausente;
 * só `https:` (ou `http:` em localhost/127.0.0.1 com o emulador do Auth), sem usuário ou senha.
 */
export function validarUrlContinuacao(
  valor: string | undefined,
  emulador: boolean,
): string | undefined {
  const limpo = valor?.trim();
  if (!limpo) return undefined;
  let url: URL;
  try {
    url = new URL(limpo);
  } catch {
    throw new Error('URL_DEFINICAO_SENHA inválida.');
  }
  if (url.username || url.password) {
    throw new Error('URL_DEFINICAO_SENHA não pode ter usuário ou senha embutidos.');
  }
  const local = url.protocol === 'http:' && emulador && HOSTS_LOCAIS.has(url.hostname);
  if (url.protocol !== 'https:' && !local) {
    throw new Error('URL_DEFINICAO_SENHA precisa ser https.');
  }
  return limpo;
}

type EstadoClaimsRollback = 'removidas' | 'falhou' | 'nao_aplicadas';

/**
 * Mensagem do erro interno quando o deleteUser falha no rollback: só afirma o que a
 * neutralização confirmou. Leva o uid (para achar a conta) e nunca o e-mail.
 */
export function mensagemFalhaRollback(
  uid: string,
  neutralizacao: { desativada: boolean; claims: EstadoClaimsRollback },
): string {
  const { desativada, claims } = neutralizacao;
  const inicio = `Conta ${uid} não pôde ser removida`;
  if (claims === 'nao_aplicadas') {
    return desativada
      ? `${inicio} no rollback; foi desativada (não havia claims aplicadas).`
      : `${inicio} nem desativada no rollback (não havia claims aplicadas); verifique manualmente.`;
  }
  if (desativada && claims === 'removidas') {
    return `${inicio} no rollback; foi desativada e as claims foram removidas.`;
  }
  if (desativada) {
    return `${inicio} no rollback; foi desativada, mas a remoção das claims falhou.`;
  }
  if (claims === 'removidas') {
    return `${inicio} no rollback; as claims foram removidas, mas a desativação falhou.`;
  }
  return `${inicio} nem neutralizada no rollback; pode estar ativa com claims, verifique manualmente.`;
}

type AuthContas = Pick<
  Auth,
  | 'createUser'
  | 'setCustomUserClaims'
  | 'generatePasswordResetLink'
  | 'listUsers'
  | 'getUser'
  | 'updateUser'
  | 'revokeRefreshTokens'
  | 'deleteUser'
>;

function codigoFirebase(erro: unknown): string | undefined {
  return typeof erro === 'object' && erro !== null && 'code' in erro
    ? String(erro.code)
    : undefined;
}

function comoContaEmpresa(usuario: UserRecord): ContaEmpresa | null {
  const claims = usuario.customClaims ?? {};
  const empresaId: unknown = claims['empresaId'];
  if (
    claims['papel'] !== 'empresa' ||
    typeof empresaId !== 'string' ||
    !empresaId.trim() ||
    !usuario.email
  ) {
    return null;
  }
  return { uid: usuario.uid, email: usuario.email, empresaId, ativa: !usuario.disabled };
}

/** Gestão de contas de empresa sobre o Firebase Auth (Admin SDK). */
export function criarServicoContasFirebase(
  obterAuth: () => AuthContas,
  opcoes: OpcoesContasFirebase = {},
): ServicoContas {
  let auth: AuthContas | undefined;
  const obter = (): AuthContas => (auth ??= obterAuth());
  const emulador = opcoes.emulador ?? !!process.env['FIREBASE_AUTH_EMULATOR_HOST'];
  // Validada no uso (não no boot), para uma configuração errada não derrubar a api inteira.
  const configuracaoLink = (): ActionCodeSettings | undefined => {
    const url = validarUrlContinuacao(opcoes.urlContinuacao, emulador);
    return url ? { url } : undefined;
  };

  const gerarLink = (email: string): Promise<string> =>
    obter().generatePasswordResetLink(email, configuracaoLink());

  async function obterContaEmpresa(uid: string): Promise<ContaEmpresa> {
    let usuario: UserRecord;
    try {
      usuario = await obter().getUser(uid);
    } catch (erro) {
      if (codigoFirebase(erro) === 'auth/user-not-found') {
        throw new ErroContas('conta_nao_encontrada');
      }
      throw erro;
    }
    const conta = comoContaEmpresa(usuario);
    if (!conta) throw new ErroContas('conta_nao_encontrada');
    return conta;
  }

  /**
   * Desfaz uma conta criada pela metade. Com o deleteUser, o erro original segue (ex.: 409).
   * Se o deleteUser falhar, a conta é neutralizada (desativada, sem claims), em best-effort,
   * e o erro vira interno (500), com uma mensagem que só afirma o que foi confirmado.
   */
  async function desfazer(uid: string, claimsAplicadas: boolean): Promise<void> {
    try {
      await obter().deleteUser(uid);
      return;
    } catch (erroRemocao) {
      const desativada = await obter()
        .updateUser(uid, { disabled: true })
        .then(
          () => true,
          () => false,
        );
      let claims: EstadoClaimsRollback = 'nao_aplicadas';
      if (claimsAplicadas) {
        claims = await obter()
          .setCustomUserClaims(uid, null)
          .then(
            () => 'removidas' as const,
            () => 'falhou' as const,
          );
      }
      throw new Error(mensagemFalhaRollback(uid, { desativada, claims }), {
        cause: erroRemocao,
      });
    }
  }

  return {
    async criarContaEmpresa({ email, empresaId }, opcoes = {}) {
      configuracaoLink(); // falha antes de criar o usuário se a URL estiver errada
      let usuario: UserRecord;
      try {
        // Falha fechada: nasce desativado e sem senha (a pessoa define pelo link). Só é ativado
        // no fim, depois da revalidação, das claims e do link.
        usuario = await obter().createUser({ email, emailVerified: false, disabled: true });
      } catch (erro) {
        if (codigoFirebase(erro) === 'auth/email-already-exists') {
          throw new ErroContas('email_em_uso');
        }
        if (codigoFirebase(erro) === 'auth/invalid-email') {
          throw new ErroContas('email_invalido');
        }
        throw erro;
      }
      const uid = usuario.uid;
      let claimsAplicadas = false;
      let linkDefinicaoSenha: string;
      try {
        await opcoes.revalidarAntesDoLink?.();
        claimsAplicadas = true; // pode ter aplicado mesmo se a chamada falhar
        await obter().setCustomUserClaims(uid, { papel: 'empresa', empresaId });
        linkDefinicaoSenha = await gerarLink(email);
        await obter().updateUser(uid, { disabled: false });
      } catch (erro) {
        // Recusada na revalidação, sem claims, sem link ou sem ativação, a conta ficaria órfã e
        // bloquearia o e-mail.
        await desfazer(uid, claimsAplicadas);
        throw erro;
      }
      return {
        conta: { uid, email, empresaId, ativa: true },
        linkDefinicaoSenha,
      };
    },

    async listarContasEmpresa(filtro = {}) {
      const contas: ContaEmpresa[] = [];
      let pagina: string | undefined;
      do {
        const resultado = await obter().listUsers(1000, pagina);
        for (const usuario of resultado.users) {
          const conta = comoContaEmpresa(usuario);
          if (conta && (!filtro.empresaId || conta.empresaId === filtro.empresaId)) {
            contas.push(conta);
          }
        }
        pagina = resultado.pageToken;
      } while (pagina);
      return contas;
    },

    async definirAtiva(uid, ativa) {
      const conta = await obterContaEmpresa(uid);
      await obter().updateUser(uid, { disabled: !ativa });
      if (!ativa) await obter().revokeRefreshTokens(uid);
      return { ...conta, ativa };
    },

    async gerarLinkDefinicaoSenha(uid) {
      const conta = await obterContaEmpresa(uid);
      return gerarLink(conta.email);
    },
  };
}
