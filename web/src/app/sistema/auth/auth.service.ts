import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ErroProvedorAuth, ProvedorAuth, type UsuarioProvedor } from './provedor-auth';

export type Papel = 'admin' | 'empresa';
export type EstadoSessao = 'carregando' | 'anonimo' | 'autenticado';

/** Usuário da sessão. `papel: null` = autenticado, mas sem papel válido (sem acesso). */
export interface UsuarioSessao {
  uid: string;
  email: string | null;
  papel: Papel | null;
  empresaId?: string;
}

export type CodigoErroEntrar =
  | 'credenciais_invalidas'
  | 'conta_desativada'
  | 'muitas_tentativas'
  | 'sem_conexao'
  | 'erro_desconhecido';

export class ErroEntrar extends Error {
  constructor(readonly codigo: CodigoErroEntrar) {
    super(codigo);
    this.name = 'ErroEntrar';
  }
}

/** Mensagens genéricas de propósito: não revelam se o e-mail existe. */
const ERROS_FIREBASE: Record<string, CodigoErroEntrar> = {
  'auth/invalid-credential': 'credenciais_invalidas',
  'auth/wrong-password': 'credenciais_invalidas',
  'auth/user-not-found': 'credenciais_invalidas',
  'auth/invalid-email': 'credenciais_invalidas',
  'auth/user-disabled': 'conta_desativada',
  'auth/too-many-requests': 'muitas_tentativas',
  'auth/network-request-failed': 'sem_conexao',
};

function usuarioDaSessao(u: UsuarioProvedor): UsuarioSessao {
  const { papel, empresaId } = u.claims;
  const base = { uid: u.uid, email: u.email };
  if (papel === 'admin') return { ...base, papel };
  if (papel === 'empresa' && typeof empresaId === 'string' && empresaId) {
    return { ...base, papel, empresaId };
  }
  return { ...base, papel: null };
}

/** Sessão do sistema (Admin e Empresa). O papel vem das custom claims do token. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly provedor = inject(ProvedorAuth);
  readonly estado = signal<EstadoSessao>('carregando');
  readonly usuario = signal<UsuarioSessao | null>(null);
  private avisarPronto: () => void = () => undefined;
  private readonly prontoPromessa = new Promise<void>((resolver) => {
    this.avisarPronto = resolver;
  });

  constructor() {
    const cancelar = this.provedor.observar((u) => {
      this.definirUsuario(u ? usuarioDaSessao(u) : null);
      this.estado.set(u ? 'autenticado' : 'anonimo');
      this.avisarPronto();
    });
    inject(DestroyRef).onDestroy(cancelar);
  }

  /** Resolve quando a primeira resposta do provedor chegar (sessão conhecida). */
  pronto(): Promise<void> {
    return this.prontoPromessa;
  }

  paginaInicial(): string {
    const usuario = this.usuario();
    if (!usuario) return '/sistema/entrar';
    if (usuario.papel === 'admin') return '/sistema/admin';
    if (usuario.papel === 'empresa') return '/sistema/empresa';
    return '/sistema/acesso-negado';
  }

  /** Entra e só resolve com a sessão (papel incluso) já atualizada, sem corrida com o provedor. */
  async entrar(email: string, senha: string): Promise<void> {
    let usuario: UsuarioProvedor;
    try {
      usuario = await this.provedor.entrar(email.trim(), senha);
    } catch (erro) {
      const codigo = erro instanceof ErroProvedorAuth ? erro.codigo : '';
      throw new ErroEntrar(ERROS_FIREBASE[codigo] ?? 'erro_desconhecido');
    }
    this.definirUsuario(usuarioDaSessao(usuario));
    this.estado.set('autenticado');
    this.avisarPronto();
  }

  private expirando = false;
  private geracao = 0;

  /**
   * Número da sessão atual: muda a cada login, logout ou troca de conta (não muda na renovação
   * do token). Serve para descartar respostas atrasadas de uma sessão anterior.
   */
  geracaoSessao(): number {
    return this.geracao;
  }

  private definirUsuario(usuario: UsuarioSessao | null): void {
    if ((usuario?.uid ?? null) !== (this.usuario()?.uid ?? null)) this.geracao++;
    this.usuario.set(usuario);
  }

  /**
   * Encerra a sessão por expiração (401 da api ou falha ao renovar o token). Devolve `false`
   * sem fazer nada se não há sessão ativa, se outra expiração já está em curso ou se
   * `geracao` (a sessão em que a requisição começou) não é mais a atual. Mesmo se o provedor
   * falhar ao sair, a sessão local fica encerrada (falha fechada), a menos que uma nova sessão
   * tenha entrado enquanto o provedor saía: essa é preservada e o retorno é `false`.
   */
  async expirarSessao(geracao?: number): Promise<boolean> {
    if (!this.usuario() || this.expirando) return false;
    if (geracao !== undefined && geracao !== this.geracao) return false;
    const alvo = this.geracao;
    this.expirando = true;
    await this.provedor
      .sair()
      .catch(() => undefined)
      .finally(() => {
        this.expirando = false;
      });
    if (this.geracao !== alvo && this.usuario()) return false;
    this.definirUsuario(null);
    this.estado.set('anonimo');
    return true;
  }

  /** Sai; se outra sessão entrou enquanto o provedor saía, ela é preservada. */
  async sair(): Promise<void> {
    const alvo = this.geracao;
    await this.provedor.sair();
    if (this.geracao !== alvo) return;
    this.definirUsuario(null);
    this.estado.set('anonimo');
  }

  token(): Promise<string | null> {
    return this.provedor.obterToken();
  }
}
