import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AgendamentoService } from '../services/agendamento';
import { MarcarConsultaComponent } from '../shared/components/marcar-consulta.component';
import { dataLocal, situacaoConsulta } from '../shared/data';
import { ToastService } from '../shared/toast.service';
import { AgendaDiaDentista, AgendamentoDTO, RecepcaoService } from './services/recepcao.service';

@Component({
  selector: 'app-recepcao-dashboard',
  standalone: true,
  imports: [CommonModule, MarcarConsultaComponent],
  template: `
    <div class="min-h-[calc(100dvh-var(--cs-topbar))] bg-cs-bg text-cs-text p-4 lg:p-6 overflow-y-auto">
      <header class="bg-cs-surface p-6 rounded-xl shadow-sm border border-cs-border mb-6 flex flex-wrap justify-between items-center gap-4">
        <div>
          <p class="text-sm font-semibold text-cs-success uppercase tracking-wider mb-1">Recepção</p>
          <h1 class="text-2xl font-bold text-cs-text m-0">Agenda do Dia</h1>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" (click)="mudarDia(-1)" aria-label="Dia anterior" class="w-10 h-10 rounded-lg border border-cs-border"><i class="pi pi-chevron-left"></i></button>
          <label for="data-agenda" class="sr-only sm:not-sr-only text-sm text-cs-muted">Data</label>
          <input id="data-agenda" type="date" [value]="dataSelecionada" (change)="onDateChange($event)"
                 class="bg-cs-bg-elevated border border-cs-border rounded-lg px-3 py-2 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
          <button type="button" (click)="mudarDia(1)" aria-label="Próximo dia" class="w-10 h-10 rounded-lg border border-cs-border"><i class="pi pi-chevron-right"></i></button>
        </div>
      </header>

      <div *ngIf="loading" class="flex justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
      </div>

      <div *ngIf="!loading && agendas.length === 0" class="text-center p-12 bg-cs-surface rounded-xl border border-cs-border">
        <p class="text-cs-muted">A clínica ainda não tem dentistas cadastrados.</p>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-2 gap-6" *ngIf="!loading && agendas.length > 0">
        <div *ngFor="let agenda of agendas" class="bg-cs-surface rounded-xl border border-cs-border overflow-hidden shadow-sm flex flex-col max-h-[560px]">
          <div class="bg-cs-surface p-4 border-b border-cs-border flex items-center justify-between gap-3 sticky top-0 z-10 backdrop-blur-sm">
            <h2 class="text-lg font-semibold text-cs-text flex items-center gap-2">
              <span class="w-8 h-8 shrink-0 rounded-full bg-emerald-500/20 text-cs-success flex items-center justify-center text-sm font-bold">
                {{ (agenda.dentistaNome || 'D').charAt(0) }}
              </span>
              Dr(a). {{ agenda.dentistaNome }}
            </h2>
            <button *ngIf="dataSelecionada >= hoje" type="button" (click)="abrirMarcacao(agenda)" class="shrink-0 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium">Marcar consulta</button>
          </div>
          
          <div class="p-4 flex-1 overflow-y-auto custom-scrollbar">
            <div *ngIf="agenda.agendamentos.length === 0" class="flex flex-col items-center justify-center py-10 text-cs-muted gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p class="text-sm">Nenhuma consulta neste dia</p>
            </div>

            <div class="space-y-3">
              <div *ngFor="let ag of agenda.agendamentos" 
                   class="p-3 rounded-lg border border-cs-border bg-cs-bg hover:border-emerald-500/30 hover:bg-cs-surface transition-colors group">
                <div class="flex justify-between items-start mb-2">
                  <span class="text-cs-success font-mono font-bold">{{ ag.inicioAt | date:'HH:mm' }}</span>
                  <span class="text-xs px-2 py-1 rounded-full font-medium"
                        [ngClass]="{
                          'bg-emerald-500/10 text-cs-success border border-emerald-500/20': ag.status === 'CONFIRMADO' || ag.status === 'CONCLUIDO',
                          'bg-cs-danger/10 text-cs-danger border border-cs-danger/20': ag.status === 'CANCELADO' || ag.status === 'NAO_COMPARECEU',
                          'bg-amber-500/10 text-cs-warning border border-amber-500/20': ag.status === 'PENDENTE'
                        }">
                    {{ situacao(ag.status, ag.inicioAt) }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <p class="m-0 text-cs-text font-medium truncate">{{ ag.pacienteNome }}</p>
                  <div class="flex gap-2" *ngIf="podeCancelar(ag); else passou">
                    <button type="button" (click)="abrirMarcacao(agenda, ag)" [disabled]="ocupado" class="px-3 py-1.5 rounded-lg border border-cs-border text-sm">Remarcar</button>
                    <button type="button" (click)="cancelar(ag)" [disabled]="ocupado" class="px-3 py-1.5 rounded-lg border border-cs-border hover:border-cs-danger text-sm">Cancelar</button>
                  </div>
                  <ng-template #passou>
                    <div class="flex gap-2" *ngIf="ag.status !== 'CANCELADO'">
                      <button *ngIf="ag.status !== 'CONCLUIDO'" type="button" (click)="presenca(ag, true)" [disabled]="ocupado" class="px-3 py-1.5 rounded-lg border border-cs-border text-sm">Compareceu</button>
                      <button *ngIf="ag.status !== 'NAO_COMPARECEU'" type="button" (click)="presenca(ag, false)" [disabled]="ocupado" class="px-3 py-1.5 rounded-lg border border-cs-border hover:border-cs-danger text-sm">Faltou</button>
                    </div>
                  </ng-template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <app-marcar-consulta *ngIf="marcacao as m" [dentistaId]="m.agenda.dentistaId" [dentistaNome]="m.agenda.dentistaNome" [data]="dataSelecionada" [remarcar]="m.remarcar"
                         (fechado)="marcacao = null" (salvo)="salvou()"></app-marcar-consulta>
  `,
  styles: [`
    .custom-scrollbar::-webkit-scrollbar {
      width: 6px;
    }
    .custom-scrollbar::-webkit-scrollbar-track {
      background: transparent;
    }
    .custom-scrollbar::-webkit-scrollbar-thumb {
      background-color: var(--cs-border);
      border-radius: 20px;
    }
  `]
})
export class RecepcaoDashboardComponent implements OnInit {
  dataSelecionada: string;
  agendas: AgendaDiaDentista[] = [];
  loading = false;

  marcacao: { agenda: AgendaDiaDentista; remarcar: AgendamentoDTO | null } | null = null;
  ocupado = false;
  readonly hoje = dataLocal();
  readonly situacao = situacaoConsulta;

  private consultaDoDia?: Subscription;
  private recepcaoService = inject(RecepcaoService);
  private agendamentos = inject(AgendamentoService);
  private toast = inject(ToastService);

  constructor() {
    const today = new Date();
    this.dataSelecionada = dataLocal(today);
  }

  ngOnInit() {
    this.carregarAgendas();
  }

  onDateChange(event: any) {
    if (!event.target.value) return;
    this.dataSelecionada = event.target.value;
    this.carregarAgendas();
  }

  carregarAgendas() {
    this.loading = true;
    // Trocar a data depressa não pode deixar a resposta de um dia antigo na tela.
    this.consultaDoDia?.unsubscribe();
    this.consultaDoDia = this.recepcaoService.listarAgendasDoDia(this.dataSelecionada).subscribe({
      next: (dados) => {
        this.agendas = dados;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  podeCancelar(ag: AgendamentoDTO): boolean {
    return ag.status !== 'CANCELADO' && new Date(ag.inicioAt).getTime() > Date.now();
  }

  cancelar(ag: AgendamentoDTO): void {
    if (!confirm(`Cancelar a consulta de ${ag.pacienteNome}?`)) return;
    this.ocupado = true;
    this.agendamentos.cancelar(ag.id).pipe(finalize(() => (this.ocupado = false))).subscribe({
      next: () => {
        this.toast.show('O horário foi liberado.', 'Consulta cancelada', 'success');
        this.carregarAgendas();
      },
      error: () => undefined, // o interceptor já avisou
    });
  }

  abrirMarcacao(agenda: AgendaDiaDentista, remarcar: AgendamentoDTO | null = null): void {
    this.marcacao = { agenda, remarcar };
  }

  salvou(): void {
    this.marcacao = null;
    this.carregarAgendas();
  }

  mudarDia(dias: number): void {
    const d = new Date(`${this.dataSelecionada}T12:00:00`);
    d.setDate(d.getDate() + dias);
    this.dataSelecionada = dataLocal(d);
    this.carregarAgendas();
  }

  presenca(ag: AgendamentoDTO, compareceu: boolean): void {
    this.ocupado = true;
    this.agendamentos.registrarPresenca(ag.id, compareceu).pipe(finalize(() => (this.ocupado = false))).subscribe({
      next: (r) => {
        ag.status = r.status ?? ag.status;
        this.toast.show(compareceu ? 'Consulta marcada como realizada.' : 'Falta registrada.', 'Presença registrada', 'success');
      },
      error: () => undefined,
    });
  }
}
