package projetosSpringcom.example.ClickSmile.security;

import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.interfaces.RSAPrivateKey;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;

/**
 * Link de redefinição de senha, sem tabela no banco. A assinatura inclui o hash da senha atual:
 * assim que a senha muda, o link usado e todos os anteriores deixam de valer.
 * Não é um JWT de propósito, para nunca servir como token de acesso.
 */
@Component
public class TokenSenha {

    private final byte[] segredo;

    public TokenSenha(RSAPrivateKey chave) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            sha.update("clicksmile/redefinir-senha".getBytes(StandardCharsets.UTF_8));
            this.segredo = sha.digest(chave.getEncoded());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    public String criar(String email, String hashAtual, Instant expira) {
        String dados = expira.getEpochSecond() + "|" + email;
        return codificar(dados.getBytes(StandardCharsets.UTF_8)) + "." + codificar(assinar(dados, hashAtual));
    }

    /** E-mail contido no link, ainda sem conferir a assinatura. */
    public Optional<String> email(String token) {
        return dados(token).map(d -> d.substring(d.indexOf('|') + 1));
    }

    public boolean valido(String token, String hashAtual, Instant agora) {
        String dados = dados(token).orElse(null);
        if (dados == null) return false;
        try {
            byte[] recebida = Base64.getUrlDecoder().decode(token.substring(token.indexOf('.') + 1));
            return MessageDigest.isEqual(recebida, assinar(dados, hashAtual))
                    && Long.parseLong(dados.substring(0, dados.indexOf('|'))) > agora.getEpochSecond();
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static Optional<String> dados(String token) {
        int ponto = token == null ? -1 : token.indexOf('.');
        if (ponto < 1) return Optional.empty();
        try {
            String dados = new String(Base64.getUrlDecoder().decode(token.substring(0, ponto)), StandardCharsets.UTF_8);
            return dados.indexOf('|') > 0 ? Optional.of(dados) : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private byte[] assinar(String dados, String hashAtual) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(segredo, "HmacSHA256"));
            return mac.doFinal((dados + "|" + hashAtual).getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String codificar(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
