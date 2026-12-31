import { type HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { REQUISICAO_PUBLICA } from './requisicao-publica';

/** Só chamadas relativas para a nossa `api` levam o token (nunca outros domínios). */
function ehApi(url: string): boolean {
  return url === '/api' || url.startsWith('/api/');
}

/**
 * Anexa `Authorization: Bearer <idToken>` nas chamadas para `/api`. Se a `api` responder 401
 * (token expirado, revogado ou conta desativada), encerra a sessão e leva ao login com o
 * aviso de sessão expirada. 403 fica com a tela (acesso negado).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!ehApi(req.url)) return next(req);
  // Coleta anônima: sem token, sem renovar sessão e sem redirecionar (nem cria o AuthService).
  if (req.context.get(REQUISICAO_PUBLICA) || req.url.startsWith('/api/coleta/')) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  // Sessão em que a requisição começou: 401 ou erro de token de uma sessão anterior
  // (troca de conta, saiu e entrou) não pode encerrar a sessão atual.
  const geracao = auth.geracaoSessao();
  /** Só age com a mesma sessão ativa (não sobrescreve ?motivo=saiu) e uma vez por expiração. */
  const expirar = (): void => {
    void auth.expirarSessao(geracao).then((expirou) => {
      if (expirou) {
        void router.navigate(['/sistema/entrar'], { queryParams: { motivo: 'sessao-expirada' } });
      }
    });
  };
  // Renovar o token pode falhar (conta desativada, sessão revogada): trata como expiração.
  const token = auth.token().catch((erro: unknown) => {
    expirar();
    throw erro;
  });
  return from(token).pipe(
    switchMap((valor) =>
      next(valor ? req.clone({ setHeaders: { Authorization: `Bearer ${valor}` } }) : req).pipe(
        catchError((erro: HttpErrorResponse) => {
          if (erro.status === 401) expirar();
          return throwError(() => erro);
        }),
      ),
    ),
  );
};
