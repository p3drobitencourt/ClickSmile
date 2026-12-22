package projetosSpringcom.example.ClickSmile.controller;

import projetosSpringcom.example.ClickSmile.security.Ator;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import projetosSpringcom.example.ClickSmile.dto.SenhaDTO;
import projetosSpringcom.example.ClickSmile.service.AuthService;
import projetosSpringcom.example.ClickSmile.service.UsuarioService;

import java.util.Map;
import java.util.UUID;

/**
 * Controller de usuário — thin layer, delega toda lógica de acesso ao banco
 * para UsuarioService (@Transactional), garantindo que o TenantAspect + RLS
 * funcionem corretamente dentro de uma transação ativa.
 *
 * NÃO acessa repositórios diretamente. Controllers que chamam repositórios sem
 * transação fazem o TenantAspect executar SET LOCAL fora de TX, o que resulta
 * na RLS do PostgreSQL bloqueando as linhas do tenant correto.
 */
@RestController
@RequestMapping("/api/usuarios")
public class UsuarioController {

    private final UsuarioService usuarioService;
    private final AuthService authService;

    public UsuarioController(UsuarioService usuarioService, AuthService authService) {
        this.usuarioService = usuarioService;
        this.authService = authService;
    }

    @GetMapping("/me")
    public Map<String, Object> getProfile() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt)) {
            throw new IllegalStateException("Usuário não autenticado");
        }

        Jwt jwt = (Jwt) authentication.getPrincipal();
        UUID id = UUID.fromString(jwt.getSubject());

        return usuarioService.getProfile(id);
    }

    @PostMapping("/me/senha")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void trocarSenha(@jakarta.validation.Valid @RequestBody SenhaDTO dto, jakarta.servlet.http.HttpServletResponse response) {
        authService.trocarSenha(Ator.atual().id(), dto.atual(), dto.nova(), response);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> findById(@PathVariable UUID id) {
        Map<String, Object> perfil;
        try {
            perfil = usuarioService.getProfile(id);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
        Ator.atual().exigirProprioOuEquipe(id);
        return ResponseEntity.ok(perfil);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Void> atualizarCadastro(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        Ator.atual().exigirProprioOuAdmin(id);
        usuarioService.update(id, body);
        return ResponseEntity.ok().build();
    }
}
