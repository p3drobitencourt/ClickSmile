import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { httpErrorInterceptor } from './http-error.interceptor';
import { ToastService } from './toast.service';

describe('httpErrorInterceptor', () => {
  const toast = { show: vi.fn() };
  const auth = { clearSession: vi.fn() };
  const router = { navigateByUrl: vi.fn() };

  const falhar = async (url: string, status: number, error?: unknown) => {
    const req = new HttpRequest('GET', url);
    const resposta = TestBed.runInInjectionContext(() =>
      firstValueFrom(httpErrorInterceptor(req, () => throwError(() => new HttpErrorResponse({ status, error })))));
    await expect(resposta).rejects.toMatchObject({ status });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });
  });

  it('mostra a mensagem do backend em um conflito de horário', async () => {
    await falhar('/api/agendamentos', 409, { detail: 'Este horário acabou de ser reservado.' });
    expect(toast.show).toHaveBeenCalledWith('Este horário acabou de ser reservado.', 'Conflito', 'warning');
  });

  it('encerra a sessão e volta ao login no 401', async () => {
    await falhar('/api/agendamentos', 401);
    expect(auth.clearSession).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('não derruba a sessão no 403', async () => {
    await falhar('/api/agendamentos', 403);
    expect(auth.clearSession).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('deixa o formulário de login mostrar o próprio erro', async () => {
    await falhar('/api/auth/login', 401);
    expect(toast.show).not.toHaveBeenCalled();
  });
});
