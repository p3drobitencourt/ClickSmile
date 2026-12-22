import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { throwError } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { ToastService } from './toast.service';
import { isApiUrl } from '../services/runtime-config.service';

const DEMORA_MS = 6000;
let avisoDemoraAtivo = false;

/** Mensagem do backend (problem+json), sem repassar páginas HTML de erro do proxy. */
export function mensagemDeErro(err: unknown, padrao: string): string {
  const e = err as HttpErrorResponse;
  if (e?.status === 0) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  }
  const corpo = e?.error;
  const campos = corpo?.errors && typeof corpo.errors === 'object' ? Object.values(corpo.errors) : [];
  const texto = campos.length ? campos.join(' ') : corpo?.detail;
  return typeof texto === 'string' && texto ? texto : padrao;
}

/**
 * Precisa ser o interceptor mais externo: só avalia o 401 depois que o authInterceptor
 * já tentou renovar a sessão.
 */
export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiUrl(req.url)) {
    return next(req);
  }

  const toast = inject(ToastService);
  const auth = inject(AuthService);
  const router = inject(Router);
  // Login e cadastro mostram o erro no próprio formulário.
  const isAuthEndpoint = /\/api\/auth\//i.test(req.url);

  const demora = setTimeout(() => {
    if (!avisoDemoraAtivo) {
      avisoDemoraAtivo = true;
      toast.show('O servidor está iniciando. Isso pode levar até um minuto.', 'Só um instante', 'info', 15000);
      setTimeout(() => (avisoDemoraAtivo = false), 60000);
    }
  }, DEMORA_MS);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && !isAuthEndpoint) {
        if (err.status === 401) {
          auth.clearSession();
          toast.show('Entre novamente para continuar.', 'Sessão expirada', 'warning');
          void router.navigateByUrl('/login');
        } else if (err.status === 0) {
          toast.show(mensagemDeErro(err, ''), 'Sem conexão', 'warning');
        } else if (err.status === 403) {
          toast.show('Você não tem permissão para fazer isso.', 'Acesso negado', 'error');
        } else if (err.status === 409) {
          toast.show(mensagemDeErro(err, 'Este registro já existe.'), 'Conflito', 'warning');
        } else if (err.status >= 500) {
          toast.show('O servidor não respondeu como esperado. Tente novamente em instantes.', 'Erro no servidor', 'error');
        } else {
          toast.show(mensagemDeErro(err, 'Revise os dados e tente novamente.'), 'Não foi possível concluir', 'warning');
        }
      }
      return throwError(() => err);
    }),
    finalize(() => clearTimeout(demora))
  );
};
