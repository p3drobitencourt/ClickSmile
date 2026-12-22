import { Injectable } from '@angular/core';
import { RxStomp } from '@stomp/rx-stomp';
import { RuntimeConfigService } from './runtime-config.service';
import SockJS from 'sockjs-client';

@Injectable({
  providedIn: 'root'
})
export class WebSocketService extends RxStomp {
  constructor(private runtime: RuntimeConfigService) {
    super();
  }

  /** O token é pedido a cada (re)conexão, pois o de 15 minutos atrás já não vale. */
  public initConnection(getToken: () => Promise<string | null>) {
    this.configure({
      webSocketFactory: () => new SockJS(this.runtime.ws('/ws-clicksmile')),
      beforeConnect: async (client) => {
        const token = await getToken();
        client.stompClient.connectHeaders = token ? { Authorization: `Bearer ${token}` } : {};
      },
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      reconnectDelay: 5000,
    });
    this.activate();
  }
}
