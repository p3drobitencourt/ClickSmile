package projetosSpringcom.example.ClickSmile.security;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    private static final int MAX_IPS = 10_000;

    private Bucket createNewBucket(int porMinuto) {
        Bandwidth limit = Bandwidth.classic(porMinuto, Refill.greedy(porMinuto, Duration.ofMinutes(1)));
        return Bucket.builder().addLimit(limit).build();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String uri = request.getRequestURI();
        // Login e cadastro são o alvo de força bruta; renovar a sessão acontece a cada página aberta.
        boolean credencial = uri.equals("/api/auth/login") || uri.equals("/api/auth/register") || uri.equals("/api/usuarios/me/senha")
                || uri.equals("/api/auth/esqueci-senha") || uri.equals("/api/auth/redefinir-senha");
        if (credencial || uri.startsWith("/api/auth/") || uri.startsWith("/api/internal/")) {
            String ip = request.getHeader("X-Forwarded-For");
            if (ip == null || ip.isEmpty()) {
                ip = request.getRemoteAddr();
            }
            ip = ip.split(",")[0].trim();
            if (buckets.size() > MAX_IPS) {
                buckets.clear();
            }

            Bucket bucket = buckets.computeIfAbsent((credencial ? "login:" : "sessao:") + ip, k -> createNewBucket(credencial ? 10 : 60));

            if (!bucket.tryConsume(1)) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType("application/problem+json");
                response.setCharacterEncoding("UTF-8");
                response.getWriter().write("{\"title\":\"Muitas tentativas\",\"status\":429,\"detail\":\"Muitas tentativas. Aguarde um minuto e tente de novo.\"}");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}
