import type { ActionCodeSettings, Auth, UserRecord } from 'firebase-admin/auth';
import { type ContaEmpresa, ErroContas, type ServicoContas } from './contas';

export interface OpcoesContasFirebase {
  /**
   * Para onde a pessoa volta depois de definir a senha (ex.: `https://<domínio>/sistema/entrar`).
   * PENDENTE: domínio do sistema ainda não definido; sem ele, o link usa a página padrão do Firebase.
   */
  urlContinuacao?: string | undefined;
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
>;

function codigoFirebase(erro: unknown): string | undefined {
  return typeof erro === 'object' && erro !== null && 'code' in erro
    ? String((erro as { code: unknown }).code)
    : undefined;
}

function comoContaEmpresa(usuario: UserRecord): ContaEmpresa | null {
  const claims = usuario.customClaims ?? {};
  const empresaId: unknown = claims['empresaId'];
  if (claims['papel'] !== 'empresa' || typeof empresaId !== 'string' || !usuario.email) {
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
  const configuracaoLink: ActionCodeSettings | undefined = opcoes.urlContinuacao
    ? { url: opcoes.urlContinuacao }
    : undefined;

  const gerarLink = (email: string): Promise<string> =>
    obter().generatePasswordResetLink(email, configuracaoLink);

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

  return {
    async criarContaEmpresa({ email, empresaId }) {
      let usuario: UserRecord;
      try {
        // Sem senha: a pessoa define a própria pelo link. Até lá, a conta não entra.
        usuario = await obter().createUser({ email, emailVerified: false, disabled: false });
      } catch (erro) {
        if (codigoFirebase(erro) === 'auth/email-already-exists') {
          throw new ErroContas('email_em_uso');
        }
        throw erro;
      }
      await obter().setCustomUserClaims(usuario.uid, { papel: 'empresa', empresaId });
      const linkDefinicaoSenha = await gerarLink(email);
      return {
        conta: { uid: usuario.uid, email, empresaId, ativa: true },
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
