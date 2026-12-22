import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AgendaAdminService, AgendaFormPayload, AgendaRule } from '../../services/agenda-admin.service';
import { ToastService } from '../../shared/toast.service';

interface DiaForm {
  dia: string;
  nome: string;
  ativo: boolean;
  inicio: string;
  fim: string;
  pausaInicio: string;
  pausaFim: string;
}

const DIAS: [string, string][] = [
  ['MONDAY', 'Segunda'], ['TUESDAY', 'Terça'], ['WEDNESDAY', 'Quarta'], ['THURSDAY', 'Quinta'],
  ['FRIDAY', 'Sexta'], ['SATURDAY', 'Sábado'], ['SUNDAY', 'Domingo'],
];

/** Sem estes horários salvos, o dentista não aparece com vagas para os pacientes. */
@Component({
  selector: 'app-dentista-agenda',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dentista-agenda.component.html',
})
export class DentistaAgendaComponent implements OnInit {
  @Input({ required: true }) dentistaId = '';

  loading = true;
  saving = false;
  erro = false;
  configurada = false;
  timezone = 'America/Sao_Paulo';
  duracao = 30;
  duracoes = [15, 20, 30, 40, 45, 60, 90, 120];
  dias: DiaForm[] = [];

  private service = inject(AgendaAdminService);
  private toast = inject(ToastService);

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erro = false;
    this.service.getByDentist(this.dentistaId).pipe(finalize(() => (this.loading = false))).subscribe({
      next: (agenda) => {
        this.configurada = agenda.regras.some((r) => r.ativo);
        this.timezone = agenda.timezone;
        this.duracao = agenda.slotDurationMin;
        this.duracoes = [...new Set([...this.duracoes, this.duracao])].sort((a, b) => a - b);
        this.dias = DIAS.map(([dia, nome]) => this.paraForm(dia, nome, agenda.regras.find((r) => r.diaSemana === dia)));
      },
      error: () => (this.erro = true),
    });
  }

  copiarParaDiasUteis(): void {
    const { inicio, fim, pausaInicio, pausaFim } = this.dias[0];
    this.dias.slice(0, 5).forEach((d) => Object.assign(d, { ativo: true, inicio, fim, pausaInicio, pausaFim }));
  }

  salvar(): void {
    const ativos = this.dias.filter((d) => d.ativo);
    const problema = ativos.map((d) => this.validar(d)).find(Boolean) ?? (ativos.length ? '' : 'Marque pelo menos um dia de atendimento.');
    if (problema) {
      this.toast.show(problema, 'Revise os horários', 'warning');
      return;
    }

    const payload: AgendaFormPayload = {
      dentistaId: this.dentistaId,
      timezone: this.timezone,
      slotDurationMin: this.duracao,
      horaInicioPadrao: ativos[0].inicio,
      horaFimPadrao: ativos[0].fim,
      regras: ativos.map((d) => ({
        diaSemana: d.dia, ativo: true, inicio: d.inicio, fim: d.fim,
        pausaInicio: d.pausaInicio || null, pausaFim: d.pausaFim || null,
      })),
    };
    this.saving = true;
    this.service.save(payload).pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.configurada = true;
        this.toast.show('Os pacientes já veem seus novos horários.', 'Agenda salva', 'success');
      },
      error: () => undefined, // o interceptor já avisou
    });
  }

  private validar(d: DiaForm): string {
    if (!d.inicio || !d.fim || d.inicio >= d.fim) {
      return `${d.nome}: o início deve ser antes do fim.`;
    }
    if (!d.pausaInicio !== !d.pausaFim) {
      return `${d.nome}: preencha o início e o fim da pausa, ou deixe os dois vazios.`;
    }
    if (d.pausaInicio && (d.pausaInicio >= d.pausaFim || d.pausaInicio < d.inicio || d.pausaFim > d.fim)) {
      return `${d.nome}: a pausa deve ficar dentro do horário de atendimento.`;
    }
    return '';
  }

  private paraForm(dia: string, nome: string, regra?: AgendaRule): DiaForm {
    const hora = (valor?: string | null, padrao = '') => (valor ? valor.slice(0, 5) : padrao);
    return {
      dia,
      nome,
      ativo: !!regra?.ativo,
      inicio: hora(regra?.inicio, '08:00'),
      fim: hora(regra?.fim, '18:00'),
      pausaInicio: hora(regra?.pausaInicio, regra ? '' : '12:00'),
      pausaFim: hora(regra?.pausaFim, regra ? '' : '13:00'),
    };
  }
}
