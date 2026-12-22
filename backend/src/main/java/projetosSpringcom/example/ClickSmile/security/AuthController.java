package projetosSpringcom.example.ClickSmile.security;

import projetosSpringcom.example.ClickSmile.dto.RedefinirSenhaDTO;
import projetosSpringcom.example.ClickSmile.dto.EsqueciSenhaDTO;
import projetosSpringcom.example.ClickSmile.service.RecuperacaoSenhaService;
import projetosSpringcom.example.ClickSmile.email.EmailService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import projetosSpringcom.example.ClickSmile.security.dto.LoginRequest;
import projetosSpringcom.example.ClickSmile.security.dto.LoginResponse;
import projetosSpringcom.example.ClickSmile.security.dto.RegisterRequest;
import projetosSpringcom.example.ClickSmile.service.AuthService;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final RecuperacaoSenhaService recuperacao;
    private final EmailService email;

    public AuthController(AuthService authService, RecuperacaoSenhaService recuperacao, EmailService email) {
        this.authService = authService;
        this.recuperacao = recuperacao;
        this.email = email;
    }

    /** A resposta é a mesma com ou sem cadastro. 503 só quando o envio de e-mail não foi configurado. */
    @PostMapping("/esqueci-senha")
    public ResponseEntity<Void> esqueciSenha(@Valid @RequestBody EsqueciSenhaDTO dto) {
        if (!email.configurado()) {
            return ResponseEntity.status(503).build();
        }
        recuperacao.pedir(dto.email());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/redefinir-senha")
    public ResponseEntity<Void> redefinirSenha(@Valid @RequestBody RedefinirSenhaDTO dto) {
        recuperacao.redefinir(dto.token(), dto.nova());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/register")
    public ResponseEntity<LoginResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletResponse response) {
        LoginResponse loginResponse = authService.register(request, response);
        return ResponseEntity.ok(loginResponse);
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@RequestBody LoginRequest request, HttpServletResponse response) {
        try {
            LoginResponse loginResponse = authService.login(request, response);
            return ResponseEntity.ok(loginResponse);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(401).build();
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        authService.logout(request, response);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(HttpServletRequest request, HttpServletResponse response) {
        try {
            LoginResponse loginResponse = authService.refresh(request, response);
            return ResponseEntity.ok(loginResponse);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(401).build();
        }
    }
}
