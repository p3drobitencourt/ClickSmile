import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { isApiUrl } from '../services/runtime-config.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // O token só vai para a nossa API, nunca para ViaCEP, mapa etc.
  if (!isApiUrl(req.url)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const comToken = () => {
    const token = authService.getAccessToken();
    return token ? req.clone({ headers: req.headers.set('Authorization', 'Bearer ' + token) }) : req;
  };

  // Rotas de autenticação não podem disparar a renovação da sessão (recursão).
  const isAuthEndpoint = req.url.includes('/api/auth/');

  return next(comToken()).pipe(
    catchError((err: unknown) => {
      if (isAuthEndpoint || !(err instanceof HttpErrorResponse) || err.status !== 401) {
        return throwError(() => err);
      }
      return from(authService.refreshOnce()).pipe(
        catchError(() => throwError(() => err)),
        switchMap(() => next(comToken()))
      );
    })
  );
};
