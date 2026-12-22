import { HttpErrorResponse, HttpHandlerFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let auth: { getAccessToken: ReturnType<typeof vi.fn>; refreshOnce: ReturnType<typeof vi.fn> };
  const enviar = (url: string, next: HttpHandlerFn) =>
    TestBed.runInInjectionContext(() => firstValueFrom(authInterceptor(new HttpRequest('GET', url), next)));

  beforeEach(() => {
    auth = { getAccessToken: vi.fn().mockReturnValue('velho'), refreshOnce: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
  });

  it('envia o token para a nossa API', async () => {
    const next = vi.fn((_: HttpRequest<unknown>) => of(new HttpResponse({ status: 200 })));
    await enviar('/api/test', next);
    expect(next.mock.calls[0][0].headers.get('Authorization')).toBe('Bearer velho');
  });

  it('não envia o token para serviços de terceiros', async () => {
    const next = vi.fn((_: HttpRequest<unknown>) => of(new HttpResponse({ status: 200 })));
    await enviar('https://viacep.com.br/ws/01001000/json/', next);
    expect(next.mock.calls[0][0].headers.has('Authorization')).toBe(false);
  });

  it('renova a sessão no 401 e repete a chamada com o token novo', async () => {
    auth.refreshOnce.mockImplementation(async () => auth.getAccessToken.mockReturnValue('novo'));
    const next = vi.fn((req: HttpRequest<unknown>) =>
      req.headers.get('Authorization') === 'Bearer novo'
        ? of(new HttpResponse({ status: 200 }))
        : throwError(() => new HttpErrorResponse({ status: 401 })));
    await enviar('/api/test', next);
    expect(next).toHaveBeenCalledTimes(2);
    expect(auth.refreshOnce).toHaveBeenCalledTimes(1);
  });

  it('devolve o 401 original quando a renovação falha', async () => {
    auth.refreshOnce.mockRejectedValue(new Error('sem sessão'));
    await expect(enviar('/api/test', () => throwError(() => new HttpErrorResponse({ status: 401 })))).rejects.toMatchObject({ status: 401 });
  });

  it('não tenta renovar a sessão em outros erros', async () => {
    await expect(enviar('/api/test', () => throwError(() => new HttpErrorResponse({ status: 409 })))).rejects.toMatchObject({ status: 409 });
    expect(auth.refreshOnce).not.toHaveBeenCalled();
  });
});
