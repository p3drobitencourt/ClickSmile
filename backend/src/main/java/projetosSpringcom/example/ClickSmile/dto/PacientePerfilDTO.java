package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** O e-mail é o login do paciente: é exibido, mas não alterado por aqui. */
public record PacientePerfilDTO(
        @NotBlank(message = "Informe seu nome.") @Size(max = 160) String nome,
        String email,
        @NotBlank(message = "Informe seu telefone.") @Pattern(regexp = "^\\d{10,11}$", message = "Telefone deve ter 10 ou 11 dígitos.") String telefone,
        @Past(message = "Data de nascimento inválida.") LocalDate dataNascimento
) {}
