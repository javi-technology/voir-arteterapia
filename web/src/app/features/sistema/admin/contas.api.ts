import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';

export interface ContaEmpresa {
  uid: string;
  email: string;
  empresaId: string;
  ativa: boolean;
}

/** Link de definição de senha com a validade informada pela api (Firebase: 1 hora, uso único). */
export interface LinkSenha {
  /** PENDENTE (DoR #2): ainda sem envio por e-mail; o admin copia e repassa. */
  linkDefinicaoSenha: string;
  validadeLinkHoras: number;
  linkUsoUnico: boolean;
}

export interface ContaCriada extends LinkSenha {
  conta: ContaEmpresa;
}

/** Cliente das rotas `/api/admin/contas` (só admin; o token vai pelo interceptor). */
@Injectable({ providedIn: 'root' })
export class ContasApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/admin/contas';

  listar(): Observable<ContaEmpresa[]> {
    return this.http.get<{ contas: ContaEmpresa[] }>(this.base).pipe(map((r) => r.contas));
  }

  criar(nova: { email: string; empresaId: string }): Observable<ContaCriada> {
    return this.http.post<ContaCriada>(this.base, nova);
  }

  definirAtiva(uid: string, ativa: boolean): Observable<ContaEmpresa> {
    return this.http
      .patch<{ conta: ContaEmpresa }>(`${this.base}/${encodeURIComponent(uid)}`, { ativa })
      .pipe(map((r) => r.conta));
  }

  gerarLink(uid: string): Observable<LinkSenha> {
    return this.http.post<LinkSenha>(`${this.base}/${encodeURIComponent(uid)}/link-senha`, {});
  }
}
