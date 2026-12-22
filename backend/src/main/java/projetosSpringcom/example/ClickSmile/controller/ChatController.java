package projetosSpringcom.example.ClickSmile.controller;

import projetosSpringcom.example.ClickSmile.dto.MensagemDTO;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import projetosSpringcom.example.ClickSmile.domain.SessaoChatStatus;
import projetosSpringcom.example.ClickSmile.dto.ChatInviteRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.ChatMessageDTO;
import projetosSpringcom.example.ClickSmile.dto.ChatMessageRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatDetalheDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatRequestDTO;
import projetosSpringcom.example.ClickSmile.dto.SessaoChatResponseDTO;
import projetosSpringcom.example.ClickSmile.security.Ator;
import projetosSpringcom.example.ClickSmile.service.ChatService;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
public class ChatController {

    private final SimpMessagingTemplate messagingTemplate;
    private final ChatService chatService;

    public ChatController(SimpMessagingTemplate messagingTemplate, ChatService chatService) {
        this.messagingTemplate = messagingTemplate;
        this.chatService = chatService;
    }

    /** O remetente é sempre o usuário autenticado na conexão, nunca o informado no corpo. */
    @MessageMapping("/chat.send")
    public void send(@Valid ChatMessageRequestDTO request, Principal principal) {
        entregar(chatService.processAndSaveMessage(request, UUID.fromString(principal.getName())));
    }

    @MessageMapping("/chat.invite")
    public void invite(@Valid ChatInviteRequestDTO request, Principal principal) {
        entregar(chatService.processAndSaveInvite(request, UUID.fromString(principal.getName())));
    }

    @GetMapping("/api/mensagens/historico/{roomId}")
    public List<ChatMessageDTO> getHistorico(@PathVariable UUID roomId) {
        return chatService.getHistorico(roomId, Ator.atual().id());
    }

    @PostMapping("/api/chat/iniciar")
    public SessaoChatResponseDTO iniciarSessao(@Valid @RequestBody SessaoChatRequestDTO request) {
        SessaoChatResponseDTO response = chatService.iniciarSessao(request, Ator.atual());
        if (response.status() == SessaoChatStatus.PENDING) {
            enviar(response.dentistaId(), "/queue/solicitacoes", response);
        }
        return response;
    }

    /** Envio com resposta: a tela sabe se a mensagem foi gravada, mesmo com o tempo real fora do ar. */
    @PostMapping("/api/chat/sessao/{roomId}/mensagens")
    @ResponseStatus(HttpStatus.CREATED)
    public ChatMessageDTO enviarMensagem(@PathVariable UUID roomId, @Valid @RequestBody MensagemDTO corpo) {
        ChatMessageDTO mensagem = chatService.processAndSaveMessage(
                new ChatMessageRequestDTO(roomId.toString(), corpo.message()), Ator.atual().id());
        entregar(mensagem);
        return mensagem;
    }

    @PostMapping("/api/chat/sessao/{roomId}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarLida(@PathVariable UUID roomId) {
        chatService.marcarLida(roomId, Ator.atual().id())
                .ifPresent(leitura -> enviar(leitura.remetenteId(), "/queue/leituras", leitura));
    }

    @GetMapping("/api/chat/sessoes")
    public List<SessaoChatDetalheDTO> getSessoes() {
        return chatService.getSessoesPorUsuario(Ator.atual().id());
    }

    @PostMapping("/api/chat/sessao/{roomId}/aceitar")
    public SessaoChatResponseDTO aceitarSessao(@PathVariable UUID roomId) {
        ChatService.AceitarSessaoResult result = chatService.aceitarSessao(roomId, Ator.atual());
        SessaoChatResponseDTO sessao = result.sessaoInfo();

        enviar(sessao.clienteId(), "/queue/status", sessao);
        enviar(sessao.dentistaId(), "/queue/status", sessao);
        if (result.systemMessage() != null) {
            entregar(result.systemMessage());
        }
        if (result.agendamento()) {
            avisarAgenda(sessao.clienteId(), sessao.dentistaId());
        }
        return sessao;
    }

    @PostMapping("/api/chat/sessao/{roomId}/agendar")
    @ResponseStatus(HttpStatus.CREATED)
    public void agendarConvite(@PathVariable UUID roomId, @RequestBody Map<String, String> payload) {
        ChatMessageDTO mensagem = chatService.agendarConvite(roomId, payload.get("dataHora"), Ator.atual());
        entregar(mensagem);
        avisarAgenda(mensagem.senderId(), mensagem.recipientId());
    }

    private void entregar(ChatMessageDTO mensagem) {
        enviar(mensagem.recipientId(), "/queue/mensagens", mensagem);
        enviar(mensagem.senderId(), "/queue/mensagens", mensagem);
    }

    private void avisarAgenda(UUID... usuarios) {
        for (UUID usuario : usuarios) {
            enviar(usuario, "/queue/agendamentos", Map.of("action", "FORCE_REFRESH"));
        }
    }

    private void enviar(UUID usuario, String fila, Object corpo) {
        messagingTemplate.convertAndSendToUser(usuario.toString(), fila, corpo);
    }
}
