import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { RuntimeConfigService } from '../../services/runtime-config.service';

export interface AgendamentoDTO {
  id: string;
  inicioAt: string;
  status: string;
  pacienteId: string;
  pacienteNome: string;
}

export interface Paciente {
  id: string;
  nome: string;
  email?: string;
  telefone?: string;
  cpf?: string;
  temAcesso?: boolean;
}

export interface AgendaDiaDentista {
  dentistaId: string;
  dentistaNome: string;
  agendamentos: AgendamentoDTO[];
}

@Injectable({
  providedIn: 'root'
})
export class RecepcaoService {
  private http = inject(HttpClient);
  private runtime = inject(RuntimeConfigService);

  listarPacientes(): Observable<Paciente[]> {
    return this.http.get<Paciente[]>(this.runtime.api('/api/recepcao/pacientes'));
  }

  listarAgendasDoDia(data: string): Observable<AgendaDiaDentista[]> {
    return this.http.get<AgendaDiaDentista[]>(this.runtime.api(`/api/recepcao/agendas/dia?data=${data}`));
  }

  /** Mesma lista, liberada também para o dentista. */
  listarPacientesDoDentista(): Observable<Paciente[]> {
    return this.http.get<Paciente[]>(this.runtime.api('/api/dentista/pacientes'));
  }

  atualizarPaciente(id: string, paciente: Partial<Paciente>): Observable<Paciente> {
    return this.http.put<Paciente>(this.runtime.api(`/api/dentista/pacientes/${id}`), paciente);
  }

  criarPaciente(paciente: Partial<Paciente>): Observable<Paciente> {
    return this.http.post<Paciente>(this.runtime.api('/api/dentista/pacientes'), paciente);
  }
}

