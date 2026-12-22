import { Component, OnInit, inject, DestroyRef, HostListener } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService, AdminMetrics, AdminUsuario, NovoMembro } from './admin.service';
import { AuthService } from '../auth/auth.service';
import { dataLocal, rotulo } from '../shared/data';
import { ToastService } from '../shared/toast.service';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-dashboard.component.html',
  styleUrl: './admin-dashboard.component.scss',
})
export class AdminDashboardComponent implements OnInit {
  metrics: AdminMetrics | null = null;
  usuarios: AdminUsuario[] = [];
  loading = true;
  loadingMetrics = false;

  startDate: string = '';
  endDate: string = '';

  novo: NovoMembro | null = null;
  criando = false;
  termo = '';
  filtroPerfil = '';
  senhaDe: AdminUsuario | null = null;
  novaSenha = '';
  readonly meuId = inject(AuthService).getSubject();
  readonly rotulo = rotulo;

  private service = inject(AdminService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const d = new Date();
    this.endDate = dataLocal(d);
    d.setDate(d.getDate() - 30);
    this.startDate = dataLocal(d);
    this.loadData();
  }

  loadData() {
    this.loading = true;
    this.loadMetrics();

    // Load users
    this.service.getUsuarios().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => { 
        this.usuarios = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  loadMetrics() {
    this.loadingMetrics = true;
    const startIso = this.startDate ? new Date(`${this.startDate}T00:00:00`).toISOString() : undefined;
    const endIso = this.endDate ? new Date(`${this.endDate}T23:59:59`).toISOString() : undefined;

    this.service.getMetricas(startIso, endIso).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => { 
        this.metrics = data; 
        this.loadingMetrics = false;
      },
      error: () => {
        this.loadingMetrics = false;
      }
    });
  }

  get filtrados(): AdminUsuario[] {
    const t = this.termo.trim().toLowerCase();
    return this.usuarios.filter((u) => (!this.filtroPerfil || u.perfil === this.filtroPerfil) && (!t || u.nome.toLowerCase().includes(t) || u.email.toLowerCase().includes(t)));
  }

  abrirSenha(u: AdminUsuario) {
    this.novaSenha = '';
    this.senhaDe = u;
  }

  salvarSenha() {
    const u = this.senhaDe;
    if (!u || this.criando) return;
    if (this.novaSenha.length < 6) {
      this.toast.show('A senha precisa ter pelo menos 6 caracteres.', 'Revise os dados', 'warning');
      return;
    }
    this.criando = true;
    this.service.redefinirSenha(u.id, this.novaSenha).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.criando = false;
        this.senhaDe = null;
        this.toast.show(`Passe a nova senha para ${u.nome}. A troca pode ser feita em Minha conta.`, 'Senha redefinida', 'success');
      },
      error: () => (this.criando = false),
    });
  }

  toggleBlock(u: AdminUsuario) {
    if (u.status === 'ACTIVE' && !confirm(`Bloquear o acesso de ${u.nome}?`)) return;
    const newStatus = u.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    this.service.toggleUserStatus(u.id, newStatus).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        u.status = newStatus;
        this.toast.show(newStatus === 'BLOCKED' ? `${u.nome} não consegue mais entrar.` : `${u.nome} pode entrar de novo.`, 'Acesso atualizado', 'success');
      },
      error: () => undefined, // o interceptor já avisou
    });
  }

  abrirNovoMembro() {
    this.novo = { nome: '', email: '', senha: '', perfil: 'RECEPCAO', cro: '', especialidade: '' };
  }

  @HostListener('document:keydown.escape')
  fecharNovoMembro() {
    if (!this.criando) {
      this.novo = null;
      this.senhaDe = null;
    }
  }

  criarMembro(valido: boolean | null) {
    if (!this.novo || this.criando) return;
    if (!valido) {
      this.toast.show('Preencha todos os campos corretamente.', 'Revise os dados', 'warning');
      return;
    }
    this.criando = true;
    this.service.criarMembro(this.novo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (u) => {
        this.criando = false;
        this.novo = null;
        this.usuarios = [...this.usuarios, u];
        this.loadMetrics();
        this.toast.show(`${u.nome} já pode entrar com o e-mail e a senha informados.`, 'Acesso criado', 'success');
      },
      error: () => (this.criando = false),
    });
  }
}
