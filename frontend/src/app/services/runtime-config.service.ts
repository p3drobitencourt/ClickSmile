import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class RuntimeConfigService {
  /** Vazio em produção: mesma origem, repassada ao backend pela Vercel. */
  get backendUrl(): string {
    return environment.apiUrl.replace(/\/+$/, '');
  }

  api(path: string): string {
    return `${this.backendUrl}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  ws(path: string): string {
    const runtime = (window as { __RUNTIME__?: { backendUrl?: string } }).__RUNTIME__?.backendUrl;
    const base = (environment.production && runtime) || environment.wsUrl;
    return `${base.replace(/\/+$/, '')}${path}`;
  }
}

/** Chamadas a serviços de terceiros (ViaCEP, mapa) não recebem token nem tratamento de sessão. */
export function isApiUrl(url: string): boolean {
  if (!/^(https?:)?\/\//i.test(url)) {
    return true;
  }
  return !!environment.apiUrl && url.startsWith(environment.apiUrl);
}
