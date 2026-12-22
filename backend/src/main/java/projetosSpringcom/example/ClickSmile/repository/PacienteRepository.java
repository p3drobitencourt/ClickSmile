package projetosSpringcom.example.ClickSmile.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import projetosSpringcom.example.ClickSmile.domain.Paciente;
import java.util.UUID;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface PacienteRepository extends JpaRepository<Paciente, UUID> {

    @Query("SELECT p FROM Paciente p WHERE p.id = :id")
    Optional<Paciente> findById(@Param("id") UUID id);

    @Modifying
    @Query("DELETE FROM Paciente p WHERE p.id = :id")
    void deleteById(@Param("id") UUID id);

    @Override
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"pacienteUsuario"})
    java.util.List<Paciente> findAll();

    @Query("SELECT COUNT(p) FROM Paciente p WHERE p.createdAt >= :start AND p.createdAt <= :end")
    long countNovosPacientes(@Param("start") java.time.OffsetDateTime start, @Param("end") java.time.OffsetDateTime end);

    @Query("SELECT p FROM Paciente p WHERE p.pacienteUsuario.id = :usuarioId")
    Optional<Paciente> findByUsuarioId(@Param("usuarioId") UUID usuarioId);
}
