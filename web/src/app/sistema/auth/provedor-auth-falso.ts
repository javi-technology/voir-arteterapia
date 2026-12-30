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

  override entrar(email: string, senha: string): Promise<void> {
    this.entradas.push({ email, senha });
    if (this.erroAoEntrar) return Promise.reject(this.erroAoEntrar);
    return Promise.resolve();
  }

  override sair(): Promise<void> {
    this.saidas++;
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
