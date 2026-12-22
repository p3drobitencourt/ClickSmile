import { Component, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { AgendamentoService } from '../services/agendamento';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-pacientes-view',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="min-h-[calc(100dvh-var(--cs-topbar))] bg-cs-bg text-cs-text p-4 lg:p-6 overflow-y-auto">
      <header class="bg-cs-surface p-6 rounded-xl shadow-sm border border-cs-border mb-6">
        <div>
          <p class="text-sm font-semibold text-cs-primary uppercase tracking-wider mb-1">Pacientes</p>
          <h1 class="text-2xl font-bold text-cs-text m-0">Meus Pacientes</h1>
        </div>
      </header>
      
      <div *ngIf="loading" class="flex justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
      </div>

      <div class="bg-cs-surface rounded-xl border border-cs-border overflow-hidden shadow-sm mt-6" *ngIf="!loading">
        <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-cs-bg text-cs-muted text-xs uppercase tracking-wider">
              <th class="p-4 font-semibold">Paciente</th>
              <th class="p-4 font-semibold">Última consulta</th>
              <th class="p-4 font-semibold">Próxima</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-cs-border">
            <tr *ngFor="let paciente of pacientes" class="hover:bg-cs-surface transition-colors">
              <td class="p-4 flex items-center gap-3">
                <div class="w-10 h-10 rounded-full bg-blue-500/20 text-cs-primary flex items-center justify-center font-bold text-lg">
                  {{ (paciente.nome || 'P').charAt(0) }}
                </div>
                <div>
                  <p class="m-0 font-medium text-cs-text">{{ paciente.nome }}</p>
                </div>
              </td>
              <td class="p-4 text-cs-muted text-sm">{{ paciente.ultima ? (paciente.ultima | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
              <td class="p-4 text-cs-text text-sm">{{ paciente.proxima ? (paciente.proxima | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
            </tr>
            <tr *ngIf="pacientes.length === 0">
              <td colspan="3" class="p-8 text-center text-cs-muted">Nenhum paciente agendado até o momento.</td>
            </tr>
          </tbody>
        </table></div>
      </div>
    </div>
  `
})
export class PacientesViewComponent implements OnInit {
  pacientes: { id: string; nome: string; ultima?: string; proxima?: string }[] = [];
  loading = true;

  private agendamentos = inject(AgendamentoService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.agendamentos.listarPorDentista(this.auth.getSubject() ?? '')
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loading = false)))
      .subscribe({
        next: (lista) => {
          const agora = Date.now();
          const mapa = new Map<string, { id: string; nome: string; ultima?: string; proxima?: string }>();
          lista.filter((a) => a.status !== 'CANCELADO')
            .sort((a, b) => new Date(a.inicioAt).getTime() - new Date(b.inicioAt).getTime())
            .forEach((a) => {
              const id = String(a.pacienteId);
              const p = mapa.get(id) ?? { id, nome: a.pacienteNome ?? 'Paciente' };
              if (new Date(a.inicioAt).getTime() <= agora) {
                p.ultima = a.inicioAt;
              } else {
                p.proxima ??= a.inicioAt;
              }
              mapa.set(id, p);
            });
          this.pacientes = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome));
        },
        error: () => undefined,
      });
  }
}
