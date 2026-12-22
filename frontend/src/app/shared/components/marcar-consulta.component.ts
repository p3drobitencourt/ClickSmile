import { CommonModule } from '@angular/common';
import { Component, DestroyRef, EventEmitter, HostListener, Input, OnInit, Output, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { Paciente, RecepcaoService } from '../../recepcao/services/recepcao.service';
import { AgendamentoService } from '../../services/agendamento';
import { DentistDirectoryService, ScheduleSlot } from '../../services/dentist-directory.service';
import { dataLocal } from '../data';
import { ToastService } from '../toast.service';

/** Marca uma consulta nova ou, quando recebe uma existente, muda só a data e o horário. */
@Component({
  selector: 'app-marcar-consulta',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" (click)="fechar()">
      <form role="dialog" aria-modal="true" aria-labelledby="titulo-marcar" (ngSubmit)="salvar()" (click)="$event.stopPropagation()" class="bg-cs-panel text-cs-text border border-cs-border rounded-xl shadow-xl w-full max-w-md p-6 grid gap-4">
        <div>
          <h2 id="titulo-marcar" class="text-xl font-bold m-0">{{ remarcar ? 'Remarcar consulta' : 'Marcar consulta' }}</h2>
          <p class="m-0 mt-1 text-sm text-cs-muted">Dr(a). {{ dentistaNome }}<span *ngIf="remarcar">, marcada para {{ remarcar.inicioAt | date:"dd/MM 'às' HH:mm" }}</span></p>
        </div>
        <label *ngIf="!remarcar" class="text-sm font-medium">Paciente
          <select name="paciente" [(ngModel)]="pacienteId" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
            <option value="">{{ carregandoPacientes ? 'Carregando...' : pacientes.length ? 'Escolha o paciente' : 'Nenhum paciente cadastrado' }}</option>
            <option *ngFor="let p of pacientes" [value]="p.id">{{ p.nome }}</option>
          </select>
        </label>
        <label class="text-sm font-medium">Data
          <input name="data" type="date" [min]="hoje" [(ngModel)]="data" (ngModelChange)="carregarSlots()" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
        </label>
        <label class="text-sm font-medium">Horário
          <select name="horario" [(ngModel)]="horario" [disabled]="carregandoSlots" class="mt-1 w-full p-2.5 bg-cs-bg border border-cs-border text-cs-text rounded-lg">
            <option value="">{{ carregandoSlots ? 'Carregando...' : slots.length ? 'Escolha o horário' : 'Sem horários livres neste dia' }}</option>
            <option *ngFor="let s of slots" [value]="s.start">{{ s.start | date:'HH:mm' }}</option>
          </select>
        </label>
        <div class="flex justify-end gap-3">
          <button type="button" (click)="fechar()" class="px-4 py-2.5 border border-cs-border rounded-lg font-medium">Voltar</button>
          <button type="submit" [disabled]="salvando || !horario || (!remarcar && !pacienteId)" class="px-4 py-2.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg font-medium disabled:opacity-50">{{ salvando ? 'Salvando...' : remarcar ? 'Confirmar novo horário' : 'Marcar' }}</button>
        </div>
      </form>
    </div>
  `,
})
export class MarcarConsultaComponent implements OnInit {
  @Input({ required: true }) dentistaId!: string;
  @Input() dentistaNome = '';
  @Input() data = dataLocal();
  @Input() remarcar: { id?: string | number; inicioAt: string } | null = null;
  @Input() souDentista = false;
  @Output() fechado = new EventEmitter<void>();
  @Output() salvo = new EventEmitter<void>();

  readonly hoje = dataLocal();
  pacientes: Paciente[] = [];
  slots: ScheduleSlot[] = [];
  pacienteId = '';
  horario = '';
  carregandoPacientes = false;
  carregandoSlots = false;
  salvando = false;

  private busca?: Subscription;
  private agendamentos = inject(AgendamentoService);
  private directory = inject(DentistDirectoryService);
  private recepcao = inject(RecepcaoService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    if (this.remarcar) {
      this.data = dataLocal(new Date(this.remarcar.inicioAt));
    } else {
      this.carregandoPacientes = true;
      (this.souDentista ? this.recepcao.listarPacientesDoDentista() : this.recepcao.listarPacientes())
        .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.carregandoPacientes = false)))
        .subscribe({
          next: (p) => (this.pacientes = [...p].sort((a, b) => a.nome.localeCompare(b.nome))),
          error: () => undefined, // o interceptor já avisou
        });
    }
    if (this.data < this.hoje) this.data = this.hoje;
    this.carregarSlots();
  }

  carregarSlots(): void {
    this.busca?.unsubscribe();
    this.horario = '';
    this.slots = [];
    if (!this.data) return;
    this.carregandoSlots = true;
    this.busca = this.directory.getSlots(this.dentistaId, this.data, this.data)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.carregandoSlots = false)))
      .subscribe((s) => (this.slots = s));
  }

  @HostListener('document:keydown.escape')
  fechar(): void {
    if (!this.salvando) this.fechado.emit();
  }

  salvar(): void {
    if (this.salvando || !this.horario || (!this.remarcar && !this.pacienteId)) return;
    const quando = new Date(this.horario).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const pedido: Observable<unknown> = this.remarcar
      ? this.agendamentos.reagendar(String(this.remarcar.id), this.horario)
      : this.agendamentos.criar({ clienteId: this.pacienteId, dentistaId: this.dentistaId, dataHora: this.horario });
    this.salvando = true;
    pedido.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.salvando = false))).subscribe({
      next: () => {
        this.toast.show(`${quando}, com Dr(a). ${this.dentistaNome}.`, this.remarcar ? 'Consulta remarcada' : 'Consulta marcada', 'success');
        this.salvo.emit();
      },
      error: () => this.carregarSlots(), // provavelmente outra pessoa reservou
    });
  }
}
