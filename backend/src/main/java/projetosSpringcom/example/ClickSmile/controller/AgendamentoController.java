package projetosSpringcom.example.ClickSmile.controller;

import projetosSpringcom.example.ClickSmile.security.Ator;
import projetosSpringcom.example.ClickSmile.domain.Perfil;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import org.springframework.web.bind.annotation.RequestMethod;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoResponseDTO;
import projetosSpringcom.example.ClickSmile.service.AgendamentoService;
import projetosSpringcom.example.ClickSmile.dto.SlotResponseDTO;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import java.time.LocalDate;
import java.util.UUID;
import java.util.Map;

@RestController
@RequestMapping("/api/agendamentos")
public class AgendamentoController {

    private final AgendamentoService service;
    private final SimpMessagingTemplate messagingTemplate;

    public AgendamentoController(AgendamentoService service, SimpMessagingTemplate messagingTemplate) {
        this.service = service;
        this.messagingTemplate = messagingTemplate;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AgendamentoResponseDTO criar(@Valid @RequestBody AgendamentoRequestDTO dto) {
        Ator ator = Ator.atual();
        if (ator.perfil() == Perfil.PACIENTE) {
            ator.exigirProprioOuEquipe(dto.clienteId());
        } else {
            ator.exigirProprioOuEquipe(dto.dentistaId());
        }
        return avisar(service.criar(dto));
    }

    @RequestMapping(path = {"/{id}", "/{id}/reagendar"}, method = {RequestMethod.PUT, RequestMethod.PATCH})
    public AgendamentoResponseDTO reagendar(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        OffsetDateTime novoInicio;
        try {
            novoInicio = OffsetDateTime.parse(String.valueOf(body.get("novoInicioAt")));
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Informe a nova data e hora em 'novoInicioAt'.");
        }
        return avisar(service.reagendar(id, novoInicio, Ator.atual()));
    }

    @PatchMapping("/{id}/presenca")
    public AgendamentoResponseDTO registrarPresenca(@PathVariable UUID id, @RequestBody Map<String, Boolean> body) {
        Boolean compareceu = body.get("compareceu");
        if (compareceu == null) {
            throw new IllegalArgumentException("Informe se o paciente compareceu.");
        }
        return avisar(service.registrarPresenca(id, compareceu, Ator.atual()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelar(@PathVariable UUID id) {
        avisar(service.cancelar(id, Ator.atual()));
    }

    /** Avisa as telas abertas do paciente e do dentista para recarregarem a agenda. */
    private AgendamentoResponseDTO avisar(AgendamentoResponseDTO agendamento) {
        Map<String, Object> aviso = Map.of("action", "FORCE_REFRESH", "agendamentoId", agendamento.id());
        messagingTemplate.convertAndSendToUser(agendamento.dentistaId().toString(), "/queue/agendamentos", aviso);
        if (agendamento.pacienteUsuarioId() != null) {
            messagingTemplate.convertAndSendToUser(agendamento.pacienteUsuarioId().toString(), "/queue/agendamentos", aviso);
        }
        return agendamento;
    }

    @GetMapping("/dentista/{dentistaId}")
    public List<AgendamentoResponseDTO> listarPorDentista(@PathVariable UUID dentistaId) {
        Ator.atual().exigirProprioOuEquipe(dentistaId);
        return service.listarPorDentista(dentistaId);
    }

    @GetMapping("/dentista/{dentistaId}/slots")
    public List<SlotResponseDTO> buscarSlotsLivres(
            @PathVariable UUID dentistaId,
            @RequestParam(required = false) LocalDate inicio,
            @RequestParam(required = false) LocalDate fim) {
        
        if (inicio == null) inicio = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
        if (fim == null) fim = inicio.plusDays(7);
        if (fim.isAfter(inicio.plusDays(60))) fim = inicio.plusDays(60);
        
        return service.buscarSlotsLivres(dentistaId, inicio, fim);
    }

    @GetMapping("/paciente/{pacienteId}")
    public List<AgendamentoResponseDTO> listarPorPaciente(@PathVariable UUID pacienteId) {
        Ator ator = Ator.atual();
        if (ator.perfil() == Perfil.PACIENTE) {
            ator.exigirProprioOuEquipe(pacienteId);
        }
        return service.listarPorPaciente(pacienteId);
    }
}