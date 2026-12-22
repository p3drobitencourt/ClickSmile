import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ChatMessageView, ChatService, SessaoChatDetalhe, SessaoChatStatus } from '../../services/chat.service';
import { DentistDirectoryService, ScheduleSlot } from '../../services/dentist-directory.service';
import { ToastService } from '../toast.service';

/** Mensagens de uma sala. É a mesma tela para paciente e dentista; só mudam as ações de cada um. */
@Component({
  selector: 'app-conversa',
  standalone: true,
  imports: [CommonModule, FormsModule],
  host: { class: 'flex flex-col flex-1 min-h-0' },
  template: `
    <div #lista class="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3" role="log" aria-label="Mensagens da conversa">
      <p *ngIf="carregando" class="m-auto text-sm text-cs-muted">Carregando mensagens...</p>
      <p *ngIf="!carregando && mensagens.length === 0" class="m-auto text-sm text-cs-muted text-center">Nenhuma mensagem ainda.</p>

      <ng-container *ngFor="let msg of mensagens; trackBy: porId">
        <p *ngIf="msg.isSystem" class="self-center m-0 text-center bg-cs-surface text-cs-muted text-xs py-1 px-3 rounded-full border border-cs-border">{{ msg.message }}</p>

        <div *ngIf="!msg.isSystem && !msg.isInvite" class="flex flex-col max-w-[85%]" [ngClass]="msg.mine ? 'self-end items-end' : 'self-start items-start'">
          <div class="px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
               [ngClass]="msg.mine ? 'bg-sky-700 text-white rounded-br-sm' : 'bg-cs-surface border border-cs-border text-cs-text rounded-bl-sm'">{{ msg.message }}</div>
          <span class="text-xs text-cs-muted mt-1 px-1">{{ msg.sentAt | date:'dd/MM HH:mm' }}</span>
        </div>

        <div *ngIf="msg.isInvite" class="self-center w-full max-w-sm bg-cs-surface border border-cs-primary/40 rounded-xl p-4 text-center">
          <strong class="block text-sm text-cs-text mb-2">{{ souDentista ? 'Horário sugerido por você' : 'O dentista sugeriu um horário' }}</strong>
          <span class="block text-cs-primary font-bold first-letter:uppercase">{{ msg.inviteDataHora | date:"EEEE, dd/MM 'às' HH:mm" }}</span>
          <button *ngIf="!souDentista && !expirado(msg)" type="button" (click)="aceitarConvite(msg)" [disabled]="!!aceitandoConvite || convitesAceitos.has(msg.id)"
                  class="w-full mt-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 px-4 rounded-lg text-sm disabled:opacity-60">
            {{ convitesAceitos.has(msg.id) ? 'Consulta marcada' : aceitandoConvite === msg.id ? 'Marcando...' : 'Aceitar horário' }}
          </button>
          <span *ngIf="expirado(msg)" class="block mt-2 text-xs text-cs-muted">Este horário já passou.</span>
        </div>
      </ng-container>
    </div>

    <div *ngIf="sessao.status === 'PENDING'" class="mx-4 mb-3 p-3 rounded-lg border border-cs-warning/40 bg-cs-warning/10 text-sm text-cs-text text-center">
      <ng-container *ngIf="souDentista; else esperando">
        <p class="m-0 mb-3">{{ sessao.clienteNome }} quer conversar com você.</p>
        <button type="button" (click)="aceitarConversa()" [disabled]="aceitando" class="w-full bg-sky-700 text-white font-semibold py-2.5 rounded-lg disabled:opacity-60">
          {{ aceitando ? 'Aceitando...' : 'Aceitar conversa' }}
        </button>
        <p class="m-0 mt-2 text-xs text-cs-muted">No primeiro contato, a avaliação inicial é marcada no próximo horário livre da sua agenda.</p>
      </ng-container>
      <ng-template #esperando>Aguardando o dentista aceitar. Você já pode escrever o motivo do contato.</ng-template>
    </div>
    <div *ngIf="encerrada" class="mx-4 mb-3 p-3 rounded-lg border border-cs-danger/40 bg-cs-danger/10 text-sm text-cs-text text-center">Esta conversa foi encerrada.</div>

    <div *ngIf="podeEscrever" class="p-3 border-t border-cs-border bg-cs-surface">
      <div *ngIf="convidando" class="mb-3 p-3 rounded-lg border border-cs-border bg-cs-bg">
        <label for="convite-horario" class="block text-sm text-cs-text mb-2">Horário livre para sugerir</label>
        <select id="convite-horario" [(ngModel)]="horarioConvite" [disabled]="carregandoSlots" class="w-full bg-cs-panel border border-cs-border text-cs-text rounded-lg p-2 text-sm">
          <option value="">{{ carregandoSlots ? 'Carregando...' : slots.length ? 'Escolha' : 'Nenhum horário livre nos próximos dias' }}</option>
          <option *ngFor="let s of slots" [value]="s.start">{{ s.start | date:"EEE dd/MM 'às' HH:mm" }}</option>
        </select>
        <div class="flex justify-end gap-2 mt-3">
          <button type="button" (click)="convidando = false" class="px-3 py-2 rounded-lg text-sm text-cs-text border border-cs-border">Voltar</button>
          <button type="button" (click)="enviarConvite()" [disabled]="!horarioConvite" class="px-3 py-2 rounded-lg text-sm bg-sky-700 text-white font-medium disabled:opacity-50">Enviar sugestão</button>
        </div>
      </div>
      <form (ngSubmit)="enviar()" class="flex gap-2 items-end">
        <button *ngIf="souDentista" type="button" (click)="abrirConvite()" title="Sugerir horário" aria-label="Sugerir horário" class="h-11 w-11 shrink-0 rounded-lg border border-cs-border text-cs-text"><i class="pi pi-calendar-plus"></i></button>
        <textarea name="mensagem" rows="1" maxlength="1000" [(ngModel)]="rascunho" (keydown.enter)="enviarComEnter($event)" aria-label="Mensagem" placeholder="Digite sua mensagem..."
                  class="flex-1 min-w-0 min-h-11 max-h-32 resize-none bg-cs-bg border border-cs-border text-cs-text rounded-lg px-3 py-2.5 text-sm"></textarea>
        <button type="submit" [disabled]="!rascunho.trim()" class="h-11 px-4 shrink-0 rounded-lg bg-sky-700 text-white text-sm font-semibold disabled:opacity-50">Enviar</button>
      </form>
    </div>
  `,
})
export class ConversaComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) sessao!: SessaoChatDetalhe;
  @Input() souDentista = false;
  @Output() sessaoMudou = new EventEmitter<SessaoChatStatus>();
  @ViewChild('lista') private lista?: ElementRef<HTMLElement>;

  mensagens: ChatMessageView[] = [];
  carregando = false;
  rascunho = '';
  aceitando = false;
  aceitandoConvite: string | null = null;
  readonly convitesAceitos = new Set<string>();

  convidando = false;
  carregandoSlots = false;
  horarioConvite = '';
  slots: ScheduleSlot[] = [];

  private chat = inject(ChatService);
  private directory = inject(DentistDirectoryService);
  private toast = inject(ToastService);
  private sub?: Subscription;

  get encerrada(): boolean {
    return this.sessao.status === SessaoChatStatus.CLOSED || this.sessao.status === SessaoChatStatus.REJECTED;
  }

  get podeEscrever(): boolean {
    return this.sessao.status === SessaoChatStatus.ACTIVE || (this.sessao.status === SessaoChatStatus.PENDING && !this.souDentista);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const anterior = changes['sessao']?.previousValue as SessaoChatDetalhe | undefined;
    if (!changes['sessao'] || anterior?.id === this.sessao.id) {
      return;
    }
    this.sub?.unsubscribe();
    this.mensagens = [];
    this.rascunho = '';
    this.convidando = false;
    this.carregando = true;
    this.sub = this.chat.mensagensDaSala(this.sessao.id).subscribe({
      next: (mensagens) => {
        this.mensagens = mensagens;
        this.carregando = false;
        setTimeout(() => this.lista?.nativeElement.scrollTo({ top: this.lista.nativeElement.scrollHeight }));
      },
      error: () => (this.carregando = false),
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  porId(_: number, msg: ChatMessageView): string {
    return msg.id;
  }

  expirado(msg: ChatMessageView): boolean {
    return !msg.inviteDataHora || new Date(msg.inviteDataHora).getTime() <= Date.now();
  }

  enviarComEnter(evento: Event): void {
    const tecla = evento as KeyboardEvent;
    if (!tecla.shiftKey && !tecla.isComposing) {
      tecla.preventDefault();
      this.enviar();
    }
  }

  enviar(): void {
    const texto = this.rascunho.trim();
    if (!texto || !this.podeEscrever) return;
    this.chat.send(this.sessao.id, texto);
    this.rascunho = '';
  }

  aceitarConversa(): void {
    this.aceitando = true;
    this.chat.aceitarChat(this.sessao.id).pipe(finalize(() => (this.aceitando = false))).subscribe({
      next: (s) => this.sessaoMudou.emit(s.status),
      error: () => undefined, // o interceptor já avisou
    });
  }

  aceitarConvite(msg: ChatMessageView): void {
    this.aceitandoConvite = msg.id;
    this.chat.aceitarConviteAgendamento(this.sessao.id, msg.inviteDataHora!).pipe(finalize(() => (this.aceitandoConvite = null))).subscribe({
      next: () => {
        this.convitesAceitos.add(msg.id);
        this.toast.show('Você pode ver os detalhes em Minhas Consultas.', 'Consulta agendada', 'success');
      },
      error: () => undefined,
    });
  }

  abrirConvite(): void {
    this.convidando = !this.convidando;
    if (!this.convidando) return;
    this.horarioConvite = '';
    this.carregandoSlots = true;
    this.directory.getSlots(this.sessao.dentistaId).pipe(finalize(() => (this.carregandoSlots = false))).subscribe((s) => (this.slots = s));
  }

  enviarConvite(): void {
    if (!this.horarioConvite) return;
    this.chat.enviarConvite(this.sessao.id, this.horarioConvite);
    this.convidando = false;
  }
}
