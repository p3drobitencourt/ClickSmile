package projetosSpringcom.example.ClickSmile.security;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class TokenSenhaTest {

    private static TokenSenha tokens;
    private final Instant agora = Instant.now();

    @BeforeAll
    static void chave() throws Exception {
        tokens = new TokenSenha(novaChave());
    }

    private static RSAPrivateKey novaChave() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
        g.initialize(2048);
        return (RSAPrivateKey) g.generateKeyPair().getPrivate();
    }

    @Test
    void valeUmaVezEPorTempoLimitado() {
        String t = tokens.criar("a@b.com", "hash1", agora.plusSeconds(60));
        assertEquals("a@b.com", tokens.email(t).orElseThrow());
        assertTrue(tokens.valido(t, "hash1", agora));
        assertFalse(tokens.valido(t, "hash2", agora), "a senha mudou");
        assertFalse(tokens.valido(t, "hash1", agora.plusSeconds(61)), "expirou");
    }

    @Test
    void recusaLinkForjado() throws Exception {
        String a = tokens.criar("a@b.com", "hash", agora.plusSeconds(60));
        String b = tokens.criar("outra@b.com", "hash", agora.plusSeconds(60));
        assertFalse(tokens.valido(b.substring(0, b.indexOf('.')) + a.substring(a.indexOf('.')), "hash", agora));
        assertFalse(tokens.valido(new TokenSenha(novaChave()).criar("a@b.com", "hash", agora.plusSeconds(60)), "hash", agora));
        for (String lixo : new String[]{"", ".", "x", "x.y", "###.###"}) {
            assertFalse(tokens.valido(lixo, "hash", agora));
        }
    }
}
