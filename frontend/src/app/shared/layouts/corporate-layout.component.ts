import { Component, HostListener, inject, OnInit } from '@angular/core';
import { RouterOutlet, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../auth/auth.service';
import { ChatService } from '../../services/chat.service';
import { ThemeService } from '../services/theme.service';

@Component({
  selector: 'app-corporate-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './corporate-layout.component.html',
  styleUrl: './corporate-layout.component.scss',
})
export class CorporateLayoutComponent implements OnInit {
  isDentista = false;
  isAdmin = false;
  isRecepcao = false;
  userEmail = '';
  menuAberto = false;

  private auth = inject(AuthService);
  private router = inject(Router);
  private chat = inject(ChatService);
  readonly naoLidas$ = this.chat.naoLidas$;
  public themeService = inject(ThemeService);

  ngOnInit() {
    this.userEmail = this.auth.getEmail() || 'Usuário';
    this.isDentista = this.auth.getRole() === 'DENTISTA';
    this.isAdmin = this.auth.getRole() === 'ADMIN' || this.auth.getRole() === 'TENANT_ADMIN';
    this.isRecepcao = this.auth.getRole() === 'RECEPCAO';
    if (this.isDentista || this.auth.getRole() === 'PACIENTE') {
      this.chat.atualizarSessoes();
    }
  }

  get perfilLabel(): string {
    if (this.isDentista) return 'Dentista';
    if (this.isRecepcao) return 'Recepção';
    return this.isAdmin ? 'Admin' : 'Paciente';
  }

  @HostListener('document:keydown.escape')
  fecharMenu() {
    this.menuAberto = false;
  }

  logout(event: Event) {
    event.preventDefault();
    this.chat.desconectar();
    void this.auth.logout();
    void this.router.navigate(['/login']);
  }

  toggleTheme(event: Event) {
    event.preventDefault();
    this.themeService.toggleTheme();
  }

}
