import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { rotulo } from '../shared/data';
import { ToastService } from '../shared/toast.service';

@Component({
  selector: 'app-conta',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="bg-cs-bg text-cs-text min-h-[calc(100dvh-var(--cs-topbar))] p-4 lg:p-6">
      <div class="max-w-xl mx-auto grid gap-6">
        <header>
          <h1 class="text-2xl font-bold m-0">Minha conta</h1>
          <p class="text-cs-muted text-sm mt-1 mb-0">{{ email }} · {{ perfil }}</p>
        </header>
        <form #f="ngForm" (ngSubmit)="salvar(f)" class="bg-cs-surface border border-cs-border rounded-xl shadow-sm p-5 lg:p-6 grid gap-4">
          <h2 class="text-lg font-semibold m-0">Trocar senha</h2>
          <label class="text-sm font-medium">Senha atual
            <input name="atual" type="password" [(ngModel)]="atual" required autocomplete="current-password" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
          </label>
          <label class="text-sm font-medium">Nova senha
            <input name="nova" type="password" [(ngModel)]="nova" required minlength="6" maxlength="72" autocomplete="new-password" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
            <small class="text-cs-muted font-normal">Mínimo de 6 caracteres.</small>
          </label>
          <label class="text-sm font-medium">Repita a nova senha
            <input name="repetida" type="password" [(ngModel)]="repetida" required autocomplete="new-password" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
          </label>
          <p *ngIf="erro" role="alert" class="m-0 text-sm p-3 rounded-lg border border-cs-danger/40 bg-cs-danger/10">{{ erro }}</p>
          <button type="submit" [disabled]="salvando" class="justify-self-end px-5 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold disabled:opacity-60">{{ salvando ? 'Salvando...' : 'Trocar senha' }}</button>
        </form>
        <p class="text-sm text-cs-muted m-0">Veja quais dados o ClickSmile guarda em <a routerLink="/privacidade" class="underline text-cs-text">Privacidade</a>.</p>
      </div>
    </div>
  `,
})
export class ContaComponent {
  atual = '';
  nova = '';
  repetida = '';
  erro = '';
  salvando = false;

  private auth = inject(AuthService);
  private toast = inject(ToastService);
  readonly email = this.auth.getEmail();
  readonly perfil = rotulo(this.auth.getRole());

  async salvar(f: NgForm): Promise<void> {
    if (this.salvando) return;
    this.erro = '';
    if (f.invalid) {
      this.erro = 'Preencha a senha atual e uma nova senha com pelo menos 6 caracteres.';
      return;
    }
    if (this.nova !== this.repetida) {
      this.erro = 'As duas novas senhas não são iguais.';
      return;
    }
    this.salvando = true;
    try {
      await this.auth.trocarSenha(this.atual, this.nova);
      f.resetForm();
      this.toast.show('Os outros aparelhos conectados terão de entrar de novo.', 'Senha trocada', 'success');
    } catch {
      // o interceptor já mostrou o motivo
    } finally {
      this.salvando = false;
    }
  }
}
