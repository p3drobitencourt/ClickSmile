package projetosSpringcom.example.ClickSmile.controller;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Recebe erros do navegador, inclusive de quem ainda não entrou. Vai só para o log da aplicação
 * (o disco do Render é efêmero), com tamanho limitado; a frequência é contida pelo RateLimitFilter.
 */
@RestController
@RequestMapping("/api/internal")
public class ClientErrorController {

    private static final Logger log = LoggerFactory.getLogger(ClientErrorController.class);
    private static final int TAMANHO_MAXIMO = 2000;

    @PostMapping("/client-error")
    public ResponseEntity<Void> receiveClientError(@RequestBody String payload) {
        String resumo = payload.substring(0, Math.min(payload.length(), TAMANHO_MAXIMO)).replaceAll("\\p{Cntrl}", " ");
        log.warn("Erro no navegador: {}", resumo);
        return ResponseEntity.noContent().build();
    }
}
