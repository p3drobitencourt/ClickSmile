package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** "atual" é obrigatória quando a pessoa troca a própria senha; a administração informa só a nova. */
public record SenhaDTO(
        String atual,
        @NotBlank(message = "Informe a nova senha.") @Size(min = 6, max = 72, message = "A senha deve ter entre 6 e 72 caracteres.") String nova
) {}
