package projetosSpringcom.example.ClickSmile.service;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import projetosSpringcom.example.ClickSmile.security.Ator;
import java.time.Duration;
import java.util.Optional;
import org.springframework.transaction.annotation.Transactional;
import projetosSpringcom.example.ClickSmile.service.AgendaService;
import projetosSpringcom.example.ClickSmile.domain.Agendamento;
import projetosSpringcom.example.ClickSmile.domain.Dentista;
import projetosSpringcom.example.ClickSmile.domain.Paciente;
import projetosSpringcom.example.ClickSmile.domain.StatusAgendamento;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoResponseDTO;
import java.util.UUID;
import projetosSpringcom.example.ClickSmile.repository.AgendamentoRepository;
import projetosSpringcom.example.ClickSmile.repository.PacienteRepository;
import projetosSpringcom.example.ClickSmile.repository.UsuarioRepository;
import projetosSpringcom.example.ClickSmile.dto.AgendaResponseDTO;
import projetosSpringcom.example.ClickSmile.dto.RegraHorarioDTO;
import projetosSpringcom.example.ClickSmile.dto.SlotResponseDTO;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

@Service
public class AgendamentoService {

    private static final String HORARIO_OCUPADO = "Este horário acabou de ser reservado. Escolha outro.";

    private final AgendamentoRepository agendamentoRepository;
    private final UsuarioRepository usuarioRepository;
    private final PacienteRepository pacienteRepository;
    private final AgendaService agendaService;

    public AgendamentoService(AgendamentoRepository agendamentoRepository, UsuarioRepository usuarioRepository, PacienteRepository pacienteRepository, AgendaService agendaService) {
        this.agendamentoRepository = agendamentoRepository;
        this.usuarioRepository = usuarioRepository;
        this.pacienteRepository = pacienteRepository;
        this.agendaService = agendaService;
    }

    @Transactional
    public AgendamentoResponseDTO criar(AgendamentoRequestDTO dto) {
        AgendaResponseDTO agenda = agendaDoDentista(dto.dentistaId());
        OffsetDateTime inicio = dto.dataHora();
        OffsetDateTime fim = inicio.plusMinutes(agenda.slotDurationMin());
        validarHorario(dto.dentistaId(), inicio, fim, null);

        // A tela do paciente envia o id do usuário; a equipe envia o id do cadastro de paciente.
        Paciente paciente = pacienteRepository.findById(dto.clienteId())
            .or(() -> pacienteRepository.findByUsuarioId(dto.clienteId()))
            .orElseThrow(() -> new IllegalArgumentException("Paciente não encontrado."));
        Dentista dentista = usuarioRepository.findById(dto.dentistaId())
            .filter(Dentista.class::isInstance)
            .map(Dentista.class::cast)
            .orElseThrow(() -> new IllegalArgumentException("Dentista não encontrado."));

        Agendamento agendamento = new Agendamento();
        agendamento.setAgendaId(agenda.id());
        agendamento.setPaciente(paciente);
        agendamento.setDentista(dentista);
        agendamento.setInicioAt(inicio);
        agendamento.setFimAt(fim);
        agendamento.setStatus(StatusAgendamento.CONFIRMADO);

        return toDto(salvar(agendamento));
    }

    /**
     * Ao aceitar a primeira conversa, reserva a avaliação inicial no próximo horário livre (a partir de
     * amanhã, até 14 dias). Não reserva nada se o paciente já tem consulta futura ou se não há horário.
     */
    @Transactional
    public Optional<AgendamentoResponseDTO> agendarAvaliacaoInicial(UUID pacienteUsuarioId, UUID dentistaId) {
        if (agendamentoRepository.countFuturasDoPaciente(pacienteUsuarioId, dentistaId, OffsetDateTime.now()) > 0) {
            return Optional.empty();
        }
        LocalDate amanha = LocalDate.now(ZoneId.of("America/Sao_Paulo")).plusDays(1);
        return buscarSlotsLivres(dentistaId, amanha, amanha.plusDays(13)).stream()
            .findFirst()
            .map(slot -> criar(new AgendamentoRequestDTO(pacienteUsuarioId, dentistaId, slot.start())));
    }

    @Transactional
    public AgendamentoResponseDTO cancelar(UUID id, Ator ator) {
        Agendamento agendamento = buscarAutorizado(id, ator);
        if (agendamento.getStatus() == StatusAgendamento.CANCELADO) {
            return toDto(agendamento);
        }
        if (agendamento.getInicioAt().isBefore(OffsetDateTime.now())) {
            throw new IllegalStateException("Não é possível cancelar uma consulta que já aconteceu.");
        }
        agendamento.setStatus(StatusAgendamento.CANCELADO);
        return toDto(agendamentoRepository.save(agendamento));
    }

    @Transactional
    public AgendamentoResponseDTO reagendar(UUID id, OffsetDateTime novoInicio, Ator ator) {
        Agendamento agendamento = buscarAutorizado(id, ator);

        if (agendamento.getStatus() == StatusAgendamento.CANCELADO) {
            throw new IllegalStateException("Não é possível reagendar um agendamento cancelado.");
        }
        if (!agendamento.getInicioAt().isAfter(OffsetDateTime.now())) {
            throw new IllegalStateException("Esta consulta já aconteceu. Marque uma nova.");
        }

        UUID dentistaId = agendamento.getDentista().getId();
        OffsetDateTime fim = novoInicio.plus(Duration.between(agendamento.getInicioAt(), agendamento.getFimAt()));
        validarHorario(dentistaId, novoInicio, fim, id);

        agendamento.setInicioAt(novoInicio);
        agendamento.setFimAt(fim);
        return toDto(salvar(agendamento));
    }

    /** O dentista ou a equipe registra, depois do horário, se o paciente veio. */
    @Transactional
    public AgendamentoResponseDTO registrarPresenca(UUID id, boolean compareceu, Ator ator) {
        Agendamento agendamento = buscarAutorizado(id, ator);
        if (!ator.equipe() && !agendamento.getDentista().getId().equals(ator.id())) {
            Ator.negar();
        }
        if (agendamento.getStatus() == StatusAgendamento.CANCELADO) {
            throw new IllegalStateException("Esta consulta foi cancelada.");
        }
        if (agendamento.getInicioAt().isAfter(OffsetDateTime.now())) {
            throw new IllegalStateException("A presença só pode ser registrada depois do horário da consulta.");
        }
        agendamento.setStatus(compareceu ? StatusAgendamento.CONCLUIDO : StatusAgendamento.NAO_COMPARECEU);
        return toDto(agendamentoRepository.save(agendamento));
    }

    private Agendamento buscarAutorizado(UUID id, Ator ator) {
        Agendamento agendamento = agendamentoRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Agendamento não encontrado."));
        boolean doDentista = agendamento.getDentista().getId().equals(ator.id());
        if (!ator.equipe() && !doDentista && !ator.id().equals(usuarioDoPaciente(agendamento))) {
            Ator.negar();
        }
        return agendamento;
    }

    private AgendaResponseDTO agendaDoDentista(UUID dentistaId) {
        return agendaService.buscarPorDentista(dentistaId)
            .orElseThrow(() -> new IllegalStateException("Horário indisponível: o dentista ainda não configurou a agenda."));
    }

    private void validarHorario(UUID dentistaId, OffsetDateTime inicio, OffsetDateTime fim, UUID ignorarId) {
        if (!inicio.isAfter(OffsetDateTime.now())) {
            throw new IllegalStateException("Escolha um horário no futuro.");
        }
        if (!agendaService.slotPermitido(dentistaId, inicio, fim)) {
            throw new IllegalStateException("Horário indisponível para a agenda desse dentista.");
        }
        boolean ocupado = agendamentoRepository.findIdsConflitantes(dentistaId, inicio, fim).stream()
            .anyMatch(outro -> !outro.equals(ignorarId));
        if (ocupado) {
            throw new AgendamentoConflictException(HORARIO_OCUPADO);
        }
    }

    /** A constraint ex_agendamento_sem_sobreposicao decide quando duas reservas chegam ao mesmo tempo. */
    private Agendamento salvar(Agendamento agendamento) {
        try {
            return agendamentoRepository.saveAndFlush(agendamento);
        } catch (DataIntegrityViolationException e) {
            String causa = String.valueOf(e.getMostSpecificCause().getMessage());
            if (causa.contains("ex_agendamento_sem_sobreposicao")) {
                throw new AgendamentoConflictException(HORARIO_OCUPADO, e);
            }
            throw e;
        }
    }

    private static UUID usuarioDoPaciente(Agendamento a) {
        return a.getPaciente().getPacienteUsuario() != null ? a.getPaciente().getPacienteUsuario().getId() : null;
    }

    @Transactional(readOnly = true)
    public List<AgendamentoResponseDTO> listarPorDentista(UUID dentistaId) {
        return agendamentoRepository.findByDentistaId(dentistaId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<AgendamentoResponseDTO> listarPorPaciente(UUID pacienteId) {
        return agendamentoRepository.findDoPaciente(pacienteId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<SlotResponseDTO> buscarSlotsLivres(UUID dentistaId, LocalDate inicio, LocalDate fim) {
        java.util.Optional<AgendaResponseDTO> agendaOpt = agendaService.buscarPorDentista(dentistaId);
        if (agendaOpt.isEmpty()) {
            return List.of();
        }
        AgendaResponseDTO agenda = agendaOpt.get();
        List<RegraHorarioDTO> regras = agenda.regras();
        if (regras == null || regras.isEmpty()) {
            return List.of();
        }

        ZoneId zone = ZoneId.of(agenda.timezone() != null ? agenda.timezone() : "America/Sao_Paulo");
        int slotDuration = agenda.slotDurationMin() != null ? agenda.slotDurationMin() : 30;

        OffsetDateTime rangeStart = inicio.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime rangeEnd = fim.plusDays(1).atStartOfDay(zone).toOffsetDateTime();

        List<Agendamento> agendamentos = agendamentoRepository.findByDentistaIdAndDataRange(dentistaId, rangeStart, rangeEnd);
        List<SlotResponseDTO> slots = new ArrayList<>();

        for (LocalDate date = inicio; !date.isAfter(fim); date = date.plusDays(1)) {
            String dayOfWeek = date.getDayOfWeek().name();
            RegraHorarioDTO rule = regras.stream()
                .filter(r -> Boolean.TRUE.equals(r.ativo()) && dayOfWeek.equalsIgnoreCase(r.diaSemana()))
                .findFirst().orElse(null);

            if (rule == null) continue;

            LocalTime cursor = rule.inicio();
            LocalTime end = rule.fim();

            while (AgendaService.cabeNoExpediente(cursor, slotDuration, end)) {
                LocalTime next = cursor.plusMinutes(slotDuration);
                
                boolean insidePause = rule.pausaInicio() != null && rule.pausaFim() != null && cursor.isBefore(rule.pausaFim()) &&
                        (cursor.compareTo(rule.pausaInicio()) >= 0 && cursor.compareTo(rule.pausaFim()) < 0 ||
                         next.compareTo(rule.pausaInicio()) > 0 && next.compareTo(rule.pausaFim()) <= 0 ||
                         cursor.compareTo(rule.pausaInicio()) <= 0 && next.compareTo(rule.pausaFim()) >= 0);

                if (insidePause) {
                    cursor = rule.pausaFim();
                    continue;
                }

                OffsetDateTime slotStart = date.atTime(cursor).atZone(zone).toOffsetDateTime();
                OffsetDateTime slotEnd = date.atTime(next).atZone(zone).toOffsetDateTime();

                boolean isOccupied = agendamentos.stream().anyMatch(a ->
                    a.getInicioAt().compareTo(slotStart) == 0 ||
                    (a.getInicioAt().isBefore(slotEnd) && a.getFimAt().isAfter(slotStart))
                );

                if (!isOccupied && slotStart.isAfter(OffsetDateTime.now())) {
                    slots.add(new SlotResponseDTO(slotStart, slotEnd, "Disponível", "success"));
                }

                cursor = next;
            }
        }

        return slots;
    }

    private AgendamentoResponseDTO toDto(Agendamento a) {
        return new AgendamentoResponseDTO(
                a.getId(),
                a.getPaciente().getId(),
                a.getPaciente().getNome(),
                a.getDentista().getId(),
                a.getDentista().getNome(),
                a.getInicioAt(),
                a.getFimAt(),
                a.getStatus(),
                null, // observacoes foram removidas
                usuarioDoPaciente(a)
        );
    }
}