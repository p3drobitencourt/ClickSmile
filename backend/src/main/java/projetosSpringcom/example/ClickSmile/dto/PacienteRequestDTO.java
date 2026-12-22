package projetosSpringcom.example.ClickSmile.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PacienteRequestDTO {
    @jakarta.validation.constraints.NotBlank(message = "Informe o nome do paciente.")
    @jakarta.validation.constraints.Size(max = 160)
    private String nome;
    @jakarta.validation.constraints.Email(message = "E-mail inválido.")
    private String email;
    @jakarta.validation.constraints.Size(max = 20, message = "Telefone muito longo.")
    private String telefone;
    @jakarta.validation.constraints.Size(max = 20, message = "Documento muito longo.")
    private String cpf;
    private LocalDate dataNascimento;
}
