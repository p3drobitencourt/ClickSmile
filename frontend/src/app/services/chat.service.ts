import { Injectable, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject, Subscription, merge } from 'rxjs';
import { filter, map, scan, startWith, switchMap } from 'rxjs/operators';
import { IMessage } from '@stomp/rx-stomp';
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

  private usuarioConectado: string | null = null;
  private subscriptions?: Subscription;

  constructor(
    private runtime: RuntimeConfigService,
    private http: HttpClient,
    private rxStomp: WebSocketService,
    private auth: AuthService
  ) {}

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
    this.rxStomp.initConnection(() => this.auth.getValidToken());
  }

  desconectar(): void {
    this.subscriptions?.unsubscribe();
    this.subscriptions = undefined;
    this.usuarioConectado = null;
    this.solicitacoes$.next([]);
    void this.rxStomp.deactivate();
  }

  /** Histórico da conversa seguido das mensagens novas, sem repetição. */
  mensagensDaSala(roomId: string): Observable<ChatMessageView[]> {
    this.conectar();
    const historico$ = this.conectado$.pipe(startWith(undefined), switchMap(() => this.getHistorico(roomId)));
    const novas$ = this.mensagem$.pipe(filter((m) => m.roomId === roomId), map((m) => [m]));
    return merge(novas$, historico$).pipe(
      scan((atuais, recebidas) => {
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

  /** A mensagem aparece na tela quando o servidor confirma, pela própria fila do remetente. */
  send(roomId: string, message: string): void {
    this.conectar();
    this.rxStomp.publish({ destination: '/app/chat.send', body: JSON.stringify({ roomId, message }) });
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
