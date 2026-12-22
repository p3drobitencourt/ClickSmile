package projetosSpringcom.example.ClickSmile.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import projetosSpringcom.example.ClickSmile.domain.Paciente;
import projetosSpringcom.example.ClickSmile.domain.PacienteUsuario;
import projetosSpringcom.example.ClickSmile.dto.PacientePerfilDTO;
import projetosSpringcom.example.ClickSmile.repository.PacienteRepository;

import java.util.UUID;

@Service
public class PacientePerfilService {

    private final PacienteRepository pacienteRepository;

    public PacientePerfilService(PacienteRepository pacienteRepository) {
        this.pacienteRepository = pacienteRepository;
    }

    @Transactional(readOnly = true)
    public PacientePerfilDTO buscar(UUID usuarioId) {
        return toDto(carregar(usuarioId));
    }

    @Transactional
    public PacientePerfilDTO salvar(UUID usuarioId, PacientePerfilDTO dto) {
        Paciente paciente = carregar(usuarioId);
        PacienteUsuario usuario = paciente.getPacienteUsuario();
        String nome = dto.nome().trim();
        // O nome existe no login e no cadastro clínico; os dois precisam continuar iguais.
        usuario.setNome(nome);
        usuario.setTelefone(dto.telefone());
        paciente.setNome(nome);
        paciente.setDataNascimento(dto.dataNascimento());
        return toDto(pacienteRepository.save(paciente));
    }

    private Paciente carregar(UUID usuarioId) {
        return pacienteRepository.findByUsuarioId(usuarioId)
                .orElseThrow(() -> new IllegalArgumentException("Cadastro de paciente não encontrado."));
    }

    private static PacientePerfilDTO toDto(Paciente p) {
        PacienteUsuario u = p.getPacienteUsuario();
        return new PacientePerfilDTO(p.getNome(), u.getEmail(), u.getTelefone(), p.getDataNascimento());
    }
}
