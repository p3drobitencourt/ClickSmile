import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AgendamentoRequest, AgendamentoResumo } from './agendamento.models';
import { RuntimeConfigService } from './runtime-config.service';

@Injectable({ providedIn: 'root' })
export class AgendamentoService {
  private apiUrl: string;

  constructor(private http: HttpClient, private runtime: RuntimeConfigService) {
    this.apiUrl = this.runtime.api('/api/agendamentos');
  }

  listarPorDentista(dentistaId: string): Observable<AgendamentoResumo[]> {
    return this.http.get<AgendamentoResumo[]>(`${this.apiUrl}/dentista/${dentistaId}`);
  }

  listarPorPaciente(pacienteId: string): Observable<AgendamentoResumo[]> {
    return this.http.get<AgendamentoResumo[]>(`${this.apiUrl}/paciente/${pacienteId}`);
  }

  criar(agendamento: AgendamentoRequest): Observable<AgendamentoResumo> {
    return this.http.post<AgendamentoResumo>(this.apiUrl, agendamento);
  }

  cancelar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  reagendar(id: string, novoInicioAt: string): Observable<AgendamentoResumo> {
    return this.http.put<AgendamentoResumo>(`${this.apiUrl}/${id}`, { novoInicioAt });
  }

  registrarPresenca(id: string, compareceu: boolean): Observable<AgendamentoResumo> {
    return this.http.patch<AgendamentoResumo>(`${this.apiUrl}/${id}/presenca`, { compareceu });
  }

  reagendarPatch(id: string, novoInicioAt: string): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${id}/reagendar`, { novoInicioAt });
  }
}