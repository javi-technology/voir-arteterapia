import { inject, Injectable } from '@angular/core';
import { CONFIG_FIREBASE } from '../config';
import { ProvedorAuthFirebase } from './provedor-auth-firebase';
import type { UsuarioProvedor } from './provedor-auth.tipos';

export { ErroProvedorAuth, type UsuarioProvedor } from './provedor-auth.tipos';

/**
 * Porta para o provedor de identidade (Firebase Auth em produção, falso nos testes).
 * O AuthService depende só dela.
 */
@Injectable({
  providedIn: 'root',
  useFactory: () => new ProvedorAuthFirebase(inject(CONFIG_FIREBASE)),
})
export abstract class ProvedorAuth {
  /** Avisa a sessão atual e cada mudança (login, logout, renovação de token). */
  abstract observar(ouvinte: (usuario: UsuarioProvedor | null) => void): () => void;
  /** Entra e resolve só depois de ler as claims do token, com o usuário já completo. */
  abstract entrar(email: string, senha: string): Promise<UsuarioProvedor>;
  abstract sair(): Promise<void>;
  abstract obterToken(): Promise<string | null>;
}
