package projetosSpringcom.example.ClickSmile.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import projetosSpringcom.example.ClickSmile.domain.Perfil;

/** Cadastro de recepcionista ou dentista feito pela administração da clínica. */
public record NovoMembroDTO(
        @NotBlank(message = "Informe o nome.") @Size(max = 160) String nome,
        @NotBlank(message = "Informe o e-mail.") @Email(message = "E-mail inválido.") String email,
        @NotBlank(message = "Informe a senha.") @Size(min = 6, max = 72, message = "A senha deve ter entre 6 e 72 caracteres.") String senha,
        @NotNull(message = "Informe o perfil.") Perfil perfil,
        String cro,
        String especialidade
) {}
