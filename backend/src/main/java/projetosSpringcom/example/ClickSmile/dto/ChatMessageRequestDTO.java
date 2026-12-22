package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;


/** Remetente, destinatário e horário são definidos pelo servidor a partir da conexão autenticada. */
public record ChatMessageRequestDTO(
        @NotBlank String roomId,
        @NotBlank @jakarta.validation.constraints.Size(max = 1000, message = "Mensagem muito longa.") String message
) {}
