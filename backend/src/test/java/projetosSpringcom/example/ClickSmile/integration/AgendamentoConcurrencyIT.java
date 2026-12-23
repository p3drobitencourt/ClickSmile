package projetosSpringcom.example.ClickSmile.integration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import projetosSpringcom.example.ClickSmile.domain.Perfil;
import projetosSpringcom.example.ClickSmile.domain.Usuario;
import projetosSpringcom.example.ClickSmile.dto.AgendaRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoResponseDTO;
import projetosSpringcom.example.ClickSmile.dto.RegraHorarioDTO;
import projetosSpringcom.example.ClickSmile.repository.PacienteRepository;
import projetosSpringcom.example.ClickSmile.security.RegistrationService;
import projetosSpringcom.example.ClickSmile.security.TenantContext;
import projetosSpringcom.example.ClickSmile.security.dto.RegisterRequest;
import projetosSpringcom.example.ClickSmile.service.AgendaService;
import projetosSpringcom.example.ClickSmile.service.AgendamentoConflictException;
import projetosSpringcom.example.ClickSmile.service.AgendamentoService;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Cria os próprios dados e usa sempre a próxima segunda-feira, para não depender
 * de seed nem de uma data fixa no calendário.
 */
@SpringBootTest
@ActiveProfiles("prod")
public class AgendamentoConcurrencyIT extends BaseIntegrationTest {

    private static final ZoneId ZONA = ZoneId.of("America/Sao_Paulo");

    @Autowired
    private AgendamentoService agendamentoService;

    @Autowired
    private AgendaService agendaService;

    @Autowired
    private RegistrationService registrationService;

    @Autowired
    private PacienteRepository pacienteRepository;

    @Autowired
    private TransactionTemplate transacao;

    private UUID tenantId;
    private UUID dentistaId;
    private List<UUID> pacientes;
    private OffsetDateTime segundaAsDez;

    @BeforeEach
    void prepararClinica() {
        long sufixo = ThreadLocalRandom.current().nextLong(10_000_000L, 99_999_999L);
        Usuario dentista = registrationService.register(new RegisterRequest(
                Perfil.DENTISTA, "Dra. Concorrência", "dentista" + sufixo + "@teste.com", "senha-de-teste", "35999999999",
                "CRO-" + sufixo, "Ortodontia", "Clínica " + sufixo, "123456" + sufixo, null, null));
        tenantId = dentista.getTenantId();
        dentistaId = dentista.getId();

        for (int i = 1; i <= 2; i++) {
            registrationService.register(new RegisterRequest(
                    Perfil.PACIENTE, "Paciente " + i, "paciente" + i + "." + sufixo + "@teste.com", "senha-de-teste", "35988888888",
                    null, null, null, null, tenantId, null));
        }

        TenantContext.setTenantId(tenantId);
        // O tenant é definido com SET LOCAL, então a leitura precisa estar na mesma transação.
        pacientes = transacao.execute(status ->
                pacienteRepository.findAll().stream().map(p -> p.getId()).toList());
        assertEquals(2, pacientes.size(), "O tenant do teste deve enxergar só os próprios pacientes");

        agendaService.salvar(new AgendaRequestDTO(dentistaId, ZONA.getId(), 30, LocalTime.of(8, 0), LocalTime.of(18, 0),
                List.of(new RegraHorarioDTO("MONDAY", true, LocalTime.of(8, 0), null, null, LocalTime.of(18, 0)))));

        segundaAsDez = LocalDate.now(ZONA).with(TemporalAdjusters.next(DayOfWeek.MONDAY))
                .atTime(10, 0).atZone(ZONA).toOffsetDateTime();
    }

    @AfterEach
    void limparContexto() {
        TenantContext.clear();
    }

    @Test
    void devePersistirUmAgendamento() {
        AgendamentoResponseDTO criado = agendamentoService.criar(
                new AgendamentoRequestDTO(pacientes.get(0), dentistaId, segundaAsDez));

        assertNotNull(criado.id());
        assertEquals(1, agendamentoService.listarPorDentista(dentistaId).size());
    }

    @Test
    void deveRecusarHorarioJaOcupado() {
        agendamentoService.criar(new AgendamentoRequestDTO(pacientes.get(0), dentistaId, segundaAsDez));

        assertThrows(AgendamentoConflictException.class, () -> agendamentoService.criar(
                new AgendamentoRequestDTO(pacientes.get(1), dentistaId, segundaAsDez)));
    }

    /** 10:00 e 10:15 não são o mesmo início: só a restrição de exclusão do PostgreSQL percebe a sobreposição. */
    @Test
    void deveRecusarHorarioParcialmenteSobreposto() {
        agendamentoService.criar(new AgendamentoRequestDTO(pacientes.get(0), dentistaId, segundaAsDez));

        assertThrows(DataIntegrityViolationException.class, () -> agendamentoService.criar(
                new AgendamentoRequestDTO(pacientes.get(1), dentistaId, segundaAsDez.plusMinutes(15))));
    }

    @Test
    void apenasUmDosPedidosSimultaneosDeveSerAceito() throws Exception {
        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(pacientes.size());
        List<Future<Exception>> pedidos = new ArrayList<>();
        for (UUID paciente : pacientes) {
            pedidos.add(executor.submit(() -> {
                TenantContext.setTenantId(tenantId);
                try {
                    largada.await();
                    agendamentoService.criar(new AgendamentoRequestDTO(paciente, dentistaId, segundaAsDez));
                    return null;
                } catch (Exception e) {
                    return e;
                } finally {
                    TenantContext.clear();
                }
            }));
        }
        largada.countDown();

        List<Exception> recusas = new ArrayList<>();
        for (Future<Exception> pedido : pedidos) {
            Exception recusa = pedido.get();
            if (recusa != null) {
                recusas.add(recusa);
            }
        }
        executor.shutdown();

        assertEquals(1, recusas.size(), () -> "Exatamente um pedido deve ser recusado: " + recusas);
        // As duas exceções viram HTTP 409 no ApiProblemDetailsAdvice.
        if (!(recusas.get(0) instanceof AgendamentoConflictException)) {
            assertInstanceOf(DataIntegrityViolationException.class, recusas.get(0));
        }
        assertEquals(1, agendamentoService.listarPorDentista(dentistaId).size());
    }
}
