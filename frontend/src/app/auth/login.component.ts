import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
import { mensagemDeErro } from '../shared/http-error.interceptor';
import { LogoComponent } from '../shared/logo.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LogoComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  loading = false;
  erro = '';
  mostrarSenha = false;
  ajudaSenha = '';
  pedindoSenha = false;

  form: FormGroup;

  constructor(private fb: FormBuilder, private auth: AuthService, private router: Router, private cdr: ChangeDetectorRef) {
    this.form = this.fb.nonNullable.group({
      email: ['', [Validators.required, Validators.email]],
      senha: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  async esqueciSenha() {
    const email = this.form.get('email')!;
    this.erro = '';
    this.ajudaSenha = '';
    if (email.invalid) {
      email.markAsTouched();
      this.erro = 'Digite seu e-mail acima e toque de novo em "Esqueci a senha".';
      return;
    }
    this.pedindoSenha = true;
    try {
      await this.auth.esqueciSenha(email.value);
      this.ajudaSenha = 'Se este e-mail tiver cadastro, você vai receber um link para criar uma nova senha. Ele vale por 30 minutos. Confira também o spam.';
    } catch (err) {
      if ((err as { status?: number })?.status === 503) {
        this.ajudaSenha = 'Fale com a administração da sua clínica. Ela cria uma senha nova para você na hora, e depois você troca em Minha conta.';
      } else {
        this.erro = mensagemDeErro(err, 'Não foi possível enviar o e-mail. Tente novamente.');
      }
    } finally {
      this.pedindoSenha = false;
      this.cdr.detectChanges();
    }
  }

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erro = 'Informe e-mail e senha válidos.';
      return;
    }

    this.loading = true;
    this.erro = '';

    try {
      const value = this.form.getRawValue();
      await this.auth.login(value.email, value.senha);
      const role = this.auth.getRole();
      if (role === 'DENTISTA') {
        await this.router.navigateByUrl('/dentista');
      } else if (role === 'PACIENTE') {
        await this.router.navigateByUrl('/paciente');
      } else if (role === 'RECEPCAO') {
        await this.router.navigateByUrl('/recepcao');
      } else if (role === 'TENANT_ADMIN') {
        await this.router.navigateByUrl('/admin');
      } else {
        await this.router.navigateByUrl('/');
      }
    } catch (err: unknown) {
      const msg = (err as { status?: number })?.status === 401
        ? 'E-mail ou senha incorretos.'
        : mensagemDeErro(err, (err as Error)?.message || 'Não foi possível entrar. Tente novamente.');

      // Se for um erro de Chunk (nova versão na Vercel), force o reload da página
      if (msg.includes('Failed to fetch dynamically imported module') || msg.includes('ChunkLoadError')) {
         const role = this.auth.getRole();
         if (role === 'DENTISTA') window.location.href = '/dentista';
         else if (role === 'PACIENTE') window.location.href = '/paciente';
         else if (role === 'RECEPCAO') window.location.href = '/recepcao';
         else if (role === 'TENANT_ADMIN') window.location.href = '/admin';
         else window.location.href = '/';
         return;
      }

      this.erro = msg;
    } finally {
      this.loading = false;
      this.cdr.detectChanges();
    }
  }
}
