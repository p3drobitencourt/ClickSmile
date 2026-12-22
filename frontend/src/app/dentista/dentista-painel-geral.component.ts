import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventClickArg, EventDropArg } from '@fullcalendar/core';
import ptBr from '@fullcalendar/core/locales/pt-br';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';
import { finalize, skip } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { AgendaAdminService } from '../services/agenda-admin.service';
import { AgendamentoService } from '../services/agendamento';
import { AgendamentoResumo } from '../services/agendamento.models';
import { ChatService, SessaoChatDetalhe, SessaoChatStatus, resumoDaMensagem } from '../services/chat.service';
import { ConversaComponent } from '../shared/components/conversa.component';
import { MarcarConsultaComponent } from '../shared/components/marcar-consulta.component';
import { dataLocal, quandoCurto, situacaoConsulta } from '../shared/data';
import { ToastService } from '../shared/toast.service';

@Component({
  selector: 'app-dentista-painel-geral',
  standalone: true,
  imports: [CommonModule, RouterLink, FullCalendarModule, ConversaComponent, MarcarConsultaComponent],
  templateUrl: './dentista-painel-geral.component.html',
  styleUrl: './dentista-painel-geral.component.scss'
})
export class DentistaPainelGeralComponent implements OnInit {
  chatAberto = false;
  semHorarios = false;
  sessoes: SessaoChatDetalhe[] = [];
  selecionada: SessaoChatDetalhe | null = null;

  consulta: AgendamentoResumo | null = null;
  cancelando = false;
  registrando = false;
  marcacao: { data: string; remarcar: AgendamentoResumo | null } | null = null;
  meuNome = '';
  readonly situacao = situacaoConsulta;
  readonly resumo = resumoDaMensagem;
  readonly quando = quandoCurto;
  private abrirSala: string | null = null;
  abrindoChat = false;

  calendarOptions: CalendarOptions = {
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    locale: ptBr,
    initialView: window.innerWidth < 768 ? 'timeGridDay' : 'timeGridWeek',
    headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' },
    height: 'auto',
    // O horário já está na régua ao lado; sem ele sobra espaço para o nome do paciente.
    views: { timeGrid: { displayEventTime: false } },
    slotMinTime: '07:00:00',
    slotMaxTime: '20:00:00',
    allDaySlot: false,
    nowIndicator: true,
    editable: true,
    eventDurationEditable: false,
    longPressDelay: 400,
    eventAllow: (_, evento) => !!evento?.start && evento.start.getTime() > Date.now(),
    dateClick: (info) => this.marcar(dataLocal(info.date)),
    eventClick: (info) => this.abrirConsulta(info),
    eventDrop: (info) => this.reagendar(info),
    events: []
  };

  private auth = inject(AuthService);
  private agendamentoService = inject(AgendamentoService);
  private agendas = inject(AgendaAdminService);
  private chat = inject(ChatService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  readonly dentistaId = this.auth.getSubject() ?? '';

  /** Conversas que esperam alguma ação do dentista. */
  get pendentes(): number {
    return this.sessoes.filter((s) => s.status === SessaoChatStatus.PENDING || s.naoLidas).length;
  }

  get consultaFutura(): boolean {
    return !!this.consulta && new Date(this.consulta.inicioAt).getTime() > Date.now();
  }

  ngOnInit(): void {
    this.auth.getProfile().then((p) => (this.meuNome = p?.nome ?? ''));
    this.carregarAgenda();
    this.agendas.getByDentist(this.dentistaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (a) => {
        const regras = a.regras.filter((r) => r.ativo);
        this.semHorarios = regras.length === 0;
        if (regras.length) {
          // Mostra o expediente inteiro, mesmo de quem atende bem cedo ou à noite.
          const inicio = regras.map((r) => r.inicio).sort()[0];
          const fim = regras.map((r) => r.fim).sort().at(-1)!;
          this.calendarOptions = {
            ...this.calendarOptions,
            slotMinTime: inicio < '07:00' ? inicio : '07:00:00',
            slotMaxTime: fim > '20:00' ? '24:00:00' : '20:00:00',
          };
        }
      },
      error: () => undefined,
    });

    this.chat.agendaAlterada$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.carregarAgenda());
    this.chat.sessoes$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((s) => s && this.mostrarSessoes(s));
    this.chat.atualizarSessoes();
    this.chat.solicitacoes$.pipe(skip(1), takeUntilDestroyed(this.destroyRef)).subscribe((s) => {
      if (s.length) {
        this.toast.show('Um paciente quer conversar com você.', 'Nova conversa', 'info');
      }
    });
  }

  selecionar(sessao: SessaoChatDetalhe | null): void {
    this.selecionada = sessao;
    this.chatAberto = true;
  }

  statusMudou(status: SessaoChatStatus): void {
    if (this.selecionada) {
      this.selecionada = { ...this.selecionada, status };
    }
    this.chat.atualizarSessoes();
    this.carregarAgenda();
  }

  @HostListener('document:keydown.escape')
  fecharConsulta(): void {
    if (!this.cancelando) {
      this.consulta = null;
    }
  }

  conversarComPaciente(): void {
    const pacienteId = this.consulta?.pacienteUsuarioId;
    if (!pacienteId || this.abrindoChat) return;
    this.abrindoChat = true;
    this.chat.solicitarChat(pacienteId, this.dentistaId)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.abrindoChat = false)))
      .subscribe({
        next: (sala) => {
          this.consulta = null;
          this.chatAberto = true;
          this.abrirSala = sala.id;
          this.chat.atualizarSessoes();
        },
        error: () => undefined, // o interceptor já avisou
      });
  }

  marcar(data = dataLocal()): void {
    if (data < dataLocal()) return;
    this.marcacao = { data, remarcar: null };
  }

  remarcarConsulta(): void {
    if (!this.consulta) return;
    this.marcacao = { data: dataLocal(), remarcar: this.consulta };
    this.consulta = null;
  }

  marcacaoSalva(): void {
    this.marcacao = null;
    this.carregarAgenda();
  }

  registrarPresenca(compareceu: boolean): void {
    if (!this.consulta || this.registrando) return;
    this.registrando = true;
    this.agendamentoService.registrarPresenca(String(this.consulta.id), compareceu)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.registrando = false)))
      .subscribe({
        next: () => {
          this.toast.show(compareceu ? 'Consulta marcada como realizada.' : 'Falta registrada.', 'Presença registrada', 'success');
          this.consulta = null;
          this.carregarAgenda();
        },
        error: () => undefined, // o interceptor já avisou
      });
  }

  cancelarConsulta(): void {
    if (!this.consulta || this.cancelando) return;
    this.cancelando = true;
    this.agendamentoService.cancelar(String(this.consulta.id))
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.cancelando = false;
        this.consulta = null;
      }))
      .subscribe({
        next: () => {
          this.toast.show('O horário voltou a ficar livre.', 'Consulta cancelada', 'success');
          this.carregarAgenda();
        },
        error: () => undefined,
      });
  }

  private abrirConsulta(info: EventClickArg): void {
    this.consulta = info.event.extendedProps['consulta'];
  }

  private reagendar(info: EventDropArg): void {
    const inicio = info.event.start;
    if (!inicio) {
      info.revert();
      return;
    }
    const quando = inicio.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    if (!confirm(`Mudar a consulta de ${info.event.title} para ${quando}?`)) {
      info.revert();
      return;
    }
    this.agendamentoService.reagendar(info.event.id, inicio.toISOString()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.show(`Nova data: ${quando}.`, 'Consulta remarcada', 'success');
        this.carregarAgenda();
      },
      error: () => info.revert(),
    });
  }

  private carregarAgenda(): void {
    this.agendamentoService.listarPorDentista(this.dentistaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (lista) => {
        this.calendarOptions = {
          ...this.calendarOptions,
          events: lista.filter((a) => a.status !== 'CANCELADO').map((a) => {
            const passou = new Date(a.inicioAt).getTime() <= Date.now();
            return {
              id: String(a.id),
              title: a.pacienteNome ?? 'Paciente',
              start: a.inicioAt,
              end: a.fimAt,
              editable: !passou,
              classNames: a.status === 'NAO_COMPARECEU' ? ['consulta-passada', 'consulta-falta'] : passou ? ['consulta-passada'] : [],
              extendedProps: { consulta: a },
            };
          }),
        };
      },
      error: () => undefined,
    });
  }

  private mostrarSessoes(sessoes: SessaoChatDetalhe[]): void {
    this.sessoes = [...sessoes].sort((a, b) => Number(b.status === 'PENDING') - Number(a.status === 'PENDING')
      || (b.ultimaMensagemEm ?? '').localeCompare(a.ultimaMensagemEm ?? ''));
    const id = this.abrirSala ?? this.selecionada?.id;
    this.selecionada = sessoes.find((s) => s.id === id) ?? null;
    if (this.selecionada) this.abrirSala = null;
  }
}
