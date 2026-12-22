package projetosSpringcom.example.ClickSmile.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import projetosSpringcom.example.ClickSmile.domain.Agendamento;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.Modifying;

public interface AgendamentoRepository extends JpaRepository<Agendamento, UUID> {

    @Query("SELECT a FROM Agendamento a WHERE a.id = :id")
    Optional<Agendamento> findById(@Param("id") UUID id);

    @Modifying
    @Query("DELETE FROM Agendamento a WHERE a.id = :id")
    void deleteById(@Param("id") UUID id);

    /** Consultas ativas do dentista que se sobrepõem ao intervalo informado. */
    @Query("SELECT a.id FROM Agendamento a WHERE a.dentista.id = :dentistaId AND a.status <> projetosSpringcom.example.ClickSmile.domain.StatusAgendamento.CANCELADO AND a.inicioAt < :fim AND a.fimAt > :inicio")
    List<UUID> findIdsConflitantes(@Param("dentistaId") UUID dentistaId, @Param("inicio") OffsetDateTime inicio, @Param("fim") OffsetDateTime fim);

    @Query("SELECT COUNT(a) FROM Agendamento a WHERE a.dentista.id = :dentistaId AND a.paciente.pacienteUsuario.id = :usuarioId AND a.status <> projetosSpringcom.example.ClickSmile.domain.StatusAgendamento.CANCELADO AND a.inicioAt > :agora")
    long countFuturasDoPaciente(@Param("usuarioId") UUID usuarioId, @Param("dentistaId") UUID dentistaId, @Param("agora") OffsetDateTime agora);

    /** Consultas confirmadas cujo horário já passou contam como realizadas. */
    @Query("SELECT COUNT(a) FROM Agendamento a WHERE (a.status = projetosSpringcom.example.ClickSmile.domain.StatusAgendamento.CONCLUIDO OR (a.status = projetosSpringcom.example.ClickSmile.domain.StatusAgendamento.CONFIRMADO AND a.fimAt < :agora)) AND a.inicioAt >= :start AND a.inicioAt <= :end")
    long countRealizadas(@Param("start") OffsetDateTime start, @Param("end") OffsetDateTime end, @Param("agora") OffsetDateTime agora);

    @EntityGraph(attributePaths = {"paciente", "dentista", "paciente.pacienteUsuario"})
    @Query("SELECT a FROM Agendamento a WHERE a.dentista.id = :dentistaId AND a.inicioAt >= :inicio AND a.inicioAt < :fim AND a.status != 'CANCELADO'")
    List<Agendamento> findByDentistaIdAndDataRange(@Param("dentistaId") UUID dentistaId, @Param("inicio") OffsetDateTime inicio, @Param("fim") OffsetDateTime fim);

    @EntityGraph(attributePaths = {"paciente", "dentista", "paciente.pacienteUsuario"})
    @Query("SELECT a FROM Agendamento a WHERE a.dentista.id IN :dentistaIds AND a.inicioAt >= :inicio AND a.inicioAt < :fim AND a.status != 'CANCELADO'")
    List<Agendamento> findByDentistaIdInAndDataRange(@Param("dentistaIds") List<UUID> dentistaIds, @Param("inicio") OffsetDateTime inicio, @Param("fim") OffsetDateTime fim);

    @EntityGraph(attributePaths = {"paciente", "dentista", "paciente.pacienteUsuario"})
    List<Agendamento> findByDentistaId(UUID dentistaId);

    @EntityGraph(attributePaths = {"paciente", "dentista", "paciente.pacienteUsuario"})
    @Query("SELECT a FROM Agendamento a LEFT JOIN a.paciente p LEFT JOIN p.pacienteUsuario u WHERE p.id = :id OR u.id = :id ORDER BY a.inicioAt DESC")
    List<Agendamento> findDoPaciente(@Param("id") UUID pacienteOuUsuarioId);
    
    long countByStatusIn(List<projetosSpringcom.example.ClickSmile.domain.StatusAgendamento> statuses);
    long countByStatus(projetosSpringcom.example.ClickSmile.domain.StatusAgendamento status);
    
    @Query("SELECT COUNT(a) FROM Agendamento a WHERE a.status = :status AND a.inicioAt >= :start AND a.inicioAt <= :end")
    long countByStatusAndPeriodo(@Param("status") projetosSpringcom.example.ClickSmile.domain.StatusAgendamento status, @Param("start") OffsetDateTime start, @Param("end") OffsetDateTime end);
    
    @Query("SELECT COUNT(a) FROM Agendamento a WHERE a.inicioAt >= :start AND a.inicioAt <= :end")
    long countNoPeriodo(@Param("start") OffsetDateTime start, @Param("end") OffsetDateTime end);
}