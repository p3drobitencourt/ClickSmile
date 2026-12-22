package projetosSpringcom.example.ClickSmile.controller;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import projetosSpringcom.example.ClickSmile.dto.PacientePerfilDTO;
import projetosSpringcom.example.ClickSmile.security.Ator;
import projetosSpringcom.example.ClickSmile.service.PacientePerfilService;

/** Perfil do próprio paciente autenticado. O acesso é restrito a PACIENTE no SecurityConfig. */
@RestController
@RequestMapping("/api/paciente/perfil")
public class PacientePerfilController {

    private final PacientePerfilService service;

    public PacientePerfilController(PacientePerfilService service) {
        this.service = service;
    }

    @GetMapping
    public PacientePerfilDTO buscar() {
        return service.buscar(Ator.atual().id());
    }

    @PutMapping
    public PacientePerfilDTO salvar(@Valid @RequestBody PacientePerfilDTO dto) {
        return service.salvar(Ator.atual().id(), dto);
    }
}
