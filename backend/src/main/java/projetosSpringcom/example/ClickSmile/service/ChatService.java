package projetosSpringcom.example.ClickSmile.service;

import projetosSpringcom.example.ClickSmile.dto.LeituraDTO;
import projetosSpringcom.example.ClickSmile.domain.PacienteUsuario;
import projetosSpringcom.example.ClickSmile.domain.Dentista;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import projetosSpringcom.example.ClickSmile.domain.Mensagem;
import projetosSpringcom.example.ClickSmile.domain.Perfil;
import projetosSpringcom.example.ClickSmile.domain.SessaoChat;
import projetosSpringcom.example.ClickSmile.domain.SessaoChatStatus;
import projetosSpringcom.example.ClickSmile.domain.Usuario;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.AgendamentoResponseDTO;
import projetosSpringcom.example.ClickSmile.dto.ChatInviteRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.ChatMessageDTO;
import projetosSpringcom.example.ClickSmile.dto.ChatMessageRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatDetalheDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatResponseDTO;
import projetosSpringcom.example.ClickSmile.repository.MensagemRepository;
import projetosSpringcom.example.ClickSmile.repository.SessaoChatRepository;
import projetosSpringcom.example.ClickSmile.repository.UsuarioRepository;
import projetosSpringcom.example.ClickSmile.security.Ator;

import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class ChatService {

    private static final String SISTEMA = "[SYSTEM] ";
    private static final String CONVITE = "[INVITE]";
    private static final ZoneId ZONA = ZoneId.of("America/Sao_Paulo");
    private static final DateTimeFormatter DATA_HORA = DateTimeFormatter.ofPattern("dd/MM/yyyy 'às' HH:mm");

    private final MensagemRepository mensagemRepository;
    private final SessaoChatRepository sessaoChatRepository;
    private final AgendamentoService agendamentoService;
    private final UsuarioRepository usuarioRepository;

    public ChatService(MensagemRepository mensagemRepository, SessaoChatRepository sessaoChatRepository, AgendamentoService agendamentoService, UsuarioRepository usuarioRepository) {
        this.mensagemRepository = mensagemRepository;
        this.sessaoChatRepository = sessaoChatRepository;
        this.agendamentoService = agendamentoService;
        this.usuarioRepository = usuarioRepository;
    }

    @Transactional
    public ChatMessageDTO processAndSaveMessage(ChatMessageRequestDTO request, UUID remetenteId) {
        // O paciente pode explicar o motivo do contato antes do aceite; o dentista responde depois de aceitar.
        SessaoChat sessao = sessaoDoParticipante(UUID.fromString(request.roomId()), remetenteId);
        boolean aguardando = sessao.getStatus() == SessaoChatStatus.PENDING && sessao.getClienteId().equals(remetenteId);
        if (sessao.getStatus() != SessaoChatStatus.ACTIVE && !aguardando) {
            throw new IllegalStateException("A conversa ainda não foi aceita.");
        }
        String texto = request.message().trim();
        // Prefixos reservados: sem isso, um usuário poderia forjar aviso do sistema ou convite.
        if (texto.startsWith(SISTEMA.trim()) || texto.startsWith(CONVITE)) {
            throw new IllegalArgumentException("Mensagem inválida.");
        }
        return salvar(sessao, remetenteId, nomeDe(remetenteId), texto);
    }

    @Transactional
    public ChatMessageDTO processAndSaveInvite(ChatInviteRequestDTO request, UUID remetenteId) {
        SessaoChat sessao = sessaoAtiva(UUID.fromString(request.roomId()), remetenteId);
        if (!sessao.getDentistaId().equals(remetenteId)) {
            Ator.negar();
        }
        String corpo = CONVITE + "{\"dataHora\":\"" + request.dataHora().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) + "\"}";
        return salvar(sessao, remetenteId, nomeDe(remetenteId), corpo);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageDTO> getHistorico(UUID roomId, UUID userId) {
        SessaoChat sessao = sessaoDoParticipante(roomId, userId);
        return mensagemRepository.findByRoomIdOrderBySentAtAsc(sessao.getId().toString()).stream()
                .map(ChatService::toDto)
                .toList();
    }

    @Transactional
    public SessaoChatResponseDTO iniciarSessao(SessaoChatRequestDTO request, Ator ator) {
        if (!ator.id().equals(request.clienteId()) && !ator.id().equals(request.dentistaId())) {
            Ator.negar();
        }
        exigirPerfil(request.clienteId(), Perfil.PACIENTE, "Paciente não encontrado.");
        exigirPerfil(request.dentistaId(), Perfil.DENTISTA, "Dentista não encontrado nesta clínica.");

        Optional<SessaoChat> existente = sessaoChatRepository.findByClienteIdAndDentistaId(request.clienteId(), request.dentistaId());
        if (existente.isPresent()) {
            return toDto(existente.get());
        }
        SessaoChat nova = new SessaoChat();
        nova.setClienteId(request.clienteId());
        nova.setDentistaId(request.dentistaId());
        // Quando é o próprio dentista que chama o paciente, não há o que aceitar.
        nova.setStatus(ator.id().equals(request.dentistaId()) ? SessaoChatStatus.ACTIVE : SessaoChatStatus.PENDING);
        try {
            return toDto(sessaoChatRepository.saveAndFlush(nova));
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException("A conversa já está sendo criada. Tente novamente.", e);
        }
    }

    public record AceitarSessaoResult(SessaoChatResponseDTO sessaoInfo, ChatMessageDTO systemMessage, boolean agendamento) {}

    @Transactional
    public AceitarSessaoResult aceitarSessao(UUID roomId, Ator ator) {
        SessaoChat sessao = sessaoDoParticipante(roomId, ator.id());
        if (!sessao.getDentistaId().equals(ator.id())) {
            Ator.negar();
        }
        if (sessao.getStatus() == SessaoChatStatus.ACTIVE) {
            return new AceitarSessaoResult(toDto(sessao), null, false);
        }
        sessao.setStatus(SessaoChatStatus.ACTIVE);
        sessaoChatRepository.save(sessao);

        Optional<AgendamentoResponseDTO> avaliacao =
                agendamentoService.agendarAvaliacaoInicial(sessao.getClienteId(), sessao.getDentistaId());
        String texto = avaliacao
                .map(a -> "Conversa iniciada. Avaliação inicial reservada para " + formatar(a.inicioAt()) + ".")
                .orElse("Conversa iniciada.");
        return new AceitarSessaoResult(toDto(sessao),
                salvar(sessao, sessao.getDentistaId(), "Sistema", SISTEMA + texto), avaliacao.isPresent());
    }

    @Transactional
    public ChatMessageDTO agendarConvite(UUID roomId, String dataHoraStr, Ator ator) {
        SessaoChat sessao = sessaoAtiva(roomId, ator.id());
        if (!sessao.getClienteId().equals(ator.id())) {
            Ator.negar();
        }
        OffsetDateTime dataHora;
        try {
            dataHora = OffsetDateTime.parse(String.valueOf(dataHoraStr));
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Data e hora inválidas.");
        }
        agendamentoService.criar(new AgendamentoRequestDTO(sessao.getClienteId(), sessao.getDentistaId(), dataHora));
        return salvar(sessao, ator.id(), "Sistema", SISTEMA + "Agendamento confirmado para " + formatar(dataHora) + ".");
    }

    @Transactional(readOnly = true)
    public List<SessaoChatDetalheDTO> getSessoesPorUsuario(UUID userId) {
        List<SessaoChat> sessoes = sessaoChatRepository.findByParticipanteId(userId);
        List<UUID> ids = sessoes.stream().flatMap(s -> Stream.of(s.getClienteId(), s.getDentistaId())).distinct().toList();
        Map<UUID, Usuario> usuarios = usuarioRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        List<String> salas = sessoes.stream().map(s -> s.getId().toString()).toList();
        Map<String, Mensagem> ultimas = salas.isEmpty() ? Map.of() : mensagemRepository.findUltimas(salas).stream()
                .collect(Collectors.toMap(Mensagem::getRoomId, Function.identity(), (a, b) -> b));
        Map<String, Long> naoLidas = mensagemRepository.contarNaoLidas(userId).stream()
                .collect(Collectors.toMap(l -> (String) l[0], l -> (Long) l[1]));
        return sessoes.stream()
                .map(s -> new SessaoChatDetalheDTO(
                        s.getId(),
                        s.getClienteId(), nomeOu(usuarios.get(s.getClienteId()), "Paciente"),
                        s.getDentistaId(), nomeOu(usuarios.get(s.getDentistaId()), "Dentista"),
                        s.getStatus(),
                        telefoneDe(usuarios.get(s.getClienteId().equals(userId) ? s.getDentistaId() : s.getClienteId())),
                        Optional.ofNullable(ultimas.get(s.getId().toString())).map(Mensagem::getContent).orElse(null),
                        Optional.ofNullable(ultimas.get(s.getId().toString())).map(Mensagem::getSentAt).orElse(null),
                        naoLidas.getOrDefault(s.getId().toString(), 0L)))
                .toList();
    }

    /** Marca como lidas as mensagens recebidas nesta conversa. Vazio quando não havia nada novo. */
    @Transactional
    public Optional<LeituraDTO> marcarLida(UUID roomId, UUID userId) {
        SessaoChat sessao = sessaoDoParticipante(roomId, userId);
        OffsetDateTime agora = OffsetDateTime.now();
        if (mensagemRepository.marcarLidas(roomId.toString(), userId, agora) == 0) {
            return Optional.empty();
        }
        UUID remetente = sessao.getClienteId().equals(userId) ? sessao.getDentistaId() : sessao.getClienteId();
        return Optional.of(new LeituraDTO(roomId.toString(), remetente, agora));
    }

    private static String telefoneDe(Usuario usuario) {
        if (usuario instanceof Dentista d) return d.getTelefone();
        return usuario instanceof PacienteUsuario p ? p.getTelefone() : null;
    }

    private SessaoChat sessaoDoParticipante(UUID roomId, UUID userId) {
        SessaoChat sessao = sessaoChatRepository.findById(roomId)
                .orElseThrow(() -> new IllegalArgumentException("Conversa não encontrada."));
        if (!sessao.getClienteId().equals(userId) && !sessao.getDentistaId().equals(userId)) {
            Ator.negar();
        }
        return sessao;
    }

    private SessaoChat sessaoAtiva(UUID roomId, UUID userId) {
        SessaoChat sessao = sessaoDoParticipante(roomId, userId);
        if (sessao.getStatus() != SessaoChatStatus.ACTIVE) {
            throw new IllegalStateException("A conversa ainda não foi aceita.");
        }
        return sessao;
    }

    private void exigirPerfil(UUID usuarioId, Perfil perfil, String mensagem) {
        usuarioRepository.findById(usuarioId)
                .filter(u -> u.getPerfil() == perfil)
                .orElseThrow(() -> new IllegalArgumentException(mensagem));
    }

    private String nomeDe(UUID usuarioId) {
        return nomeOu(usuarioRepository.findById(usuarioId).orElse(null), "Usuário");
    }

    private static String nomeOu(Usuario usuario, String padrao) {
        return usuario != null ? usuario.getNome() : padrao;
    }

    private static String formatar(OffsetDateTime dataHora) {
        return dataHora.atZoneSameInstant(ZONA).format(DATA_HORA);
    }

    private ChatMessageDTO salvar(SessaoChat sessao, UUID remetenteId, String remetenteNome, String conteudo) {
        Mensagem msg = new Mensagem();
        msg.setRoomId(sessao.getId().toString());
        msg.setSenderId(remetenteId);
        msg.setSenderName(remetenteNome);
        msg.setRecipientId(remetenteId.equals(sessao.getClienteId()) ? sessao.getDentistaId() : sessao.getClienteId());
        msg.setContent(conteudo);
        msg.setSentAt(OffsetDateTime.now());
        return toDto(mensagemRepository.save(msg));
    }

    private static ChatMessageDTO toDto(Mensagem m) {
        return new ChatMessageDTO(m.getId(), m.getRoomId(), m.getSenderId(), m.getSenderName(), m.getRecipientId(), m.getContent(), m.getSentAt(), m.getLidaEm());
    }

    private static SessaoChatResponseDTO toDto(SessaoChat s) {
        return new SessaoChatResponseDTO(s.getId(), s.getClienteId(), s.getDentistaId(), s.getStatus());
    }
}
