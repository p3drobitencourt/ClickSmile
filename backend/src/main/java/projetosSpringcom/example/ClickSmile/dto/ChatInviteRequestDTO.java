package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;

public record ChatInviteRequestDTO(
        @NotBlank String roomId,
        @NotNull @jakarta.validation.constraints.Future(message = "Escolha um horário no futuro.") OffsetDateTime dataHora
) {}
