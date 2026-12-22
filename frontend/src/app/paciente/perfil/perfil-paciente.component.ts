import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { RuntimeConfigService } from '../../services/runtime-config.service';
import { dataLocal } from '../../shared/data';
import { ToastService } from '../../shared/toast.service';

interface PacientePerfil {
  nome: string;
  email: string;
  telefone: string;
  dataNascimento: string | null;
}

@Component({
  selector: 'app-perfil-paciente',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="bg-cs-bg min-h-[calc(100dvh-var(--cs-topbar))] p-4 lg:p-6">
      <div class="bg-cs-surface border border-cs-border rounded-lg shadow-md p-5 lg:p-8 max-w-4xl mx-auto">
        <h1 class="text-2xl font-bold mt-0 mb-6 text-cs-text">Meu Perfil</h1>
        <p *ngIf="carregando" class="text-cs-muted" role="status">Carregando seus dados...</p>
        <div *ngIf="erro" role="alert" class="text-sm text-cs-text">
          Não foi possível carregar seus dados. <button type="button" class="underline font-semibold" (click)="carregar()">Tentar novamente</button>
        </div>

        <form *ngIf="perfil" #f="ngForm" (ngSubmit)="salvar(f.valid)">
          <h2 class="text-lg font-semibold text-cs-text border-b border-cs-border pb-2 mb-4">Dados pessoais</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="flex flex-col gap-1">
              <label for="nome" class="text-cs-text text-sm font-medium">Nome completo</label>
              <input id="nome" name="nome" [(ngModel)]="perfil.nome" required maxlength="160" autocomplete="name" class="bg-cs-bg border border-cs-border text-cs-text rounded-md p-2.5">
            </div>
            <div class="flex flex-col gap-1">
              <label for="email" class="text-cs-text text-sm font-medium">E-mail</label>
              <input id="email" name="email" [ngModel]="perfil.email" readonly class="bg-cs-bg border border-cs-border text-cs-muted rounded-md p-2.5">
              <small class="text-cs-muted">É o seu login e não pode ser alterado aqui.</small>
            </div>
            <div class="flex flex-col gap-1">
              <label for="telefone" class="text-cs-text text-sm font-medium">Telefone com DDD</label>
              <input id="telefone" name="telefone" type="tel" [(ngModel)]="perfil.telefone" required autocomplete="tel" placeholder="(00) 00000-0000" class="bg-cs-bg border border-cs-border text-cs-text rounded-md p-2.5">
            </div>
            <div class="flex flex-col gap-1">
              <label for="nascimento" class="text-cs-text text-sm font-medium">Data de nascimento</label>
              <input id="nascimento" name="nascimento" type="date" [max]="hoje" [(ngModel)]="perfil.dataNascimento" class="bg-cs-bg border border-cs-border text-cs-text rounded-md p-2.5">
            </div>
          </div>
          <div class="flex justify-end pt-6">
            <button type="submit" [disabled]="salvando" class="w-full sm:w-auto bg-sky-700 text-white font-semibold py-2.5 px-6 rounded-lg disabled:opacity-60">{{ salvando ? 'Salvando...' : 'Salvar alterações' }}</button>
          </div>
        </form>
      </div>
    </div>
  `,
})
export class PerfilPacienteComponent implements OnInit {
  readonly hoje = dataLocal();
  perfil: PacientePerfil | null = null;
  carregando = false;
  salvando = false;
  erro = false;

  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private url = inject(RuntimeConfigService).api('/api/paciente/perfil');

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.carregando = true;
    this.erro = false;
    this.http.get<PacientePerfil>(this.url).pipe(finalize(() => (this.carregando = false))).subscribe({
      next: (p) => (this.perfil = p),
      error: () => (this.erro = true),
    });
  }

  salvar(valido: boolean | null): void {
    if (!this.perfil || this.salvando) return;
    const telefone = (this.perfil.telefone ?? '').replace(/\D/g, '');
    if (!valido || !/^\d{10,11}$/.test(telefone)) {
      this.toast.show('Informe seu nome e um telefone com DDD.', 'Revise os dados', 'warning');
      return;
    }
    this.salvando = true;
    this.http.put<PacientePerfil>(this.url, { ...this.perfil, telefone, dataNascimento: this.perfil.dataNascimento || null })
      .pipe(finalize(() => (this.salvando = false)))
      .subscribe({
        next: (p) => {
          this.perfil = p;
          this.toast.show('Seus dados foram atualizados.', 'Perfil salvo', 'success');
        },
        error: () => undefined, // o interceptor já avisou
      });
  }
}
