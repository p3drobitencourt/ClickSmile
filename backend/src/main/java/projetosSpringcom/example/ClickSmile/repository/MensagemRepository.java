package projetosSpringcom.example.ClickSmile.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import projetosSpringcom.example.ClickSmile.domain.Mensagem;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface MensagemRepository extends JpaRepository<Mensagem, UUID> {
    List<Mensagem> findByRoomIdOrderBySentAtAsc(String roomId);

    @Query("SELECT m FROM Mensagem m WHERE m.roomId IN :salas AND m.sentAt = (SELECT MAX(x.sentAt) FROM Mensagem x WHERE x.roomId = m.roomId)")
    List<Mensagem> findUltimas(@Param("salas") java.util.Collection<String> salas);

    /** Pares [sala, quantidade]. */
    @Query("SELECT m.roomId, COUNT(m) FROM Mensagem m WHERE m.recipientId = :usuario AND m.lidaEm IS NULL GROUP BY m.roomId")
    List<Object[]> contarNaoLidas(@Param("usuario") UUID usuario);

    @Modifying
    @Query("UPDATE Mensagem m SET m.lidaEm = :agora WHERE m.roomId = :sala AND m.recipientId = :usuario AND m.lidaEm IS NULL")
    int marcarLidas(@Param("sala") String sala, @Param("usuario") UUID usuario, @Param("agora") java.time.OffsetDateTime agora);

    @Query("SELECT m FROM Mensagem m WHERE m.id = :id")
    Optional<Mensagem> findById(@Param("id") UUID id);

    @Modifying
    @Query("DELETE FROM Mensagem m WHERE m.id = :id")
    void deleteById(@Param("id") UUID id);
}
