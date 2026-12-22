package projetosSpringcom.example.ClickSmile.security;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import projetosSpringcom.example.ClickSmile.domain.Usuario;

import java.time.Duration;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class RefreshTokenServiceTest {

    @Test
    void trocaOTokenNoMaximoUmaVezPorDia() {
        RefreshTokenService service = new RefreshTokenService(null);
        ReflectionTestUtils.setField(service, "refreshTtl", "30d");
        assertFalse(service.precisaTrocar(emitidoHa(Duration.ofSeconds(1))));
        assertFalse(service.precisaTrocar(emitidoHa(Duration.ofHours(23))));
        assertTrue(service.precisaTrocar(emitidoHa(Duration.ofHours(25))));
    }

    private static RefreshToken emitidoHa(Duration idade) {
        return new RefreshToken("hash", new Usuario(), Instant.now().minus(idade).plus(Duration.ofDays(30)));
    }
}
