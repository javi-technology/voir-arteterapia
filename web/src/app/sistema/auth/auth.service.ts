import { Injectable, signal } from '@angular/core';

/**
 * STUB da issue #2 (dona deste arquivo), com a mesma API pública usada pela #5
 * (usuario, pronto, token). Lê uma sessão de teste do sessionStorage; a versão real da #2
 * usa o Firebase Auth e entra no lugar deste arquivo no merge.
 */
export type Papel = 'admin' | 'empresa';

export interface UsuarioSessao {
  uid: string;
  email: string | null;
  papel: Papel | null;
  empresaId?: string;
}

export const CHAVE_SESSAO_STUB = 'voir:sessao-stub';

interface SessaoStub extends UsuarioSessao {
  token: string;
}

function lerSessao(): SessaoStub | null {
  const bruto = globalThis.sessionStorage?.getItem(CHAVE_SESSAO_STUB);
  return bruto ? (JSON.parse(bruto) as SessaoStub) : null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly sessao = lerSessao();
  readonly usuario = signal<UsuarioSessao | null>(this.sessao);

  pronto(): Promise<void> {
    return Promise.resolve();
  }

  token(): Promise<string | null> {
    return Promise.resolve(this.sessao?.token ?? null);
  }
}
