package projetosSpringcom.example.ClickSmile.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import projetosSpringcom.example.ClickSmile.domain.Agenda;
import projetosSpringcom.example.ClickSmile.dto.AgendaRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendaResponseDTO;
import projetosSpringcom.example.ClickSmile.dto.RegraHorarioDTO;
import projetosSpringcom.example.ClickSmile.repository.AgendaRepository;

import java.time.DayOfWeek;
import java.time.OffsetDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AgendaService {

    private final AgendaRepository agendaRepository;
    private final ObjectMapper objectMapper;

    public AgendaService(AgendaRepository agendaRepository, ObjectMapper objectMapper) {
        this.agendaRepository = agendaRepository;
        this.objectMapper = objectMapper.copy().findAndRegisterModules();
    }

    @Transactional
    public AgendaResponseDTO salvar(AgendaRequestDTO request) {
        validar(request);
        Agenda agenda = agendaRepository.findByDentistaUsuarioId(request.dentistaId()).orElseGet(Agenda::new);
        agenda.setDentistaUsuarioId(request.dentistaId());
        agenda.setTimezone(request.timezone());
        agenda.setSlotDurationMin(request.slotDurationMin());
        agenda.setHoraInicioPadrao(request.horaInicioPadrao());
        agenda.setHoraFimPadrao(request.horaFimPadrao());
        agenda.setRegraSemanaJson(writeRules(request.regras()));
        agenda.setAtivo(true);
        return toDto(agendaRepository.save(agenda));
    }

    @Transactional(readOnly = true)
    public Optional<AgendaResponseDTO> buscarPorDentista(UUID dentistaId) {
        return agendaRepository.findByDentistaUsuarioId(dentistaId)
            .map(this::toDto);
    }

    @Transactional(readOnly = true)
    public boolean slotPermitido(UUID dentistaId, OffsetDateTime inicio, OffsetDateTime fim) {
        Optional<Agenda> agendaOpt = agendaRepository.findByDentistaUsuarioId(dentistaId);
        if (agendaOpt.isEmpty()) {
            return false;
        }
        Agenda agenda = agendaOpt.get();
        List<RegraHorarioDTO> regras = readRules(agenda.getRegraSemanaJson());
        // O horário chega em UTC (padrão do Jackson); a regra é definida no fuso da agenda.
        ZoneId zona = ZoneId.of(agenda.getTimezone());
        var inicioLocal = inicio.atZoneSameInstant(zona);
        var fimLocal = fim.atZoneSameInstant(zona);
        if (!inicioLocal.toLocalDate().equals(fimLocal.toLocalDate())) {
            return false;
        }
        DayOfWeek dia = inicioLocal.getDayOfWeek();

        RegraHorarioDTO regra = regras.stream()
            .filter(item -> item.ativo() != null && item.ativo() && dia.name().equalsIgnoreCase(item.diaSemana()))
            .findFirst()
            .orElse(null);

        if (regra == null) {
            return false;
        }

        LocalTime inicioSlot = inicioLocal.toLocalTime();
        LocalTime fimSlot = fimLocal.toLocalTime();

        boolean dentroDoHorario = !inicioSlot.isBefore(regra.inicio()) && !fimSlot.isAfter(regra.fim());
        if (!dentroDoHorario) {
            return false;
        }

        if (regra.pausaInicio() != null && regra.pausaFim() != null) {
            boolean cruzaPausa = inicioSlot.isBefore(regra.pausaFim()) && fimSlot.isAfter(regra.pausaInicio());
            if (cruzaPausa) {
                return false;
            }
        }

        return true;
    }



    /** Compara em minutos do dia: LocalTime volta para 00:00 depois das 23:59 e o laço nunca terminaria. */
    static boolean cabeNoExpediente(LocalTime inicio, int duracaoMin, LocalTime fim) {
        return inicio.toSecondOfDay() / 60 + duracaoMin <= fim.toSecondOfDay() / 60;
    }

    private void validar(AgendaRequestDTO request) {
        if (!ZoneId.getAvailableZoneIds().contains(request.timezone())) {
            throw new IllegalArgumentException("Fuso horário inválido.");
        }
        for (RegraHorarioDTO regra : request.regras()) {
            if (!regra.inicio().isBefore(regra.fim())) {
                throw new IllegalArgumentException("O horário de início deve ser anterior ao de término.");
            }
            if ((regra.pausaInicio() == null) != (regra.pausaFim() == null)) {
                throw new IllegalArgumentException("Informe o início e o fim da pausa.");
            }
            if (regra.pausaInicio() != null && !regra.pausaInicio().isBefore(regra.pausaFim())) {
                throw new IllegalArgumentException("O início da pausa deve ser anterior ao fim.");
            }
        }
    }

    private AgendaResponseDTO toDto(Agenda agenda) {
        return new AgendaResponseDTO(
            agenda.getId(),
            agenda.getDentistaUsuarioId(),
            agenda.getTimezone(),
            agenda.getSlotDurationMin(),
            agenda.getHoraInicioPadrao(),
            agenda.getHoraFimPadrao(),
            readRules(agenda.getRegraSemanaJson()),
            agenda.isAtivo()
        );
    }

    private String writeRules(List<RegraHorarioDTO> regras) {
        try {
            return objectMapper.writeValueAsString(regras);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Falha ao salvar a agenda.", e);
        }
    }

    private List<RegraHorarioDTO> readRules(String json) {
        try {
            if (json == null || json.isBlank()) {
                return List.of();
            }
            RegraHorarioDTO[] array = objectMapper.readValue(json, RegraHorarioDTO[].class);
            List<RegraHorarioDTO> regras = new ArrayList<>();
            Collections.addAll(regras, array);
            return regras;
        } catch (Exception e) {
            return List.of();
        }
    }
}
