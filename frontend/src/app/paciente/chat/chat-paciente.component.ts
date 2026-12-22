import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { ChatService, SessaoChatDetalhe } from '../../services/chat.service';
import { ConversaComponent } from '../../shared/components/conversa.component';
import { rotulo } from '../../shared/data';

@Component({
  selector: 'app-chat-paciente',
  standalone: true,
  imports: [CommonModule, RouterLink, ConversaComponent],
  template: `
    <div class="h-[calc(100dvh-var(--cs-topbar))] flex bg-cs-bg">
      <section class="w-full md:w-80 shrink-0 border-r border-cs-border flex-col bg-cs-surface" [ngClass]="selecionada ? 'hidden md:flex' : 'flex'" aria-label="Conversas">
        <h1 class="text-lg font-bold text-cs-text m-0 p-4 border-b border-cs-border">Mensagens</h1>
        <div class="flex-1 overflow-y-auto p-2">
          <p *ngIf="carregando" class="p-4 text-sm text-cs-muted">Carregando conversas...</p>
          <button *ngFor="let s of sessoes" type="button" (click)="selecionada = s"
                  [ngClass]="selecionada?.id === s.id ? 'border-cs-primary bg-cs-primary/10' : 'border-transparent hover:bg-cs-bg'"
                  class="w-full text-left p-3 mb-2 rounded-lg border transition-colors flex items-center gap-3">
            <span class="w-10 h-10 shrink-0 rounded-full bg-sky-700 text-white flex items-center justify-center font-bold">{{ (s.dentistaNome || 'D').charAt(0) }}</span>
            <span class="min-w-0">
              <span class="block text-sm font-semibold text-cs-text truncate">Dr(a). {{ s.dentistaNome }}</span>
              <span class="block text-xs text-cs-muted">{{ status(s) }}</span>
            </span>
          </button>
          <div *ngIf="!carregando && sessoes.length === 0" class="p-6 text-center">
            <p class="text-sm text-cs-muted">Você ainda não conversou com nenhum dentista.</p>
            <a routerLink="/paciente/buscar" class="inline-block mt-2 px-4 py-2 rounded-lg bg-sky-700 text-white text-sm font-medium no-underline">Buscar dentistas</a>
          </div>
        </div>
      </section>

      <section *ngIf="selecionada as s; else vazio" class="flex-1 min-w-0 flex flex-col">
        <header class="p-4 border-b border-cs-border bg-cs-surface flex items-center gap-3">
          <button type="button" (click)="selecionada = null" aria-label="Voltar para as conversas" class="md:hidden w-10 h-10 text-cs-text"><i class="pi pi-arrow-left"></i></button>
          <div class="min-w-0">
            <h2 class="text-lg font-bold text-cs-text m-0 truncate">Dr(a). {{ s.dentistaNome }}</h2>
            <span class="text-xs text-cs-muted">{{ status(s) }}</span>
          </div>
        </header>
        <app-conversa [sessao]="s"></app-conversa>
      </section>
      <ng-template #vazio>
        <div class="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center text-cs-muted">
          <i class="pi pi-comments text-4xl mb-4"></i>
          <p class="m-0">Selecione uma conversa ao lado.</p>
        </div>
      </ng-template>
    </div>
  `,
})
export class ChatPacienteComponent implements OnInit {
  sessoes: SessaoChatDetalhe[] = [];
  selecionada: SessaoChatDetalhe | null = null;
  carregando = true;

  private chat = inject(ChatService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.chat.conectar();
    this.chat.status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((mudou) => {
      this.sessoes = this.sessoes.map((s) => (s.id === mudou.id ? { ...s, status: mudou.status } : s));
      this.selecionada = this.sessoes.find((s) => s.id === this.selecionada?.id) ?? null;
      if (!this.sessoes.some((s) => s.id === mudou.id)) {
        this.carregar();
      }
    });
    this.chat.conectado$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.carregar(this.selecionada?.id));
    this.carregar(this.route.snapshot.queryParamMap.get('sala'));
  }

  status(s: SessaoChatDetalhe): string {
    return s.status === 'ACTIVE' ? 'Conversa ativa' : rotulo(s.status);
  }

  private carregar(sala?: string | null): void {
    this.chat.getSessoesAtivas().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.carregando = false))).subscribe({
      next: (sessoes) => {
        this.sessoes = sessoes;
        const id = sala ?? this.selecionada?.id;
        this.selecionada = sessoes.find((s) => s.id === id) ?? null;
      },
      error: () => undefined,
    });
  }
}
