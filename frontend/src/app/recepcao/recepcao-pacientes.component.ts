import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AgendamentoService } from '../services/agendamento';
import { AgendamentoResumo } from '../services/agendamento.models';
import { situacaoConsulta } from '../shared/data';
import { linkWhatsapp } from '../shared/whatsapp';
import { ToastService } from '../shared/toast.service';
import { RecepcaoService, Paciente } from './services/recepcao.service';

@Component({
  selector: 'app-recepcao-pacientes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-[calc(100dvh-var(--cs-topbar))] bg-cs-bg text-cs-text p-4 lg:p-6 overflow-y-auto">
      <header class="bg-cs-surface p-6 rounded-xl shadow-sm border border-cs-border mb-6 flex flex-wrap justify-between items-center gap-4">
        <div>
          <p class="text-sm font-semibold text-cs-success uppercase tracking-wider mb-1">Recepção</p>
          <h1 class="text-2xl font-bold text-cs-text m-0">Pacientes da Clínica</h1>
        </div>
        <button (click)="abrirModal()" class="bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
          Novo Paciente
        </button>
      </header>

      <div *ngIf="loading" class="flex justify-center p-12">
        <div class="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
      </div>

      <div class="bg-cs-surface rounded-xl border border-cs-border overflow-hidden shadow-sm" *ngIf="!loading">
        <div class="p-4 border-b border-cs-border">
          <div class="relative">
            <input type="text" placeholder="Buscar por nome, e-mail ou telefone" aria-label="Buscar paciente" 
                   (input)="onSearch($event)"
                   class="w-full bg-cs-bg border border-cs-border rounded-lg pl-10 pr-4 py-2.5 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-cs-muted absolute left-3 top-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
        </div>

        <div class="overflow-x-auto"><table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-cs-bg text-cs-muted text-xs uppercase tracking-wider">
              <th class="p-4 font-semibold">Paciente</th>
              <th class="p-4 font-semibold">Contato</th>
              <th class="p-4 font-semibold text-right">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-cs-border">
            <tr *ngFor="let paciente of pacientesFiltrados" class="hover:bg-cs-surface transition-colors">
              <td class="p-4">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 shrink-0 rounded-full bg-emerald-500/20 text-cs-success flex items-center justify-center font-bold text-lg">
                    {{ (paciente.nome || 'P').charAt(0) }}
                  </div>
                  <div>
                    <p class="font-medium text-cs-text">{{ paciente.nome }}</p>
                  </div>
                </div>
              </td>
              <td class="p-4">
                <p class="text-sm text-cs-muted">{{ paciente.email || 'Sem e-mail' }}</p>
                <p class="text-xs text-cs-muted"><span class="mr-3">{{ paciente.telefone || 'Sem telefone' }}</span><a *ngIf="whatsapp(paciente.telefone) as w" [href]="w" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-cs-text underline"><i class="pi pi-whatsapp" aria-hidden="true"></i>WhatsApp</a></p>
              </td>
              <td class="p-4 text-right whitespace-nowrap">
                <button *ngIf="!paciente.temAcesso" type="button" (click)="abrirModal(paciente)" class="mr-2 px-3 py-2 rounded-lg border border-cs-border text-cs-text text-sm font-medium">Editar</button>
                <button type="button" (click)="verHistorico(paciente)" class="px-3 py-2 rounded-lg border border-cs-border text-cs-text text-sm font-medium">Ver histórico</button>
              </td>
            </tr>
            <tr *ngIf="pacientesFiltrados.length === 0">
              <td colspan="3" class="p-8 text-center text-cs-muted">Nenhum paciente encontrado.</td>
            </tr>
          </tbody>
        </table></div>
      </div>
    </div>

    <!-- Modal Novo Paciente -->
    <div *ngIf="historicoDe as p" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" (click)="historicoDe = null">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-historico" (click)="$event.stopPropagation()" class="bg-cs-panel text-cs-text border border-cs-border rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 id="titulo-historico" class="text-xl font-bold m-0 mb-4">Consultas de {{ p.nome }}</h2>
        <p *ngIf="!historico" class="text-cs-muted">Carregando...</p>
        <p *ngIf="historico?.length === 0" class="text-cs-muted">Nenhuma consulta registrada.</p>
        <ul class="list-none m-0 p-0 max-h-80 overflow-y-auto divide-y divide-cs-border">
          <li *ngFor="let a of historico" class="py-3 flex justify-between gap-3 text-sm">
            <span>{{ a.inicioAt | date:"dd/MM/yyyy 'às' HH:mm" }}<br><span class="text-cs-muted">Dr(a). {{ a.dentistaNome }}</span></span>
            <span class="text-cs-muted">{{ situacao(a.status, a.inicioAt) }}</span>
          </li>
        </ul>
        <button type="button" (click)="historicoDe = null" class="w-full mt-4 py-2.5 border border-cs-border rounded-lg font-medium">Fechar</button>
      </div>
    </div>

    <div *ngIf="modalAberto" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div role="dialog" aria-modal="true" [attr.aria-label]="novoPaciente.id ? 'Editar paciente' : 'Cadastrar paciente'" class="bg-cs-panel border border-cs-border rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        <div class="p-6 border-b border-cs-border flex justify-between items-center">
          <h2 class="text-xl font-bold text-cs-text">{{ novoPaciente.id ? 'Editar Paciente' : 'Cadastrar Paciente' }}</h2>
          <button type="button" aria-label="Fechar" (click)="fecharModal()" class="text-cs-muted hover:text-cs-text transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <form (ngSubmit)="salvarPaciente()">
          <div class="p-6 space-y-4">
            <div>
              <label for="novo-1" class="block text-sm font-medium text-cs-muted mb-1">Nome Completo *</label>
              <input id="novo-1" type="text" [(ngModel)]="novoPaciente.nome" name="nome" required
                     class="w-full bg-cs-bg border border-cs-border rounded-lg px-4 py-2.5 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
            </div>
            <div>
              <label for="novo-2" class="block text-sm font-medium text-cs-muted mb-1">Email</label>
              <input id="novo-2" type="email" [(ngModel)]="novoPaciente.email" name="email"
                     class="w-full bg-cs-bg border border-cs-border rounded-lg px-4 py-2.5 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
            </div>
            <div>
              <label for="novo-3" class="block text-sm font-medium text-cs-muted mb-1">Telefone / WhatsApp</label>
              <input id="novo-3" type="text" [(ngModel)]="novoPaciente.telefone" name="telefone"
                     class="w-full bg-cs-bg border border-cs-border rounded-lg px-4 py-2.5 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
            </div>
            <div *ngIf="!novoPaciente.id">
              <label for="novo-4" class="block text-sm font-medium text-cs-muted mb-1">CPF / Documento</label>
              <input id="novo-4" type="text" [(ngModel)]="novoPaciente.cpf" name="cpf"
                     class="w-full bg-cs-bg border border-cs-border rounded-lg px-4 py-2.5 text-sm text-cs-text focus:ring-2 focus:ring-cs-primary transition-all">
            </div>
          </div>
          <div class="p-6 border-t border-cs-border bg-cs-bg flex justify-end gap-3">
            <button type="button" (click)="fecharModal()" class="px-4 py-2 text-cs-muted hover:text-cs-text transition-colors">Cancelar</button>
            <button type="submit" [disabled]="salvando" class="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white px-6 py-2 rounded-lg font-medium transition-colors shadow-sm">
              {{ salvando ? 'Salvando...' : 'Salvar Paciente' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  `
})
export class RecepcaoPacientesComponent implements OnInit {
  readonly whatsapp = linkWhatsapp;
  pacientes: Paciente[] = [];
  pacientesFiltrados: Paciente[] = [];
  loading = false;
  termo = '';

  modalAberto = false;
  salvando = false;
  novoPaciente: Partial<Paciente> = {};
  historicoDe: Paciente | null = null;
  historico: AgendamentoResumo[] | null = null;
  readonly situacao = situacaoConsulta;

  private recepcaoService = inject(RecepcaoService);
  private agendamentos = inject(AgendamentoService);
  private toast = inject(ToastService);

  ngOnInit() {
    this.carregarPacientes();
  }

  carregarPacientes() {
    this.loading = true;
    this.recepcaoService.listarPacientes().subscribe({
      next: (dados) => {
        this.pacientes = dados;
        this.pacientesFiltrados = dados;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  onSearch(event: any) {
    this.termo = event.target.value.toLowerCase();
    this.pacientesFiltrados = this.pacientes.filter(p => [p.nome, p.email, p.telefone].some(v => v?.toLowerCase().includes(this.termo)));
  }

  verHistorico(paciente: Paciente) {
    this.historicoDe = paciente;
    this.historico = null;
    this.agendamentos.listarPorPaciente(paciente.id).subscribe({
      next: (lista) => (this.historico = [...lista].sort((a, b) => new Date(b.inicioAt).getTime() - new Date(a.inicioAt).getTime())),
      error: () => (this.historicoDe = null),
    });
  }

  abrirModal(paciente?: Paciente) {
    this.novoPaciente = paciente ? { id: paciente.id, nome: paciente.nome, email: paciente.email, telefone: paciente.telefone } : {};
    this.modalAberto = true;
  }

  fecharModal() {
    this.modalAberto = false;
  }

  salvarPaciente() {
    if (!this.novoPaciente.nome?.trim()) {
      this.toast.show('Informe o nome do paciente.', 'Revise os dados', 'warning');
      return;
    }
    this.salvando = true;
    const { id, ...dados } = this.novoPaciente;
    (id ? this.recepcaoService.atualizarPaciente(id, dados) : this.recepcaoService.criarPaciente(dados)).subscribe({
      next: (p) => {
        this.salvando = false;
        this.toast.show(id ? 'Os dados foram atualizados.' : `${p.nome} já pode ter consultas marcadas.`, id ? 'Paciente salvo' : 'Paciente cadastrado', 'success');
        this.fecharModal();
        this.carregarPacientes();
      },
      error: () => {
        this.salvando = false;
      }
    });
  }
}
