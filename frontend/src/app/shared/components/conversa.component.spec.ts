import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, EMPTY, Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatMessageView, ChatService, SessaoChatDetalhe, SessaoChatStatus } from '../../services/chat.service';
import { DentistDirectoryService } from '../../services/dentist-directory.service';
import { ToastService } from '../toast.service';
import { ConversaComponent } from './conversa.component';

const msg = (id: string, message: string): ChatMessageView => ({
  id, message, roomId: 's', senderId: 'p', senderName: 'P', recipientId: 'd', sentAt: '2026-12-22T12:00:00Z', mine: true,
});

describe('ConversaComponent', () => {
  const sala = new BehaviorSubject<ChatMessageView[]>([]);
  let resposta: Subject<unknown>;
  let c: ConversaComponent;

  beforeEach(() => {
    sala.next([msg('antiga', 'ok')]);
    resposta = new Subject();
    TestBed.configureTestingModule({
      imports: [ConversaComponent],
      providers: [
        { provide: ChatService, useValue: { caiu$: of(false), mensagensDaSala: () => sala, enviar: vi.fn(() => resposta), marcarLida: () => EMPTY } },
        { provide: DentistDirectoryService, useValue: {} },
        { provide: ToastService, useValue: {} },
      ],
    });
    const f = TestBed.createComponent(ConversaComponent);
    f.componentRef.setInput('sessao', { id: 's', clienteId: 'p', dentistaId: 'd', clienteNome: 'P', dentistaNome: 'D', status: SessaoChatStatus.ACTIVE } as SessaoChatDetalhe);
    f.detectChanges();
    c = f.componentInstance;
  });

  const enviar = (texto: string) => { c.rascunho = texto; c.enviar(); };

  it('não mostra a mensagem duas vezes quando o tempo real chega antes da resposta', () => {
    enviar('ok');
    expect(c.pendentes).toHaveLength(1); // a mensagem antiga igual não conta como entrega
    sala.next([msg('antiga', 'ok'), msg('nova', 'ok')]);
    expect(c.pendentes).toHaveLength(0);
  });

  it('retira uma pendente por entrega quando os textos são iguais', () => {
    enviar('oi');
    enviar('oi');
    sala.next([msg('antiga', 'ok'), msg('n1', 'oi')]);
    expect(c.pendentes).toHaveLength(1);
  });

  it('mantém a mensagem que falhou para tentar de novo', () => {
    enviar('oi');
    resposta.error(new Error('sem rede'));
    expect(c.pendentes[0].falhou).toBe(true);
  });
});
