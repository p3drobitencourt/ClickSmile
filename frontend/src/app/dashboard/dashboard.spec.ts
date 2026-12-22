import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ChatService } from '../services/chat.service';

import { DashboardComponent } from './dashboard';
import { AgendamentoService } from '../services/agendamento';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        { provide: AuthService, useValue: { getSubject: () => 'dentista' } },
        { provide: ChatService, useValue: { escutarSolicitacoes: () => undefined, solicitacoes$: of([]) } },
        {
          provide: AgendamentoService,
          useValue: {
            listarPorDentista: () => of([]),
            criar: () => of({}),
          },
        },
      ],
    })
      // O FullCalendar mede o layout, o que o jsdom não faz.
      .overrideComponent(DashboardComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA], template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
