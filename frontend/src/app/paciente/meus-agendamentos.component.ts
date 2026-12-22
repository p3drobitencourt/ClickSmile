import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { AgendamentoService } from '../services/agendamento';
import { AgendamentoResumo } from '../services/agendamento.models';
import { ChatService } from '../services/chat.service';
import { rotulo } from '../shared/data';
import { ToastService } from '../shared/toast.service';

@Component({
  selector: 'app-meus-agendamentos',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './meus-agendamentos.component.html',
})
export class MeusAgendamentosComponent implements OnInit {
  proximas: AgendamentoResumo[] = [];
  historico: AgendamentoResumo[] = [];
  loading = true;
  erro = false;
  abrindoChat = false;

  paraCancelar: AgendamentoResumo | null = null;
  cancelLoading = false;

  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private agendamentoService = inject(AgendamentoService);
  private chat = inject(ChatService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.carregar();
    this.chat.conectar();
    this.chat.agendaAlterada$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.carregar());
  }

  carregar(): void {
    const userId = this.auth.getSubject();
    if (!userId) return;
    this.erro = false;
    this.agendamentoService.listarPorPaciente(userId)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loading = false)))
      .subscribe({
        next: (data) => {
          const tempo = (a: AgendamentoResumo) => new Date(a.inicioAt).getTime();
          this.proximas = data.filter((a) => this.futura(a)).sort((a, b) => tempo(a) - tempo(b));
          this.historico = data.filter((a) => !this.futura(a)).sort((a, b) => tempo(b) - tempo(a));
        },
        error: () => (this.erro = true),
      });
  }

  futura(a: AgendamentoResumo): boolean {
    return a.status !== 'CANCELADO' && new Date(a.inicioAt).getTime() > Date.now();
  }

  situacao(a: AgendamentoResumo): string {
    return a.status !== 'CANCELADO' && !this.futura(a) ? 'Realizada' : rotulo(a.status);
  }

  iniciarChat(dentistaId?: string | number): void {
    const userId = this.auth.getSubject();
    if (!dentistaId || !userId || this.abrindoChat) return;
    this.abrindoChat = true;
    this.chat.solicitarChat(userId, String(dentistaId))
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.abrindoChat = false)))
      .subscribe({
        next: (sala) => void this.router.navigate(['/paciente/chat'], { queryParams: { sala: sala.id } }),
        error: () => undefined, // o interceptor já avisou
      });
  }

  @HostListener('document:keydown.escape')
  fecharModal(): void {
    if (!this.cancelLoading) {
      this.paraCancelar = null;
    }
  }

  cancelar(): void {
    if (!this.paraCancelar) return;
    this.cancelLoading = true;
    this.agendamentoService.cancelar(String(this.paraCancelar.id))
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.cancelLoading = false;
        this.paraCancelar = null;
      }))
      .subscribe({
        next: () => {
          this.toast.show('O horário foi liberado.', 'Consulta cancelada', 'success');
          this.carregar();
        },
        error: () => undefined,
      });
  }
}
