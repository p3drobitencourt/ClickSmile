package projetosSpringcom.example.ClickSmile.domain;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import org.hibernate.annotations.GenericGenerator;

import java.time.OffsetDateTime;
import java.util.UUID;

import projetosSpringcom.example.ClickSmile.security.TenantEntityListener;
import projetosSpringcom.example.ClickSmile.security.TenantAware;

@Entity
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@Table(name = "agendamento")
@Data
@EntityListeners(TenantEntityListener.class)
public class Agendamento implements TenantAware {

    @Id
    @GeneratedValue(generator = "UUID")
    @GenericGenerator(name = "UUID", strategy = "org.hibernate.id.UUIDGenerator")
    @Column(columnDefinition = "uuid", updatable = false, nullable = false)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "agenda_id", nullable = false)
    private UUID agendaId;

    @NotNull(message = "O paciente é obrigatório.")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "paciente_id", nullable = false)
    private Paciente paciente;

    @NotNull(message = "O dentista é obrigatório.")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dentista_usuario_id", nullable = false)
    private Dentista dentista;

    @NotNull(message = "A data de início é obrigatória.")
    @Column(name = "inicio_at", nullable = false)
    private OffsetDateTime inicioAt;

    @NotNull(message = "A data de término é obrigatória.")
    @Column(name = "fim_at", nullable = false)
    private OffsetDateTime fimAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatusAgendamento status = StatusAgendamento.PENDENTE;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = OffsetDateTime.now();
        }
    }
}
