package projetosSpringcom.example.ClickSmile.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import projetosSpringcom.example.ClickSmile.repository.UsuarioRepository;
import projetosSpringcom.example.ClickSmile.security.TenantContext;
import projetosSpringcom.example.ClickSmile.security.TokenSenha;
import projetosSpringcom.example.ClickSmile.email.EmailService;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RecuperacaoSenhaService {

    private static final Duration VALIDADE = Duration.ofMinutes(30);
    /** Um pedido por e-mail a cada dois minutos, para ninguém lotar a caixa de outra pessoa. */
    private static final Duration INTERVALO = Duration.ofMinutes(2);
    private static final String LINK_INVALIDO = "Este link expirou ou já foi usado. Peça um novo.";

    private final UsuarioRepository usuarios;
    private final AuthService auth;
    private final EmailService email;
    private final TokenSenha tokens;
    private final String site;
    private final Map<String, Instant> pedidos = new ConcurrentHashMap<>();

    public RecuperacaoSenhaService(UsuarioRepository usuarios, AuthService auth, EmailService email, TokenSenha tokens,
                                   @Value("${app.site-url:https://click-smile.vercel.app}") String site) {
        this.usuarios = usuarios;
        this.auth = auth;
        this.email = email;
        this.tokens = tokens;
        this.site = site.replaceAll("/+$", "");
    }

    /** Nunca informa se o e-mail tem cadastro. */
    @Transactional(readOnly = true)
    public void pedir(String informado) {
        Conta conta = buscar(informado);
        if (conta == null || !liberado(conta.email())) return;
        String token = tokens.criar(conta.email(), conta.hash(), Instant.now().plus(VALIDADE));
        // O token vai depois do # para não ficar registrado em servidores no caminho.
        email.enviar(conta.email(), "Redefinir sua senha do ClickSmile", """
                Olá!

                Recebemos um pedido para criar uma nova senha no ClickSmile. Abra o link abaixo em até 30 minutos:

                %s/redefinir-senha#%s

                Se não foi você, ignore este e-mail. Sua senha continua a mesma.
                """.formatted(site, token));
    }

    @Transactional
    public void redefinir(String token, String nova) {
        Conta conta = tokens.email(token).map(this::buscar).orElse(null);
        if (conta == null || !tokens.valido(token, conta.hash(), Instant.now())) {
            throw new IllegalArgumentException(LINK_INVALIDO);
        }
        TenantContext.setTenantId(conta.tenantId());
        try {
            auth.redefinirSenha(conta.id(), nova);
        } finally {
            TenantContext.clear();
        }
    }

    private boolean liberado(String conta) {
        Instant agora = Instant.now();
        pedidos.values().removeIf(quando -> quando.plus(INTERVALO).isBefore(agora));
        return pedidos.putIfAbsent(conta.toLowerCase(Locale.ROOT), agora) == null;
    }

    private Conta buscar(String informado) {
        List<Object[]> linhas = usuarios.findAuthUserByEmailBypassingRls(informado.trim());
        if (linhas.isEmpty()) return null;
        Object[] l = linhas.get(0); // id, email, senha_hash, tenant_id, perfil, status
        return "ACTIVE".equals(String.valueOf(l[5]))
                ? new Conta(UUID.fromString(l[0].toString()), l[1].toString(), l[2].toString(), UUID.fromString(l[3].toString()))
                : null;
    }

    private record Conta(UUID id, String email, String hash, UUID tenantId) {}
}
