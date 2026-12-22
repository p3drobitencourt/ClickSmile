package projetosSpringcom.example.ClickSmile.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ExecutorChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import projetosSpringcom.example.ClickSmile.security.TenantContext;

import java.security.Principal;
import java.util.UUID;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final JwtDecoder jwtDecoder;

    @Value("${app.cors.allowed-origins:https://click-smile.vercel.app,http://localhost:4200}")
    private String allowedOrigins;

    public WebSocketConfig(@Lazy JwtDecoder jwtDecoder) {
        this.jwtDecoder = jwtDecoder;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws-clicksmile")
            .setAllowedOriginPatterns(allowedOrigins.split(","))
            .withSockJS();
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(new AutenticacaoStompInterceptor());
    }

    /**
     * O handshake é público (o navegador não envia Authorization em WebSocket); a autenticação
     * acontece no CONNECT e vale para toda a sessão.
     */
    class AutenticacaoStompInterceptor implements ExecutorChannelInterceptor {

        @Override
        public Message<?> preSend(Message<?> message, MessageChannel channel) {
            StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
            if (accessor == null || accessor.getCommand() == null) {
                return message; // heartbeat
            }

            StompCommand comando = accessor.getCommand();
            if (comando == StompCommand.CONNECT || comando == StompCommand.STOMP) {
                autenticar(accessor);
            } else if (comando == StompCommand.SUBSCRIBE || comando == StompCommand.SEND) {
                if (accessor.getUser() == null) {
                    throw new IllegalArgumentException("Conexão não autenticada.");
                }
                String prefixo = comando == StompCommand.SUBSCRIBE ? "/user/queue/" : "/app/";
                String destino = accessor.getDestination();
                if (destino == null || !destino.startsWith(prefixo)) {
                    throw new IllegalArgumentException("Destino não permitido.");
                }
            }
            aplicarTenant(message);
            return message;
        }

        @Override
        public void afterSendCompletion(Message<?> message, MessageChannel channel, boolean sent, Exception ex) {
            TenantContext.clear();
        }

        /** A mensagem é processada em outra thread: o tenant precisa ser definido nela também. */
        @Override
        public Message<?> beforeHandle(Message<?> message, MessageChannel channel, MessageHandler handler) {
            aplicarTenant(message);
            return message;
        }

        @Override
        public void afterMessageHandled(Message<?> message, MessageChannel channel, MessageHandler handler, Exception ex) {
            TenantContext.clear();
        }

        private void autenticar(StompHeaderAccessor accessor) {
            String header = accessor.getFirstNativeHeader("Authorization");
            if (header == null || !header.startsWith("Bearer ")) {
                throw new IllegalArgumentException("Token ausente.");
            }
            Jwt jwt;
            try {
                jwt = jwtDecoder.decode(header.substring(7));
            } catch (Exception e) {
                throw new IllegalArgumentException("Token inválido.");
            }
            accessor.setUser(new StompPrincipal(jwt.getSubject()));
            if (accessor.getSessionAttributes() != null) {
                accessor.getSessionAttributes().put("tenantId", jwt.getClaimAsString("tenantId"));
            }
        }

        private void aplicarTenant(Message<?> message) {
            var atributos = org.springframework.messaging.simp.SimpMessageHeaderAccessor.getSessionAttributes(message.getHeaders());
            Object tenantId = atributos != null ? atributos.get("tenantId") : null;
            if (tenantId != null) {
                TenantContext.setTenantId(UUID.fromString(tenantId.toString()));
            }
        }
    }

    record StompPrincipal(String name) implements Principal {
        @Override
        public String getName() {
            return name;
        }
    }
}
