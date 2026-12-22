package projetosSpringcom.example.ClickSmile.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import projetosSpringcom.example.ClickSmile.domain.Usuario;

import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class RefreshTokenService {

    private final RefreshTokenRepository repository;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();

    @Value("${app.security.jwt.refresh-token-ttl:30d}")
    private String refreshTtl;

    @Value("${app.security.cookie.secure:true}")
    private boolean secureCookie;

    public RefreshTokenService(RefreshTokenRepository repository) {
        this.repository = repository;
    }

    public String createRefreshToken(Usuario usuario, HttpServletResponse response) {
        String rawSecret = UUID.randomUUID().toString();
        String hashed = encoder.encode(rawSecret);
        Duration ttl = parseDuration(refreshTtl, Duration.ofDays(30));
        // revoke existing tokens for this user to enforce single active refresh token
        revokeAllForUser(usuario);
        RefreshToken entity = new RefreshToken(hashed, usuario, Instant.now().plus(ttl));
        entity = repository.saveAndFlush(entity);

        String cookieValue = entity.getId().toString() + ":" + rawSecret;

        org.springframework.http.ResponseCookie cookie = org.springframework.http.ResponseCookie.from("refreshToken", cookieValue)
                .httpOnly(true)
                .secure(secureCookie)
                .path("/api/auth")
                .maxAge(ttl.getSeconds())
                .sameSite(secureCookie ? "None" : "Lax")
                .build();
        response.addHeader("Set-Cookie", cookie.toString());
        return cookieValue;
    }

    public Optional<Usuario> validateAndGetUser(String rawToken) {
        return findByRaw(rawToken).map(RefreshToken::getUsuario);
    }

    public Optional<RefreshToken> findByRaw(String rawToken) {
        if (rawToken == null || !rawToken.contains(":")) {
            return Optional.empty(); // Formato legado ou invalido
        }
        
        String[] parts = rawToken.split(":");
        if (parts.length != 2) return Optional.empty();
        
        UUID id;
        try {
            id = UUID.fromString(parts[0]);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
        String secret = parts[1];

        List<Object[]> rows = repository.findHashByIdBypassingRls(id);
        if (rows.isEmpty()) return Optional.empty();
        
        Object[] row = rows.get(0);
        String idStr = row[0].toString();
        String hash = row[1].toString();
        String tenantIdStr = row[2].toString();
        
        if (encoder.matches(secret, hash)) {
            // Seta o contexto temporariamente para permitir a busca completa do JPA sem bloqueio do RLS
            TenantContext.setTenantId(UUID.fromString(tenantIdStr));
            return repository.findById(UUID.fromString(idStr));
        }
        
        return Optional.empty();
    }

    /** Emitido há mais de um dia. A emissão é deduzida da validade. */
    public boolean precisaTrocar(RefreshToken token) {
        Instant emissao = token.getExpiresAt().minus(parseDuration(refreshTtl, Duration.ofDays(30)));
        return emissao.isBefore(Instant.now().minus(Duration.ofDays(1)));
    }

    public void revokeAllForUser(Usuario usuario) {
        List<RefreshToken> tokens = repository.findByUsuarioIdAndRevokedAtIsNull(usuario.getId());
        tokens.forEach(t -> { t.setRevokedAt(Instant.now()); });
        repository.saveAll(tokens);
    }

    public void revokeToken(RefreshToken t) {
        t.setRevokedAt(Instant.now());
        repository.save(t);
    }

    public void clearRefreshTokenCookie(HttpServletResponse response) {
        org.springframework.http.ResponseCookie clear = org.springframework.http.ResponseCookie.from("refreshToken", "")
                .httpOnly(true)
                .secure(secureCookie)
                .path("/api/auth")
                .maxAge(0)
                .sameSite(secureCookie ? "None" : "Lax")
                .build();
        response.addHeader("Set-Cookie", clear.toString());
    }

    private Duration parseDuration(String value, Duration fallback) {
        try {
            if (value.endsWith("m")) {
                return Duration.ofMinutes(Long.parseLong(value.substring(0, value.length()-1)));
            }
            if (value.endsWith("h")) {
                return Duration.ofHours(Long.parseLong(value.substring(0, value.length()-1)));
            }
            if (value.endsWith("d")) {
                return Duration.ofDays(Long.parseLong(value.substring(0, value.length()-1)));
            }
            return Duration.parse(value);
        } catch (Exception e) {
            return fallback;
        }
    }
}
