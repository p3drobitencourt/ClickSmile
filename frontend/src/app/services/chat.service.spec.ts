import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NEVER, Subject } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { ChatMessageView, ChatService } from './chat.service';
import { WebSocketService } from './web-socket.service';

describe('ChatService', () => {
  let service: ChatService;
  let http: HttpTestingController;
  let mensagens: Subject<{ body: string }>;
  let usuario: string;
  const socket = { watch: vi.fn(), initConnection: vi.fn(), deactivate: vi.fn(), publish: vi.fn(), connected$: NEVER, connectionState$: NEVER };

  const msg = (id: string, sentAt: string, message = 'oi') =>
    ({ id, roomId: 'sala', senderId: 'eu', message, sentAt }) as ChatMessageView;

  beforeEach(() => {
    vi.clearAllMocks();
    usuario = 'eu';
    mensagens = new Subject();
    socket.watch.mockImplementation((fila: string) => (fila.endsWith('/mensagens') ? mensagens : NEVER));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WebSocketService, useValue: socket },
        { provide: AuthService, useValue: { getSubject: () => usuario, getValidToken: async () => 't' } },
      ],
    });
    service = TestBed.inject(ChatService);
    http = TestBed.inject(HttpTestingController);
  });

  it('junta histórico e mensagens novas em ordem e sem repetir', () => {
    let lista: ChatMessageView[] = [];
    service.mensagensDaSala('sala').subscribe((m) => (lista = m));
    mensagens.next({ body: JSON.stringify(msg('2', '2026-01-01T10:01:00Z')) });
    http.expectOne((r) => r.url.endsWith('/api/mensagens/historico/sala'))
      .flush([msg('1', '2026-01-01T10:00:00Z'), msg('2', '2026-01-01T10:01:00Z')]);
    expect(lista.map((m) => m.id)).toEqual(['1', '2']);
    expect(lista[0].mine).toBe(true);
  });

  it('marca as minhas mensagens como lidas quando o outro lê', () => {
    const leituras = new Subject<{ body: string }>();
    socket.watch.mockImplementation((fila: string) => (fila.endsWith('/mensagens') ? mensagens : fila.endsWith('/leituras') ? leituras : NEVER));
    let lista: ChatMessageView[] = [];
    service.mensagensDaSala('sala').subscribe((m) => (lista = m));
    mensagens.next({ body: JSON.stringify(msg('1', '2026-01-01T10:00:00Z')) });
    leituras.next({ body: JSON.stringify({ roomId: 'outra', lidaEm: '2026-01-01T10:05:00Z' }) });
    expect(lista[0].lidaEm).toBeFalsy();
    leituras.next({ body: JSON.stringify({ roomId: 'sala', lidaEm: '2026-01-01T10:05:00Z' }) });
    expect(lista[0].lidaEm).toBe('2026-01-01T10:05:00Z');
  });

  it('lê o horário de um convite', () => {
    let lista: ChatMessageView[] = [];
    service.mensagensDaSala('sala').subscribe((m) => (lista = m));
    mensagens.next({ body: JSON.stringify(msg('1', '2026-01-01T10:00:00Z', '[INVITE]{"dataHora":"2026-02-01T12:00:00Z"}')) });
    expect(lista[0].isInvite).toBe(true);
    expect(lista[0].inviteDataHora).toBe('2026-02-01T12:00:00Z');
  });

  it('usa uma conexão por usuário e reconecta quando o usuário muda', () => {
    service.conectar();
    service.conectar();
    expect(socket.initConnection).toHaveBeenCalledTimes(1);
    usuario = 'outro';
    service.conectar();
    expect(socket.initConnection).toHaveBeenCalledTimes(2);
  });

  it('desconecta ao ser destruído', () => {
    service.ngOnDestroy();
    expect(socket.deactivate).toHaveBeenCalled();
  });
});
