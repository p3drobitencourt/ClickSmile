package projetosSpringcom.example.ClickSmile.email;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/** Envia pela API HTTPS da Brevo, porque o plano gratuito do Render bloqueia as portas de SMTP. */
@Component
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ObjectMapper json;
    private final String url;
    private final String chave;
    private final String remetente;

    public EmailService(ObjectMapper json,
                        @Value("${app.email.url:https://api.brevo.com/v3/smtp/email}") String url,
                        @Value("${app.email.chave:}") String chave,
                        @Value("${app.email.remetente:}") String remetente) {
        this.json = json;
        this.url = url;
        this.chave = chave.trim();
        this.remetente = remetente.trim();
    }

    public boolean configurado() {
        return !chave.isEmpty() && !remetente.isEmpty();
    }

    /** Em segundo plano: o tempo de resposta não pode revelar se o e-mail tem cadastro. */
    @Async("taskExecutor")
    public void enviar(String para, String assunto, String texto) {
        try {
            String corpo = json.writeValueAsString(Map.of(
                    "sender", Map.of("name", "ClickSmile", "email", remetente),
                    "to", List.of(Map.of("email", para)),
                    "subject", assunto,
                    "textContent", texto));
            HttpRequest pedido = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(20))
                    .header("api-key", chave)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(corpo))
                    .build();
            HttpResponse<Void> resposta = http.send(pedido, HttpResponse.BodyHandlers.discarding());
            if (resposta.statusCode() / 100 != 2) {
                log.error("E-mail não enviado: o provedor respondeu {}.", resposta.statusCode());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.error("E-mail não enviado: {}", e.getClass().getSimpleName());
        }
    }
}
