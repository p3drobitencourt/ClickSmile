package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MensagemDTO(
        @NotBlank(message = "Escreva uma mensagem.") @Size(max = 1000, message = "Mensagem muito longa.") String message
) {}
