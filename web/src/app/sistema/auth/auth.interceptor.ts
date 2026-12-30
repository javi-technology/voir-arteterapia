import { type HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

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
  const auth = inject(AuthService);
  const router = inject(Router);
  return from(auth.token()).pipe(
    switchMap((token) =>
      next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req),
    ),
    catchError((erro: HttpErrorResponse) => {
      if (erro.status === 401) {
        void auth
          .sair()
          .then(() =>
            router.navigate(['/sistema/entrar'], { queryParams: { motivo: 'sessao-expirada' } }),
          );
      }
      return throwError(() => erro);
    }),
  );
};
