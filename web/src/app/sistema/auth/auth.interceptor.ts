import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { AuthService } from './auth.service';

/** STUB da issue #2 (dona deste arquivo): token só nas chamadas para /api. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url !== '/api' && !req.url.startsWith('/api/')) return next(req);
  return from(inject(AuthService).token()).pipe(
    switchMap((token) =>
      next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req),
    ),
  );
};
