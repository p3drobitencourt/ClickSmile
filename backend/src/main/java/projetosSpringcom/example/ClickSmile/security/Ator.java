package projetosSpringcom.example.ClickSmile.security;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import projetosSpringcom.example.ClickSmile.domain.Perfil;

import java.util.UUID;

/**
 * Usuário autenticado que está executando a operação.
 *
 * O RLS isola uma clínica da outra, mas não um usuário de outro dentro da mesma clínica.
 * Essa segunda verificação (o recurso pertence a quem pede?) é feita com esta classe.
 */
public record Ator(UUID id, Perfil perfil) {

    public static Ator atual() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (!(auth instanceof JwtAuthenticationToken jwt)) {
            throw new AccessDeniedException("Usuário não autenticado.");
        }
        Perfil perfil = jwt.getAuthorities().stream()
                .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                .map(Perfil::valueOf)
                .findFirst()
                .orElseThrow(() -> new AccessDeniedException("Perfil ausente."));
        return new Ator(UUID.fromString(jwt.getToken().getSubject()), perfil);
    }

    /** Administração e recepção operam a agenda de toda a clínica. */
    public boolean equipe() {
        return perfil == Perfil.TENANT_ADMIN || perfil == Perfil.RECEPCAO;
    }

    public void exigirProprioOuEquipe(UUID donoId) {
        if (!equipe() && !id.equals(donoId)) {
            negar();
        }
    }

    public void exigirProprioOuAdmin(UUID donoId) {
        if (perfil != Perfil.TENANT_ADMIN && !id.equals(donoId)) {
            negar();
        }
    }

    public static void negar() {
        throw new AccessDeniedException("Operação não permitida para este usuário.");
    }
}
