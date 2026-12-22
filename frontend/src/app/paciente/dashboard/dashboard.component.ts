import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { AgendamentoService } from '../../services/agendamento';
import { AgendamentoResumo } from '../../services/agendamento.models';

@Component({
  selector: 'app-dashboard-paciente',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="bg-cs-bg text-cs-text min-h-[calc(100dvh-var(--cs-topbar))] p-4 lg:p-6">
      <h1 class="text-2xl font-bold mt-0 mb-6">Olá{{ nome ? ', ' + nome : '' }}! Boas-vindas ao ClickSmile.</h1>

      <a *ngIf="proxima" routerLink="/paciente/consultas" class="mb-6 p-5 rounded-xl border border-cs-primary/40 bg-cs-primary/10 flex items-center gap-4 no-underline text-cs-text">
        <i class="pi pi-calendar text-2xl text-cs-primary"></i>
        <span>
          <span class="block text-sm text-cs-muted">Sua próxima consulta</span>
          <strong class="block first-letter:uppercase">{{ proxima.inicioAt | date:"EEEE, dd/MM 'às' HH:mm" }}</strong>
          <span class="text-sm">Dr(a). {{ proxima.dentistaNome }}</span>
        </span>
      </a>
      
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div class="bg-cs-surface border border-cs-border rounded-xl shadow-md p-6 flex flex-col items-center text-center">
          <div class="w-16 h-16 rounded-full bg-cs-primary/20 text-cs-primary flex items-center justify-center mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          </div>
          <h2 class="text-lg font-bold mb-2">Buscar Dentistas</h2>
          <p class="text-sm text-cs-muted mb-4">Encontre profissionais qualificados próximos a você e agende sua consulta online.</p>
          <a routerLink="/paciente/buscar" class="mt-auto bg-sky-700 hover:bg-sky-800 text-white py-2 px-6 rounded font-semibold no-underline w-full transition-colors">
            Iniciar Busca
          </a>
        </div>

        <div class="bg-cs-surface border border-cs-border rounded-xl shadow-md p-6 flex flex-col items-center text-center">
          <div class="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          </div>
          <h2 class="text-lg font-bold mb-2">Minhas Consultas</h2>
          <p class="text-sm text-cs-muted mb-4">Acompanhe seus próximos agendamentos e gerencie seu tratamento.</p>
          <a routerLink="/paciente/consultas" class="mt-auto bg-emerald-700 hover:bg-emerald-800 text-white py-2 px-6 rounded font-semibold no-underline w-full transition-colors">
            Ver Agenda
          </a>
        </div>

        <div class="bg-cs-surface border border-cs-border rounded-xl shadow-md p-6 flex flex-col items-center text-center">
          <div class="w-16 h-16 rounded-full bg-blue-500/20 text-blue-500 flex items-center justify-center mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg>
          </div>
          <h2 class="text-lg font-bold mb-2">Mensagens</h2>
          <p class="text-sm text-cs-muted mb-4">Converse com dentistas, tire dúvidas e combine horários antes da consulta.</p>
          <a routerLink="/paciente/chat" class="mt-auto bg-blue-700 hover:bg-blue-800 text-white py-2 px-6 rounded font-semibold no-underline w-full transition-colors">
            Abrir Chat
          </a>
        </div>
      </div>
    </div>
  `
})
export class DashboardPacienteComponent implements OnInit {
  nome = '';
  proxima: AgendamentoResumo | null = null;

  private auth = inject(AuthService);
  private agendamentos = inject(AgendamentoService);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.auth.getProfile().then((p) => (this.nome = (p?.nome ?? '').split(' ')[0])).catch(() => undefined);
    const id = this.auth.getSubject();
    if (!id) return;
    this.agendamentos.listarPorPaciente(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        this.proxima = lista
          .filter((a) => a.status !== 'CANCELADO' && new Date(a.inicioAt).getTime() > Date.now())
          .sort((a, b) => new Date(a.inicioAt).getTime() - new Date(b.inicioAt).getTime())[0] ?? null;
      },
      error: () => undefined,
    });
  }
}
