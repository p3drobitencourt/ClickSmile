import { Component, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { AgendamentoService } from '../services/agendamento';
import { AuthService } from '../auth/auth.service';
import { FormsModule } from '@angular/forms';
import { linkWhatsapp } from '../shared/whatsapp';
import { RecepcaoService } from '../recepcao/services/recepcao.service';

interface LinhaPaciente { id: string; nome: string; telefone?: string; email?: string; ultima?: string; proxima?: string; faltas: number }

@Component({
  selector: 'app-pacientes-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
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
        <div class="p-4 border-b border-cs-border"><input type="search" [(ngModel)]="termo" placeholder="Buscar por nome, e-mail ou telefone" aria-label="Buscar paciente" class="w-full bg-cs-bg border border-cs-border rounded-lg px-4 py-2.5 text-sm text-cs-text"></div>
        <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-cs-bg text-cs-muted text-xs uppercase tracking-wider">
              <th class="p-4 font-semibold">Paciente</th>
              <th class="p-4 font-semibold">Contato</th>
              <th class="p-4 font-semibold">Última consulta</th>
              <th class="p-4 font-semibold">Próxima</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-cs-border">
            <tr *ngFor="let paciente of filtrados" class="hover:bg-cs-surface transition-colors">
              <td class="p-4 flex items-center gap-3">
                <div class="w-10 h-10 shrink-0 rounded-full bg-blue-500/20 text-cs-primary flex items-center justify-center font-bold text-lg">
                  {{ (paciente.nome || 'P').charAt(0) }}
                </div>
                <div>
                  <p class="m-0 font-medium text-cs-text">{{ paciente.nome }}</p>
                  <p *ngIf="paciente.faltas" class="m-0 text-xs text-cs-muted">{{ paciente.faltas }} {{ paciente.faltas === 1 ? 'falta' : 'faltas' }}</p>
                </div>
              </td>
              <td class="p-4 text-sm text-cs-muted"><a *ngIf="paciente.telefone" [href]="'tel:' + paciente.telefone" class="text-cs-text mr-3">{{ paciente.telefone }}</a><a *ngIf="whatsapp(paciente.telefone) as w" [href]="w" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-cs-text underline"><i class="pi pi-whatsapp" aria-hidden="true"></i>WhatsApp</a><span class="block">{{ paciente.email }}</span></td>
              <td class="p-4 text-cs-muted text-sm">{{ paciente.ultima ? (paciente.ultima | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
              <td class="p-4 text-cs-text text-sm">{{ paciente.proxima ? (paciente.proxima | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
            </tr>
            <tr *ngIf="filtrados.length === 0">
              <td colspan="4" class="p-8 text-center text-cs-muted">{{ termo ? 'Nenhum paciente encontrado.' : 'Nenhum paciente agendado até o momento.' }}</td>
            </tr>
          </tbody>
        </table></div>
      </div>
    </div>
  `
})
export class PacientesViewComponent implements OnInit {
  pacientes: LinhaPaciente[] = [];
  termo = '';
  readonly whatsapp = linkWhatsapp;
  loading = true;

  get filtrados(): LinhaPaciente[] {
    const t = this.termo.trim().toLowerCase();
    return this.pacientes.filter((p) => !t || [p.nome, p.email, p.telefone].some((v) => v?.toLowerCase().includes(t)));
  }

  private cadastros = inject(RecepcaoService);
  private agendamentos = inject(AgendamentoService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.agendamentos.listarPorDentista(this.auth.getSubject() ?? '')
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loading = false)))
      .subscribe({
        next: (lista) => {
          const agora = Date.now();
          const mapa = new Map<string, LinhaPaciente>();
          lista.filter((a) => a.status !== 'CANCELADO')
            .sort((a, b) => new Date(a.inicioAt).getTime() - new Date(b.inicioAt).getTime())
            .forEach((a) => {
              const id = String(a.pacienteId);
              const p = mapa.get(id) ?? { id, nome: a.pacienteNome ?? 'Paciente', faltas: 0 };
              if (a.status === 'NAO_COMPARECEU') p.faltas++;
              if (new Date(a.inicioAt).getTime() <= agora) {
                if (a.status !== 'NAO_COMPARECEU') p.ultima = a.inicioAt;
              } else {
                p.proxima ??= a.inicioAt;
              }
              mapa.set(id, p);
            });
          this.pacientes = [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome));
          this.carregarContatos();
        },
        error: () => undefined,
      });
  }

  private carregarContatos(): void {
    this.cadastros.listarPacientesDoDentista().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        const contatos = new Map(lista.map((c) => [c.id, c]));
        this.pacientes = this.pacientes.map((p) => ({ ...p, telefone: contatos.get(p.id)?.telefone, email: contatos.get(p.id)?.email }));
      },
      error: () => undefined,
    });
  }
}
