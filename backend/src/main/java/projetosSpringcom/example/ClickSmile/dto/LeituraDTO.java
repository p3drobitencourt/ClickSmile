package projetosSpringcom.example.ClickSmile.dto;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Aviso de que o outro participante leu a conversa até "lidaEm". */
public record LeituraDTO(String roomId, UUID remetenteId, OffsetDateTime lidaEm) {}
