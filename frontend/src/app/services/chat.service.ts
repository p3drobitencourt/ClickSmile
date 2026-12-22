import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, EMPTY, Observable, Subject, Subscription, merge } from 'rxjs';
import { catchError, debounceTime, filter, map, scan, startWith, switchMap, tap } from 'rxjs/operators';
import { IMessage, RxStompState } from '@stomp/rx-stomp';
import { RuntimeConfigService } from './runtime-config.service';
import { WebSocketService } from './web-socket.service';
import { AuthService } from '../auth/auth.service';

export interface ChatMessageView {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  message: string;
  sentAt: string;
  lidaEm?: string | null;
  mine: boolean;
  isInvite?: boolean;
  isSystem?: boolean;
  inviteDataHora?: string;
}

export enum SessaoChatStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  REJECTED = 'REJECTED',
  CLOSED = 'CLOSED'
}

export interface SessaoChatResponseDTO {
  id: string;
  clienteId: string;
  dentistaId: string;
  status: SessaoChatStatus;
}

export interface SessaoChatDetalhe extends SessaoChatResponseDTO {
  clienteNome: string;
  dentistaNome: string;
  telefoneContato?: string | null;
  ultimaMensagem?: string | null;
  ultimaMensagemEm?: string | null;
  naoLidas?: number;
}

export interface Leitura {
  roomId: string;
  lidaEm: string;
}

/** Uma linha sobre a última mensagem, para a lista de conversas. */
export function resumoDaMensagem(texto?: string | null): string {
  if (!texto) return '';
  if (texto.startsWith('[INVITE]')) return 'Sugestão de horário';
  return texto.replace(/^\[SYSTEM\]\s*/, '');
}

/** Uma única conexão por usuário, compartilhada pelas telas de chat e de agenda. */
@Injectable({ providedIn: 'root' })
export class ChatService implements OnDestroy {
  readonly solicitacoes$ = new BehaviorSubject<SessaoChatResponseDTO[]>([]);
  readonly status$ = new Subject<SessaoChatResponseDTO>();
  /** Alguém marcou, remarcou ou cancelou uma consulta deste usuário. */
  readonly agendaAlterada$ = new Subject<void>();
  readonly mensagem$ = new Subject<ChatMessageView>();
  /** Conexão aberta, na entrada ou após uma queda: o que chegou antes dela precisa ser buscado de novo. */
  readonly conectado$ = new Subject<void>();

  /** O outro participante leu a conversa. */
  readonly leitura$ = new Subject<Leitura>();
  /** Conversas do usuário, atualizadas a cada novidade. É a única fonte das listas e do contador do menu. */
  readonly sessoes$ = new BehaviorSubject<SessaoChatDetalhe[] | null>(null);
  readonly naoLidas$ = this.sessoes$.pipe(map((s) => (s ?? []).reduce((n, x) => n + (x.naoLidas ?? 0), 0)));
  /** Verdadeiro enquanto a conexão que já esteve aberta não volta. */
  readonly caiu$: Observable<boolean>;

  private readonly atualizar$ = new Subject<void>();
  private usuarioConectado: string | null = null;
  private subscriptions?: Subscription;

  constructor(
    private runtime: RuntimeConfigService,
    private http: HttpClient,
    private rxStomp: WebSocketService,
    private auth: AuthService
  ) {
    this.caiu$ = this.rxStomp.connectionState$.pipe(
      scan((a, estado) => ({ abriu: a.abriu || estado === RxStompState.OPEN, aberto: estado === RxStompState.OPEN }), { abriu: false, aberto: false }),
      map((a) => a.abriu && !a.aberto),
    );
  }

  conectar(): void {
    const usuario = this.auth.getSubject();
    if (!usuario || usuario === this.usuarioConectado) {
      return;
    }
    this.desconectar();
    this.usuarioConectado = usuario;

    this.subscriptions = new Subscription();
    this.subscriptions.add(this.fila<ChatMessageView>('mensagens').subscribe((m) => this.mensagem$.next(this.parseMessage(m))));
    this.subscriptions.add(this.fila<SessaoChatResponseDTO>('status').subscribe((s) => this.status$.next(s)));
    this.subscriptions.add(this.fila<SessaoChatResponseDTO>('solicitacoes').subscribe((s) =>
      this.solicitacoes$.next([...this.solicitacoes$.value.filter((x) => x.id !== s.id), s])));
    this.subscriptions.add(this.fila<unknown>('agendamentos').subscribe(() => this.agendaAlterada$.next()));
    this.subscriptions.add(this.rxStomp.connected$.subscribe(() => {
      this.conectado$.next();
      this.agendaAlterada$.next();
    }));
    this.subscriptions.add(this.fila<Leitura>('leituras').subscribe((l) => this.leitura$.next(l)));
    this.subscriptions.add(merge(this.atualizar$, this.mensagem$, this.status$, this.solicitacoes$, this.conectado$).pipe(
      debounceTime(200),
      switchMap(() => this.getSessoesAtivas().pipe(catchError(() => EMPTY))),
    ).subscribe((s) => this.sessoes$.next(s)));
    this.rxStomp.initConnection(() => this.auth.getValidToken());
  }

  desconectar(): void {
    this.subscriptions?.unsubscribe();
    this.subscriptions = undefined;
    this.usuarioConectado = null;
    this.solicitacoes$.next([]);
    this.sessoes$.next(null);
    void this.rxStomp.deactivate();
  }

  /** Histórico da conversa seguido das mensagens novas, sem repetição. */
  mensagensDaSala(roomId: string): Observable<ChatMessageView[]> {
    this.conectar();
    const historico$ = this.conectado$.pipe(startWith(undefined), switchMap(() => this.getHistorico(roomId)));
    const novas$ = this.mensagem$.pipe(filter((m) => m.roomId === roomId), map((m) => [m]));
    const leituras$ = this.leitura$.pipe(filter((l) => l.roomId === roomId));
    return merge(novas$, historico$, leituras$).pipe(
      scan((atuais, recebidas) => {
        if (!Array.isArray(recebidas)) {
          return atuais.map((m) => (m.mine && !m.lidaEm ? { ...m, lidaEm: recebidas.lidaEm } : m));
        }
        const porId = new Map([...atuais, ...recebidas].map((m) => [m.id, m]));
        return [...porId.values()].sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());
      }, [] as ChatMessageView[])
    );
  }

  getHistorico(roomId: string): Observable<ChatMessageView[]> {
    return this.http.get<ChatMessageView[]>(this.runtime.api(`/api/mensagens/historico/${roomId}`))
      .pipe(map((lista) => lista.map((m) => this.parseMessage(m))));
  }

  getSessoesAtivas(): Observable<SessaoChatDetalhe[]> {
    return this.http.get<SessaoChatDetalhe[]>(this.runtime.api('/api/chat/sessoes'));
  }

  solicitarChat(clienteId: string, dentistaId: string): Observable<SessaoChatResponseDTO> {
    return this.http.post<SessaoChatResponseDTO>(this.runtime.api('/api/chat/iniciar'), { clienteId, dentistaId });
  }

  aceitarChat(roomId: string): Observable<SessaoChatResponseDTO> {
    return this.http.post<SessaoChatResponseDTO>(this.runtime.api(`/api/chat/sessao/${roomId}/aceitar`), {});
  }

  aceitarConviteAgendamento(roomId: string, dataHora: string): Observable<void> {
    return this.http.post<void>(this.runtime.api(`/api/chat/sessao/${roomId}/agendar`), { dataHora });
  }

  /** Vai por HTTP para a tela saber se a mensagem foi gravada, mesmo com o tempo real fora do ar. */
  enviar(roomId: string, message: string): Observable<ChatMessageView> {
    return this.http.post<ChatMessageView>(this.runtime.api(`/api/chat/sessao/${roomId}/mensagens`), { message })
      .pipe(map((m) => this.parseMessage(m)), tap((m) => this.mensagem$.next(m)));
  }

  marcarLida(roomId: string): Observable<void> {
    return this.http.post<void>(this.runtime.api(`/api/chat/sessao/${roomId}/lida`), {}).pipe(tap(() => this.atualizarSessoes()));
  }

  atualizarSessoes(): void {
    this.conectar();
    this.atualizar$.next();
  }

  enviarConvite(roomId: string, dataHora: string): void {
    this.conectar();
    this.rxStomp.publish({ destination: '/app/chat.invite', body: JSON.stringify({ roomId, dataHora }) });
  }

  escutarSolicitacoes(_dentistaId?: string): void {
    this.conectar();
  }

  private fila<T>(nome: string): Observable<T> {
    return this.rxStomp.watch(`/user/queue/${nome}`).pipe(map((m: IMessage) => JSON.parse(m.body) as T));
  }

  private parseMessage(msg: ChatMessageView): ChatMessageView {
    const parsed: ChatMessageView = { ...msg, mine: msg.senderId === this.auth.getSubject(), isInvite: false, isSystem: false };
    if (msg.message.startsWith('[INVITE]')) {
      parsed.isInvite = true;
      try {
        parsed.inviteDataHora = JSON.parse(msg.message.slice('[INVITE]'.length)).dataHora;
      } catch {
        parsed.isInvite = false;
      }
    } else if (msg.message.startsWith('[SYSTEM]')) {
      parsed.isSystem = true;
      parsed.message = msg.message.slice('[SYSTEM]'.length).trim();
    }
    return parsed;
  }

  ngOnDestroy(): void {
    this.desconectar();
  }
}
