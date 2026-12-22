package projetosSpringcom.example.ClickSmile.service;

import java.util.List;
import org.springframework.security.access.AccessDeniedException;
import projetosSpringcom.example.ClickSmile.domain.Perfil;
import projetosSpringcom.example.ClickSmile.dto.AgendaResponseDTO;
import projetosSpringcom.example.ClickSmile.security.Ator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import projetosSpringcom.example.ClickSmile.domain.Agendamento;
import projetosSpringcom.example.ClickSmile.domain.Dentista;
import projetosSpringcom.example.ClickSmile.domain.Paciente;
import projetosSpringcom.example.ClickSmile.domain.StatusAgendamento;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoRequestDTO;
import projetosSpringcom.example.ClickSmile.repository.AgendamentoRepository;
import projetosSpringcom.example.ClickSmile.repository.PacienteRepository;
import projetosSpringcom.example.ClickSmile.repository.UsuarioRepository;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoResponseDTO;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AgendamentoServiceTest {

    @Mock
    private AgendamentoRepository agendamentoRepository;

    @Mock
    private UsuarioRepository usuarioRepository;

    @Mock
    private PacienteRepository pacienteRepository;

    @Mock
    private AgendaService agendaService;


    private AgendamentoService service;

    @BeforeEach
    void setUp() {
        service = new AgendamentoService(agendamentoRepository, usuarioRepository, pacienteRepository, agendaService);
    }

    @Test
    void criarDeveSalvarAgendamentoConfirmadoQuandoSlotForValido() {
        UUID pacienteId = UUID.randomUUID();
        UUID dentistaId = UUID.randomUUID();
        OffsetDateTime inicio = OffsetDateTime.now(ZoneOffset.of("-03:00")).plusDays(2).withHour(10).withMinute(0).withSecond(0).withNano(0);

        AgendamentoRequestDTO dto = new AgendamentoRequestDTO(pacienteId, dentistaId, inicio);
        Paciente paciente = new Paciente();
        paciente.setId(pacienteId);
        Dentista dentista = new Dentista();
        dentista.setId(dentistaId);
        dentista.setNome("Dr. Teste");
        dentista.setCro("CRO-0001");
        dentista.setEspecialidade("Clínica Geral");

        when(agendaService.slotPermitido(eq(dentistaId), eq(inicio), eq(inicio.plusMinutes(30)))).thenReturn(true);
        when(agendaService.buscarPorDentista(dentistaId)).thenReturn(Optional.of(agenda(dentistaId)));
        when(agendamentoRepository.findIdsConflitantes(dentistaId, inicio, inicio.plusMinutes(30))).thenReturn(List.of());
        when(pacienteRepository.findById(pacienteId)).thenReturn(Optional.of(paciente));
        when(usuarioRepository.findById(dentistaId)).thenReturn(Optional.of(dentista));
        when(agendamentoRepository.saveAndFlush(any(Agendamento.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AgendamentoResponseDTO salvo = service.criar(dto);

        assertEquals(StatusAgendamento.CONFIRMADO, salvo.status());
        assertEquals(inicio.plusMinutes(30), salvo.fimAt());
        assertEquals(inicio, salvo.inicioAt());
        verify(agendamentoRepository).saveAndFlush(any(Agendamento.class));
    }

    @Test
    void criarDeveBloquearQuandoAgendaNaoPermite() {
        UUID pacienteId = UUID.randomUUID();
        UUID dentistaId = UUID.randomUUID();
        OffsetDateTime inicio = OffsetDateTime.now(ZoneOffset.of("-03:00")).plusDays(2).withHour(11).withMinute(0).withSecond(0).withNano(0);

        when(agendaService.buscarPorDentista(dentistaId)).thenReturn(Optional.of(agenda(dentistaId)));
        when(agendaService.slotPermitido(eq(dentistaId), eq(inicio), eq(inicio.plusMinutes(30)))).thenReturn(false);

        AgendamentoRequestDTO dto = new AgendamentoRequestDTO(pacienteId, dentistaId, inicio);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> service.criar(dto));
        assertTrue(ex.getMessage().contains("Horário indisponível"));
        verifyNoInteractions(agendamentoRepository, pacienteRepository, usuarioRepository);
    }

    @Test
    void criarDeveRecusarHorarioJaOcupado() {
        UUID dentistaId = UUID.randomUUID();
        OffsetDateTime inicio = OffsetDateTime.now(ZoneOffset.of("-03:00")).plusDays(2);
        when(agendaService.buscarPorDentista(dentistaId)).thenReturn(Optional.of(agenda(dentistaId)));
        when(agendaService.slotPermitido(any(), any(), any())).thenReturn(true);
        when(agendamentoRepository.findIdsConflitantes(any(), any(), any())).thenReturn(List.of(UUID.randomUUID()));

        assertThrows(AgendamentoConflictException.class,
            () -> service.criar(new AgendamentoRequestDTO(UUID.randomUUID(), dentistaId, inicio)));
    }

    @Test
    void cancelarDeveNegarPacienteQueNaoEDonoDaConsulta() {
        Dentista dentista = new Dentista();
        dentista.setId(UUID.randomUUID());
        Agendamento consulta = new Agendamento();
        consulta.setId(UUID.randomUUID());
        consulta.setDentista(dentista);
        consulta.setPaciente(new Paciente());
        when(agendamentoRepository.findById(consulta.getId())).thenReturn(Optional.of(consulta));

        assertThrows(AccessDeniedException.class,
            () -> service.cancelar(consulta.getId(), new Ator(UUID.randomUUID(), Perfil.PACIENTE)));
    }

    private static AgendaResponseDTO agenda(UUID dentistaId) {
        AgendaResponseDTO vazia = AgendaResponseDTO.empty(dentistaId);
        return new AgendaResponseDTO(UUID.randomUUID(), dentistaId, vazia.timezone(), 30, vazia.horaInicioPadrao(), vazia.horaFimPadrao(), vazia.regras(), true);
    }

    private Agendamento consulta(UUID dentistaId, OffsetDateTime inicio) {
        Dentista dentista = new Dentista();
        dentista.setId(dentistaId);
        Agendamento a = new Agendamento();
        a.setId(UUID.randomUUID());
        a.setDentista(dentista);
        a.setPaciente(new Paciente());
        a.setInicioAt(inicio);
        a.setFimAt(inicio.plusMinutes(30));
        a.setStatus(StatusAgendamento.CONFIRMADO);
        lenient().when(agendamentoRepository.findById(a.getId())).thenReturn(Optional.of(a));
        lenient().when(agendamentoRepository.save(any(Agendamento.class))).thenAnswer(i -> i.getArgument(0));
        return a;
    }

    @Test
    void presencaSoDepoisDoHorarioEPeloDentistaOuEquipe() {
        UUID dentistaId = UUID.randomUUID();
        Ator dentista = new Ator(dentistaId, Perfil.DENTISTA);
        Agendamento passada = consulta(dentistaId, OffsetDateTime.now().minusHours(1));
        Agendamento futura = consulta(dentistaId, OffsetDateTime.now().plusHours(1));

        assertEquals(StatusAgendamento.NAO_COMPARECEU, service.registrarPresenca(passada.getId(), false, dentista).status());
        assertEquals(StatusAgendamento.CONCLUIDO, service.registrarPresenca(passada.getId(), true, dentista).status());
        assertThrows(IllegalStateException.class, () -> service.registrarPresenca(futura.getId(), true, dentista));
        Ator outro = new Ator(UUID.randomUUID(), Perfil.DENTISTA);
        assertThrows(AccessDeniedException.class, () -> service.registrarPresenca(passada.getId(), true, outro));
    }

    @Test
    void naoRemarcaConsultaQueJaAconteceu() {
        UUID dentistaId = UUID.randomUUID();
        Agendamento passada = consulta(dentistaId, OffsetDateTime.now().minusHours(1));
        assertThrows(IllegalStateException.class,
            () -> service.reagendar(passada.getId(), OffsetDateTime.now().plusDays(1), new Ator(dentistaId, Perfil.DENTISTA)));
    }
}
