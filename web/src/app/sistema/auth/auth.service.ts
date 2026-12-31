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

  private geracao = 0;
  /** Sessão (geração) cuja expiração está em curso; trava só essa, nunca uma sessão nova. */
  private geracaoExpirando: number | null = null;
  /** Sessão (geração) que está saindo por pedido da pessoa (Sair). */
  private geracaoSaindo: number | null = null;
  /** Geração da sessão mais recente que entrou (login, outra aba ou troca de conta). */
  private geracaoUltimoLogin = 0;
  /** Geração da última sessão encerrada pelo Sair (saída voluntária concluída). */
  private ultimaSaidaVoluntaria = -1;

  /**
   * Número da sessão atual: muda a cada login, logout ou troca de conta (não muda na renovação
   * do token). Serve para descartar respostas atrasadas de uma sessão anterior.
   */
  geracaoSessao(): number {
    return this.geracao;
  }

  private definirUsuario(usuario: UsuarioSessao | null): void {
    if ((usuario?.uid ?? null) !== (this.usuario()?.uid ?? null)) this.geracao++;
    if (usuario) this.geracaoUltimoLogin = this.geracao;
    this.usuario.set(usuario);
  }

  /**
   * Encerra a sessão por expiração (401 da api ou falha ao renovar o token). Devolve `false`
   * sem fazer nada se não há sessão ativa, se `geracao` (a sessão em que a requisição começou)
   * não é mais a atual, se a expiração desta mesma sessão já está em curso ou se a pessoa já
   * está saindo dela. A trava é por sessão: a expiração pendente de uma sessão anterior não
   * impede encerrar a atual. Mesmo se o provedor falhar ao sair, a sessão local fica encerrada
   * (falha fechada), a menos que, enquanto o provedor saía, uma sessão tenha entrado (login,
   * outra aba) ou a pessoa tenha saído pelo Sair: esse evento já definiu o estado certo, que é
   * preservado, e o retorno é `false` (sem aviso de sessão expirada por cima do "saiu"). A sessão
   * ficar anônima por fora (o aviso `null` do próprio signOut ou outra aba saindo) não conta.
   */
  async expirarSessao(geracao?: number): Promise<boolean> {
    if (!this.usuario()) return false;
    if (geracao !== undefined && geracao !== this.geracao) return false;
    const alvo = this.geracao;
    if (this.geracaoExpirando === alvo || this.geracaoSaindo === alvo) return false;
    this.geracaoExpirando = alvo;
    try {
      await this.provedor.sair().catch(() => undefined);
    } finally {
      if (this.geracaoExpirando === alvo) this.geracaoExpirando = null;
    }
    // Quem entrou ou saiu pelo Sair depois que a expiração começou já definiu o estado certo.
    if (this.geracaoUltimoLogin > alvo || this.ultimaSaidaVoluntaria >= alvo) return false;
    this.definirUsuario(null);
    this.estado.set('anonimo');
    return true;
  }

  /**
   * Sai por pedido da pessoa. Enquanto sai, um 401 desta mesma sessão não vira "sessão
   * expirada". Se outra sessão entrou enquanto o provedor saía, ela é preservada.
   */
  async sair(): Promise<void> {
    const alvo = this.geracao;
    this.geracaoSaindo = alvo;
    try {
      await this.provedor.sair();
      this.ultimaSaidaVoluntaria = Math.max(this.ultimaSaidaVoluntaria, alvo);
    } finally {
      if (this.geracaoSaindo === alvo) this.geracaoSaindo = null;
    }
    if (this.geracao !== alvo) return;
    this.definirUsuario(null);
    this.estado.set('anonimo');
  }

  token(): Promise<string | null> {
    return this.provedor.obterToken();
  }
}
