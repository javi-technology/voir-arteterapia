import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { REQUISICAO_PUBLICA } from '../../core/auth/requisicao-publica';
import type { ColetaPublica, LinkColeta, Respostas } from './tipos';

/** Erro de uma chamada da coleta, já traduzido do corpo `{ erro }` da `api`. */
export interface ErroColeta {
  codigo: string;
  /** Itens sem resposta, quando o código é `respostas_incompletas`. */
  faltando: string[];
  /** Início da coleta (YYYY-MM-DD), quando o código é `coleta_nao_iniciada`. */
  inicioColeta?: string;
}

export function erroDaColeta(erro: unknown): ErroColeta {
  if (!(erro instanceof HttpErrorResponse)) return { codigo: 'erro_inesperado', faltando: [] };
  if (erro.status === 0) return { codigo: 'falha_de_rede', faltando: [] };
  const corpo = erro.error as { erro?: unknown; faltando?: unknown; inicioColeta?: unknown } | null;
  if (typeof corpo !== 'object' || corpo === null || typeof corpo.erro !== 'string') {
    return { codigo: 'erro_inesperado', faltando: [] };
  }
  const faltando = Array.isArray(corpo.faltando)
    ? corpo.faltando.filter((id): id is string => typeof id === 'string')
    : [];
  return typeof corpo.inicioColeta === 'string'
    ? { codigo: corpo.erro, faltando, inicioColeta: corpo.inicioColeta }
    : { codigo: corpo.erro, faltando };
}

const seg = encodeURIComponent;

/** Chamadas do respondente: nunca levam token nem mexem na sessão de quem usa o navegador. */
const publica = () => ({ context: new HttpContext().set(REQUISICAO_PUBLICA, true) });

/** Chamadas da coleta na `api`. As do sistema levam o token pelo interceptor da #2. */
@Injectable({ providedIn: 'root' })
export class ColetaApi {
  private readonly http = inject(HttpClient);

  obterQuestionario(token: string): Observable<ColetaPublica> {
    return this.http.get<ColetaPublica>(`/api/coleta/${seg(token)}`, publica());
  }

  enviarRespostas(token: string, respostas: Respostas): Observable<unknown> {
    return this.http.post(`/api/coleta/${seg(token)}/respostas`, { respostas }, publica());
  }

  obterLinkAdmin(empresaId: string, projetoId: string): Observable<LinkColeta> {
    return this.http.get<LinkColeta>(this.baseAdmin(empresaId, projetoId));
  }

  abrirColeta(empresaId: string, projetoId: string): Observable<LinkColeta> {
    return this.http.post<LinkColeta>(`${this.baseAdmin(empresaId, projetoId)}/abrir`, {});
  }

  encerrarColeta(empresaId: string, projetoId: string): Observable<LinkColeta> {
    return this.http.post<LinkColeta>(`${this.baseAdmin(empresaId, projetoId)}/encerrar`, {});
  }

  obterLinkEmpresa(projetoId: string): Observable<LinkColeta> {
    return this.http.get<LinkColeta>(`/api/empresa/projetos/${seg(projetoId)}/coleta`);
  }

  private baseAdmin(empresaId: string, projetoId: string): string {
    return `/api/admin/empresas/${seg(empresaId)}/projetos/${seg(projetoId)}/coleta`;
  }
}
