import { Injectable, type Provider } from '@angular/core';
import { ErroProvedorAuth, ProvedorAuth, type UsuarioProvedor } from './provedor-auth';

/** Provedor em memória para testes: simula o Firebase Auth sem rede. */
@Injectable()
export class ProvedorAuthFalso extends ProvedorAuth {
  private ouvinte: ((u: UsuarioProvedor | null) => void) | undefined;
  atual: UsuarioProvedor | null = null;
  erroAoEntrar: ErroProvedorAuth | undefined;
  readonly entradas: { email: string; senha: string }[] = [];
  saidas = 0;
  token: string | null = 'id-token-teste';

  private emitido = false;

  /** Como o Firebase, avisa logo a sessão atual a quem chega depois. */
  override observar(ouvinte: (u: UsuarioProvedor | null) => void): () => void {
    this.ouvinte = ouvinte;
    if (this.emitido) ouvinte(this.atual);
    return () => {
      this.ouvinte = undefined;
    };
  }

  /** Simula o Firebase avisando a mudança de sessão. */
  emitir(usuario: UsuarioProvedor | null): void {
    this.atual = usuario;
    this.emitido = true;
    this.ouvinte?.(usuario);
  }

  /** Usuário que o próximo login devolve (padrão: conta sem papel com o e-mail digitado). */
  usuarioAoEntrar: UsuarioProvedor | null = null;

  /**
   * Como o Firebase: o login resolve com o usuário e o aviso de onIdTokenChanged chega depois
   * (assíncrono), para os testes pegarem corridas entre os dois.
   */
  override entrar(email: string, senha: string): Promise<UsuarioProvedor> {
    this.entradas.push({ email, senha });
    if (this.erroAoEntrar) return Promise.reject(this.erroAoEntrar);
    const usuario = this.usuarioAoEntrar ?? { uid: 'uid-entrou', email, claims: {} };
    setTimeout(() => {
      this.emitir(usuario);
    }, 0);
    return Promise.resolve(usuario);
  }

  private filaSaidas: { resolver: () => void; rejeitar: (erro: Error) => void }[] | undefined;

  /**
   * A partir daqui, cada sair() (ou só as `limite` próximas) fica pendente até o teste chamar concluirSaida() ou
   * falharSaida() (na ordem das chamadas). Não avisa `null`: como no Firebase, um login que
   * chega depois de um signOut pendente prevalece sobre ele.
   */
  segurarSaidas(limite = Number.POSITIVE_INFINITY): void {
    this.filaSaidas = [];
    this.saidasASegurar = limite;
  }

  /** Quantas das próximas saídas ainda ficam pendentes; as seguintes saem na hora. */
  private saidasASegurar = 0;

  /** Conclui a saída pendente mais antiga (ou a da posição dada, para fugir da ordem). */
  concluirSaida(posicao = 0): void {
    this.filaSaidas?.splice(posicao, 1)[0]?.resolver();
  }

  /** Faz a saída pendente mais antiga falhar. */
  falharSaida(erro: Error): void {
    this.filaSaidas?.shift()?.rejeitar(erro);
  }

  override sair(): Promise<void> {
    this.saidas++;
    const fila = this.filaSaidas;
    if (fila && this.saidasASegurar > 0) {
      this.saidasASegurar--;
      return new Promise<void>((resolver, rejeitar) => {
        fila.push({ resolver, rejeitar });
      });
    }
    this.emitir(null);
    return Promise.resolve();
  }

  override obterToken(): Promise<string | null> {
    return Promise.resolve(this.atual ? this.token : null);
  }
}

export const ADMIN_PROVEDOR: UsuarioProvedor = {
  uid: 'uid-admin',
  email: 'admin@voir.test',
  claims: { papel: 'admin' },
};

export const EMPRESA_A_PROVEDOR: UsuarioProvedor = {
  uid: 'uid-a',
  email: 'rh@empresa-a.test',
  claims: { papel: 'empresa', empresaId: 'emp-a' },
};

export { ErroProvedorAuth };

/** Providers de teste: o falso como ProvedorAuth, acessível por `TestBed.inject(ProvedorAuthFalso)`. */
export function provideProvedorAuthFalso(): Provider[] {
  return [ProvedorAuthFalso, { provide: ProvedorAuth, useExisting: ProvedorAuthFalso }];
}
