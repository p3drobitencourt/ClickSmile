import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ChatMessageView, ChatService, SessaoChatDetalhe, SessaoChatStatus } from '../../services/chat.service';
import { DentistDirectoryService, ScheduleSlot } from '../../services/dentist-directory.service';
import { diaRelativo } from '../data';
import { ToastService } from '../toast.service';
import { linkWhatsapp } from '../whatsapp';

interface Pendente { id: number; texto: string; falhou: boolean }

/** Mensagens de uma sala. É a mesma tela para paciente e dentista; só mudam as ações de cada um. */
@Component({
  selector: 'app-conversa',
  standalone: true,
  imports: [CommonModule, FormsModule],
  host: { class: 'flex flex-col flex-1 min-h-0' },
  template: `
    <div *ngIf="whatsapp || avisoTelefone" class="px-4 py-2 border-b border-cs-border bg-cs-surface text-sm flex items-center gap-3">
      <ng-container *ngIf="whatsapp; else semTelefone">
        <span class="flex-1 text-cs-muted">Prefere falar pelo WhatsApp?</span>
        <a [href]="whatsapp" target="_blank" rel="noopener noreferrer" class="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium no-underline"><i class="pi pi-whatsapp" aria-hidden="true"></i>Abrir WhatsApp</a>
      </ng-container>
      <ng-template #semTelefone><span class="text-cs-muted">{{ avisoTelefone }}</span></ng-template>
    </div>
    <p *ngIf="caiu$ | async" role="status" class="m-0 px-4 py-2 text-xs text-center bg-cs-warning/10 text-cs-text">Reconectando. Você ainda pode enviar mensagens.</p>
    <div #lista class="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3" role="log" aria-label="Mensagens da conversa">
      <p *ngIf="carregando" class="m-auto text-sm text-cs-muted">Carregando mensagens...</p>
      <p *ngIf="!carregando && mensagens.length === 0 && pendentes.length === 0" class="m-auto text-sm text-cs-muted text-center">Nenhuma mensagem ainda.</p>

      <ng-container *ngFor="let msg of mensagens; let i = index; trackBy: porId">
        <p *ngIf="mudouDia(i)" class="self-center m-0 mt-1 text-xs font-semibold text-cs-muted">{{ dia(msg.sentAt) }}</p>
        <p *ngIf="msg.isSystem" class="self-center m-0 text-center bg-cs-surface text-cs-muted text-xs py-1 px-3 rounded-full border border-cs-border">{{ msg.message }}</p>

        <div *ngIf="!msg.isSystem && !msg.isInvite" class="flex flex-col max-w-[85%]" [ngClass]="msg.mine ? 'self-end items-end' : 'self-start items-start'">
          <div class="px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"
               [ngClass]="msg.mine ? 'bg-sky-700 text-white rounded-br-sm' : 'bg-cs-surface border border-cs-border text-cs-text rounded-bl-sm'">{{ msg.message }}</div>
          <span class="text-xs text-cs-muted mt-1 px-1">{{ msg.sentAt | date:'HH:mm' }}<ng-container *ngIf="msg.id === ultimaLidaId"> · Lida</ng-container></span>
        </div>

        <div *ngIf="msg.isInvite" class="self-center w-full max-w-sm bg-cs-surface border border-cs-primary/40 rounded-xl p-4 text-center">
          <strong class="block text-sm text-cs-text mb-2">{{ souDentista ? 'Horário sugerido por você' : 'O dentista sugeriu um horário' }}</strong>
          <span class="block text-cs-primary font-bold first-letter:uppercase">{{ msg.inviteDataHora | date:"EEEE, dd/MM 'às' HH:mm" }}</span>
          <button *ngIf="!souDentista && !expirado(msg)" type="button" (click)="aceitarConvite(msg)" [disabled]="!!aceitandoConvite || aceito(msg)"
                  class="w-full mt-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 px-4 rounded-lg text-sm disabled:opacity-60">
            {{ aceito(msg) ? 'Consulta marcada' : aceitandoConvite === msg.id ? 'Marcando...' : 'Aceitar horário' }}
          </button>
          <span *ngIf="expirado(msg)" class="block mt-2 text-xs text-cs-muted">Este horário já passou.</span>
        </div>
      </ng-container>

      <div *ngFor="let p of pendentes" class="flex flex-col max-w-[85%] self-end items-end">
        <div class="px-4 py-2 rounded-2xl rounded-br-sm text-sm whitespace-pre-wrap [overflow-wrap:anywhere] bg-sky-700 text-white" [class.opacity-70]="!p.falhou">{{ p.texto }}</div>
        <span *ngIf="!p.falhou" class="text-xs text-cs-muted mt-1 px-1">Enviando...</span>
        <span *ngIf="p.falhou" role="alert" class="text-xs text-cs-text mt-1 px-1">Não enviada.
          <button type="button" (click)="tentarDeNovo(p)" class="underline font-semibold py-1">Tentar de novo</button> ·
          <button type="button" (click)="descartar(p)" class="underline py-1">Descartar</button>
        </span>
      </div>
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
        <textarea name="mensagem" rows="1" maxlength="1000" [(ngModel)]="rascunho" (keydown.enter)="enviarComEnter($event)" aria-label="Mensagem" placeholder="Mensagem..."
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
  pendentes: Pendente[] = [];
  ultimaLidaId = '';
  readonly dia = diaRelativo;

  convidando = false;
  carregandoSlots = false;
  horarioConvite = '';
  slots: ScheduleSlot[] = [];

  private chat = inject(ChatService);
  private directory = inject(DentistDirectoryService);
  private toast = inject(ToastService);
  readonly caiu$ = this.chat.caiu$;
  private sub?: Subscription;
  private proximoId = 0;

  get encerrada(): boolean {
    return this.sessao.status === SessaoChatStatus.CLOSED || this.sessao.status === SessaoChatStatus.REJECTED;
  }

  get podeEscrever(): boolean {
    return this.sessao.status === SessaoChatStatus.ACTIVE || (this.sessao.status === SessaoChatStatus.PENDING && !this.souDentista);
  }

  get whatsapp(): string {
    const texto = this.souDentista
      ? `Olá, ${this.sessao.clienteNome}! Aqui é Dr(a). ${this.sessao.dentistaNome}, do ClickSmile.`
      : `Olá, Dr(a). ${this.sessao.dentistaNome}! Aqui é ${this.sessao.clienteNome}, paciente do ClickSmile.`;
    return this.encerrada ? '' : linkWhatsapp(this.sessao.telefoneContato, texto);
  }

  get avisoTelefone(): string {
    return this.souDentista && !this.encerrada ? 'O telefone deste paciente não permite abrir o WhatsApp.' : '';
  }

  ngOnChanges(changes: SimpleChanges): void {
    const anterior = changes['sessao']?.previousValue as SessaoChatDetalhe | undefined;
    if (!changes['sessao'] || anterior?.id === this.sessao.id) {
      return;
    }
    this.sub?.unsubscribe();
    this.mensagens = [];
    this.pendentes = [];
    this.ultimaLidaId = '';
    this.rascunho = '';
    this.convidando = false;
    this.carregando = true;
    this.sub = this.chat.mensagensDaSala(this.sessao.id).subscribe({
      next: (mensagens) => {
        const chegouNova = mensagens.length !== this.mensagens.length;
        if (!this.carregando) this.retirarEntregues(mensagens);
        this.mensagens = mensagens;
        this.ultimaLidaId = mensagens.filter((m) => m.mine && !m.isSystem && !m.isInvite && m.lidaEm).at(-1)?.id ?? '';
        this.carregando = false;
        if (chegouNova) this.rolarParaOFim();
        this.marcarLida();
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
    this.rascunho = '';
    const pendente: Pendente = { id: ++this.proximoId, texto, falhou: false };
    this.pendentes = [...this.pendentes, pendente];
    this.rolarParaOFim();
    this.despachar(pendente);
  }

  tentarDeNovo(p: Pendente): void {
    p.falhou = false;
    this.despachar(p);
  }

  descartar(p: Pendente): void {
    this.pendentes = this.pendentes.filter((x) => x.id !== p.id);
  }

  mudouDia(i: number): boolean {
    return i === 0 || diaRelativo(this.mensagens[i].sentAt) !== diaRelativo(this.mensagens[i - 1].sentAt);
  }

  /** O aceite fica registrado como aviso do sistema, então continua valendo depois de recarregar a página. */
  aceito(msg: ChatMessageView): boolean {
    if (this.convitesAceitos.has(msg.id)) return true;
    const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(msg.inviteDataHora!)).reduce((o, x) => ({ ...o, [x.type]: x.value }), {} as Record<string, string>);
    const texto = `Agendamento confirmado para ${p['day']}/${p['month']}/${p['year']} às ${p['hour']}:${p['minute']}.`;
    return this.mensagens.some((m) => m.isSystem && m.message === texto && m.sentAt > msg.sentAt);
  }

  @HostListener('document:visibilitychange')
  marcarLida(): void {
    if (document.hidden || !this.mensagens.some((m) => !m.mine && !m.lidaEm)) return;
    const agora = new Date().toISOString();
    this.mensagens = this.mensagens.map((m) => (m.mine || m.lidaEm ? m : { ...m, lidaEm: agora }));
    this.chat.marcarLida(this.sessao.id).subscribe({ error: () => undefined });
  }

  /** O tempo real pode chegar antes da resposta do envio: sem isto, a mensagem aparece duas vezes nesse intervalo. */
  private retirarEntregues(recebidas: ChatMessageView[]): void {
    const conhecidas = new Set(this.mensagens.map((m) => m.id));
    for (const m of recebidas.filter((x) => x.mine && !conhecidas.has(x.id))) {
      const p = this.pendentes.find((x) => x.texto === m.message);
      if (p) this.descartar(p);
    }
  }

  private despachar(p: Pendente): void {
    this.chat.enviar(this.sessao.id, p.texto).subscribe({
      next: () => this.descartar(p),
      error: () => (p.falhou = true),
    });
  }

  private rolarParaOFim(): void {
    setTimeout(() => this.lista?.nativeElement.scrollTo({ top: this.lista.nativeElement.scrollHeight }));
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
