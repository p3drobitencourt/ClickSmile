import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';

/** Boas-vindas após criar a clínica: os dados dela já foram salvos no cadastro. */
@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './onboarding.component.html',
  styleUrl: './onboarding.component.scss'
})
export class OnboardingComponent {
  dentista = true;

  constructor() {
    inject(AuthService).getProfile()
      .then((perfil) => (this.dentista = perfil?.perfil === 'DENTISTA'))
      .catch(() => undefined);
  }
}
