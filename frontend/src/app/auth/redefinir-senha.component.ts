import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { mensagemDeErro } from '../shared/http-error.interceptor';
import { LogoComponent } from '../shared/logo.component';
import { ToastService } from '../shared/toast.service';
import { AuthService } from './auth.service';

/** Aberta pelo link do e-mail: /redefinir-senha#token. */
@Component({
  selector: 'app-redefinir-senha',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LogoComponent],
  styleUrl: './login.component.scss',
  template: `
    <section class="auth-shell auth-shell--simple">
      <div class="auth-panel auth-panel--form">
        <div class="auth-topbar"><app-logo [size]="40"></app-logo><a routerLink="/login">Entrar</a></div>
        <div class="auth-card-head">
          <h2>Criar nova senha</h2>
          <p>{{ token ? 'Depois de salvar, entre com a senha nova.' : 'Este link está incompleto. Abra o link do e-mail de novo ou peça outro na tela de entrada.' }}</p>
        </div>
        <form *ngIf="token" class="auth-form" (ngSubmit)="salvar()">
          <label><span>Nova senha</span><input name="nova" type="password" [(ngModel)]="nova" autocomplete="new-password" maxlength="72" placeholder="Mínimo de 6 caracteres"></label>
          <label><span>Repita a nova senha</span><input name="repetida" type="password" [(ngModel)]="repetida" autocomplete="new-password" maxlength="72"></label>
          <p *ngIf="erro" class="error-box" role="alert">{{ erro }}</p>
          <button type="submit" [disabled]="salvando">{{ salvando ? 'Salvando...' : 'Salvar nova senha' }}</button>
        </form>
      </div>
    </section>
  `,
})
export class RedefinirSenhaComponent {
  readonly token = window.location.hash.slice(1);
  nova = '';
  repetida = '';
  erro = '';
  salvando = false;

  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);

  async salvar(): Promise<void> {
    if (this.salvando) return;
    this.erro = this.nova.length < 6 ? 'A senha precisa ter pelo menos 6 caracteres.'
      : this.nova !== this.repetida ? 'As duas senhas não são iguais.' : '';
    if (this.erro) return;
    this.salvando = true;
    try {
      await this.auth.redefinirSenha(this.token, this.nova);
      this.toast.show('Entre com a senha nova.', 'Senha alterada', 'success');
      await this.router.navigateByUrl('/login', { replaceUrl: true });
    } catch (err) {
      this.erro = mensagemDeErro(err, 'Não foi possível salvar. Tente novamente.');
    } finally {
      this.salvando = false;
    }
  }
}
