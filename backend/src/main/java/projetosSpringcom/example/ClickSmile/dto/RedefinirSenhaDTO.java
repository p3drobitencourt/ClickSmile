package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RedefinirSenhaDTO(
        @NotBlank(message = "Link inválido.") @Size(max = 600, message = "Link inválido.") String token,
        @NotBlank(message = "Informe a nova senha.") @Size(min = 6, max = 72, message = "A senha deve ter entre 6 e 72 caracteres.") String nova
) {}
