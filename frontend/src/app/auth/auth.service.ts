import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface LoginResponse {
  accessToken: string;
  email: string;
  perfil: string;
}

export interface UserProfile {
  id: string;
  nome?: string;
  email: string;
  perfil: string;
  tenantId: string;
}

export interface RegisterRequest {
  perfil: 'PACIENTE' | 'DENTISTA' | 'RECEPCAO' | 'TENANT_ADMIN';
  nome: string;
  email: string;
  senha: string;
  telefone?: string;
  cro?: string;
  especialidade?: string;
  nomeClinica?: string;
  cnpj?: string;
  tenantId?: string;
  cpf?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = '/api/auth';
  private refreshPromise: Promise<LoginResponse> | null = null;
  private accessToken: string | null = null;
  private role: string | null = null;
  private email: string | null = null;

  constructor(private http: HttpClient) {}

  login(email: string, senha: string) {
    return firstValueFrom(this.http.post<LoginResponse>(`${this.api}/login`, { email: email.trim(), senha }, { withCredentials: true }))
      .then(r => this.setSession(r));
  }

  register(payload: RegisterRequest) {
    return firstValueFrom(this.http.post<LoginResponse>(`${this.api}/register`, payload, { withCredentials: true }))
      .then(r => this.setSession(r));
  }

  trocarSenha(atual: string, nova: string) {
    return firstValueFrom(this.http.post<void>('/api/usuarios/me/senha', { atual, nova }, { withCredentials: true }));
  }

  esqueciSenha(email: string) {
    return firstValueFrom(this.http.post<void>(`${this.api}/esqueci-senha`, { email: email.trim() }));
  }

  redefinirSenha(token: string, nova: string) {
    return firstValueFrom(this.http.post<void>(`${this.api}/redefinir-senha`, { token, nova }));
  }

  logout() {
    this.clearSession();
    // Sem isso o cookie continua válido e a próxima visita entra sozinha na conta.
    return firstValueFrom(this.http.post(`${this.api}/logout`, {}, { withCredentials: true })).catch(() => null);
  }

  getAccessToken() {
    return this.accessToken;
  }

  getSubject(): string | null {
    const sub = this.claims()?.['sub'];
    return typeof sub === 'string' ? sub : null;
  }

  getTenantId(): string | null {
    const tenant = this.claims()?.['tenantId'];
    return typeof tenant === 'string' ? tenant : null;
  }

  /** Token com pelo menos 30 segundos de validade, renovando a sessão se preciso. */
  async getValidToken(): Promise<string | null> {
    const exp = Number(this.claims()?.['exp'] ?? 0) * 1000;
    if (this.accessToken && exp - Date.now() < 30000) {
      await this.refreshOnce().catch(() => null);
    }
    return this.accessToken;
  }

  private claims(): Record<string, unknown> | null {
    try {
      const payload = this.accessToken!.split('.')[1];
      return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    } catch {
      return null;
    }
  }

  refresh() {
    return firstValueFrom(this.http.post<LoginResponse>(`${this.api}/refresh`, {}, { withCredentials: true }))
      .then(r => this.setSession(r));
  }

  refreshOnce() {
    if (!this.refreshPromise) {
      this.refreshPromise = this.refresh().finally(() => { this.refreshPromise = null; });
    }
    return this.refreshPromise;
  }

  isAuthenticated() {
    return !!this.accessToken;
  }

  getRole() {
    return this.role;
  }

  getEmail() {
    return this.email;
  }

  bootstrapSession() {
    // Quem nunca entrou neste navegador vai direto para o login, sem esperar o servidor.
    if (!localStorage.getItem('clicksmile.role')) {
      return Promise.resolve();
    }

    // A refresh token is the source of truth for the session.
    // The auth interceptor intentionally does not retry auth endpoints,
    // so a missing/expired cookie fails silently here instead of showing
    // a misleading "session expired" toast on the login page.
    return this.refreshOnce().then(() => undefined).catch((err: { status?: number }) => {
      // Servidor fora do ar não é sessão inválida: mantém a marca para tentar de novo depois.
      if (err?.status === 401) {
        this.clearSession();
      }
    });
  }

  getProfile(): Promise<UserProfile | null> {
    if (!this.accessToken) {
      return Promise.resolve(null);
    }
    return firstValueFrom(this.http.get<UserProfile>('/api/usuarios/me', {
      headers: { Authorization: `Bearer ${this.accessToken}` }
    })).catch(() => null);
  }

  getClinicas() {
    return firstValueFrom(this.http.get<{id: string, nomeFantasia: string, cnpj: string}[]>('/api/public/clinicas'));
  }

  private setSession(response: LoginResponse) {
    this.accessToken = response.accessToken;
    this.role = response.perfil;
    this.email = response.email;
    localStorage.setItem('clicksmile.role', response.perfil);
    localStorage.setItem('clicksmile.email', response.email);
    return response;
  }

  clearSession() {
    this.accessToken = null;
    this.role = null;
    this.email = null;
    localStorage.removeItem('clicksmile.role');
    localStorage.removeItem('clicksmile.email');
  }
}
