import { Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AgendamentoService } from '../services/agendamento';
import { DentistDirectoryService, ScheduleSlot } from '../services/dentist-directory.service';
import { dataLocal, rotulo } from '../shared/data';
import { ToastService } from '../shared/toast.service';
import { AgendaDiaDentista, AgendamentoDTO, Paciente, RecepcaoService } from './services/recepcao.service';

@Component({
  selector: 'app-recepcao-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-[calc(100dvh-var(--cs-topbar))] bg-cs-bg text-cs-text p-4 lg:p-6 overflow-y-auto">
      <header class="bg-cs-surface p-6 rounded-xl shadow-sm border border-cs-border mb-6 flex flex-wrap justify-between items-center gap-4">
        <div>
          <p class="text-sm font-semibold text-cs-success uppercase tracking-wider mb-1">Recepção</p>
          <h1 class="text-2xl font-bold text-cs-text m-0">Agenda do Dia</h1>
        </div>
        <div class="flex items-center gap-3">
          <label for="data-agenda" class="text-sm text-cs-muted">Data</label>
          <input id="data-agenda" type="date" [value]="dataSelecionada" (change)="onDateChange($event)"
                 class="bg-cs-bg-elevated border border-cs-border rounded-lg px-3 py-2 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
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
          <div class="bg-cs-surface p-4 border-b border-cs-border flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm">
            <h2 class="text-lg font-semibold text-cs-text flex items-center gap-2">
              <span class="w-8 h-8 rounded-full bg-emerald-500/20 text-cs-success flex items-center justify-center text-sm font-bold">
                {{ (agenda.dentistaNome || 'D').charAt(0) }}
              </span>
              Dr(a). {{ agenda.dentistaNome }}
            </h2>
            <button type="button" (click)="abrirMarcacao(agenda)" class="shrink-0 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium">Marcar consulta</button>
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
                          'bg-emerald-500/10 text-cs-success border border-emerald-500/20': ag.status === 'CONFIRMADO',
                          'bg-cs-danger/10 text-cs-danger border border-cs-danger/20': ag.status === 'CANCELADO',
                          'bg-amber-500/10 text-cs-warning border border-amber-500/20': ag.status === 'PENDENTE'
                        }">
                    {{ rotulo(ag.status) }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-3">
                  <p class="m-0 text-cs-text font-medium truncate">{{ ag.pacienteNome }}</p>
                  <button *ngIf="podeCancelar(ag)" type="button" (click)="cancelar(ag)" [disabled]="ocupado" class="px-3 py-1.5 rounded-lg border border-cs-border hover:border-cs-danger text-sm">Cancelar</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div *ngIf="marcando as dentista" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" (click)="fechar()">
      <form role="dialog" aria-modal="true" aria-labelledby="titulo-marcar" (ngSubmit)="marcar()" (click)="$event.stopPropagation()" class="bg-cs-panel text-cs-text border border-cs-border rounded-xl shadow-xl w-full max-w-md p-6 grid gap-4">
        <div>
          <h2 id="titulo-marcar" class="text-xl font-bold m-0">Marcar consulta</h2>
          <p class="m-0 mt-1 text-sm text-cs-muted">Dr(a). {{ dentista.dentistaNome }}, {{ dataSelecionada + 'T12:00' | date:'dd/MM/yyyy' }}</p>
        </div>
        <label class="text-sm font-medium">Paciente
          <select name="paciente" [(ngModel)]="pacienteId" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
            <option value="">{{ pacientes.length ? 'Escolha o paciente' : 'Nenhum paciente cadastrado' }}</option>
            <option *ngFor="let p of pacientes" [value]="p.id">{{ p.nome }}</option>
          </select>
        </label>
        <label class="text-sm font-medium">Horário
          <select name="horario" [(ngModel)]="horario" [disabled]="carregandoSlots" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
            <option value="">{{ carregandoSlots ? 'Carregando...' : slots.length ? 'Escolha o horário' : 'Sem horários livres neste dia' }}</option>
            <option *ngFor="let s of slots" [value]="s.start">{{ s.start | date:'HH:mm' }}</option>
          </select>
        </label>
        <div class="flex justify-end gap-3">
          <button type="button" (click)="fechar()" class="px-4 py-2.5 border border-cs-border rounded-lg font-medium">Voltar</button>
          <button type="submit" [disabled]="ocupado || !pacienteId || !horario" class="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-medium disabled:opacity-50">{{ ocupado ? 'Marcando...' : 'Marcar' }}</button>
        </div>
      </form>
    </div>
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

  marcando: AgendaDiaDentista | null = null;
  pacientes: Paciente[] = [];
  slots: ScheduleSlot[] = [];
  carregandoSlots = false;
  ocupado = false;
  pacienteId = '';
  horario = '';
  readonly rotulo = rotulo;

  private consultaDoDia?: Subscription;
  private recepcaoService = inject(RecepcaoService);
  private agendamentos = inject(AgendamentoService);
  private directory = inject(DentistDirectoryService);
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

  abrirMarcacao(agenda: AgendaDiaDentista): void {
    this.marcando = agenda;
    this.pacienteId = '';
    this.recepcaoService.listarPacientes().subscribe({
      next: (p) => (this.pacientes = [...p].sort((a, b) => a.nome.localeCompare(b.nome))),
      error: () => undefined,
    });
    this.carregarSlots();
  }

  @HostListener('document:keydown.escape')
  fechar(): void {
    this.marcando = null;
  }

  marcar(): void {
    if (!this.marcando || !this.pacienteId || !this.horario || this.ocupado) return;
    this.ocupado = true;
    this.agendamentos.criar({ clienteId: this.pacienteId, dentistaId: this.marcando.dentistaId, dataHora: this.horario })
      .pipe(finalize(() => (this.ocupado = false)))
      .subscribe({
        next: () => {
          this.toast.show('A consulta já está na agenda do dentista.', 'Consulta marcada', 'success');
          this.fechar();
          this.carregarAgendas();
        },
        error: () => this.carregarSlots(),
      });
  }

  private carregarSlots(): void {
    if (!this.marcando) return;
    this.horario = '';
    this.slots = [];
    this.carregandoSlots = true;
    this.directory.getSlots(this.marcando.dentistaId, this.dataSelecionada, this.dataSelecionada)
      .pipe(finalize(() => (this.carregandoSlots = false)))
      .subscribe((s) => (this.slots = s));
  }
}
