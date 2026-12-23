<img src="docs/imagens/capa.jpg" width="100%" alt="ClickSmile, agenda para dentistas. Quatro portas numa parede vermelha, só uma aberta: cada clínica só abre a própria porta.">

# ClickSmile

[![CI](https://github.com/p3drobitencourt/ClickSmile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/p3drobitencourt/ClickSmile/actions/workflows/ci.yml)

**[Abrir a demonstração](https://click-smile.vercel.app)** · [Decisões técnicas](#decisões-técnicas) · [Como rodar os testes](#testes) · [Limitações](#estado-atual-e-limitações)

Sistema web de agendamento para clínicas odontológicas. Várias clínicas usam a mesma aplicação, e cada uma acessa apenas os próprios dados. O paciente encontra dentistas no mapa, conversa pelo chat e escolhe um horário livre.

Para explorar a demonstração, crie uma conta de teste em *Criar conta*, com dados fictícios. O back-end usa um plano gratuito, e o primeiro acesso pode demorar.

## Tecnologias

| Camada | O que usa |
|---|---|
| Back-end | Java 21, Spring Boot 3.5, Spring Data JPA, Spring Security, WebSocket (STOMP), AOP, Gradle |
| Banco | PostgreSQL, com 23 migrations Flyway |
| Front-end | Angular 21, TypeScript, RxJS, Tailwind CSS, Leaflet |
| Testes | JUnit 5, Mockito, Testcontainers, Playwright |
| Entrega | Docker Compose, GitHub Actions, Vercel (front-end) e Render (back-end) |

## Arquitetura

```mermaid
flowchart LR
    A[Angular] -->|REST com JWT| B[Spring Boot]
    A <-->|STOMP| B
    B --> C[TenantFilter<br/>lê a clínica no token]
    C --> D[TenantAspect<br/>ativa o isolamento]
    D --> E[Services e<br/>repositórios JPA]
    E --> F[(PostgreSQL<br/>Row Level Security)]
```

## Decisões técnicas

### 1. Isolamento entre clínicas em duas camadas
A clínica vem no token. Um aspecto ativa, antes de cada acesso, um filtro do Hibernate e a variável `app.tenant_id`, usada pelas políticas de Row Level Security. Se uma consulta escapar do filtro da aplicação, o banco ainda recusa os dados de outra clínica.

Código: [`TenantAspect`](backend/src/main/java/projetosSpringcom/example/ClickSmile/security/TenantAspect.java) e [`V11__enable_rls_policies.sql`](backend/src/main/resources/db/migration/V11__enable_rls_policies.sql)

### 2. Conflito de horário
O lock pessimista protege um agendamento que já existe, mas não impede dois pedidos simultâneos para um horário ainda vazio. Por isso o schema também tem uma restrição de exclusão, que recusa períodos sobrepostos do mesmo dentista. A API responde HTTP 409.

Código: [`AgendamentoRepository`](backend/src/main/java/projetosSpringcom/example/ClickSmile/repository/AgendamentoRepository.java) e [`V1__clicksmile_mvp.sql`](backend/src/main/resources/db/migration/V1__clicksmile_mvp.sql)

### 3. Autenticação
O token de acesso é um JWT de 15 minutos. O refresh token fica em cookie HttpOnly, é guardado no banco apenas como hash e é trocado no máximo uma vez por dia. Trocar a cada uso derrubava a sessão de quem recarregava a página antes de a resposta chegar. Sair, trocar a senha ou entrar em outro aparelho encerra a sessão na hora.

Código: [`RefreshTokenService`](backend/src/main/java/projetosSpringcom/example/ClickSmile/security/RefreshTokenService.java)

## Testes

Precisa de JDK 21. Na pasta `backend`:

```bash
./gradlew test             # suíte padrão, sem Docker
./gradlew integrationTest  # PostgreSQL com Testcontainers, precisa de Docker
```

A cada push na `main`, o GitHub Actions compila o projeto, roda a suíte padrão do back-end e testa o sistema no navegador com Playwright.

## Estado atual e limitações

- Projeto de estudo e portfólio.
- Os testes de integração (`*IT`) ainda não rodam no CI, e parte deles falha. A correção está nos PRs [#5](https://github.com/p3drobitencourt/ClickSmile/pull/5) e [#6](https://github.com/p3drobitencourt/ClickSmile/pull/6).
- A demonstração não tem usuário público: é preciso criar uma conta.

## Autoria

Desenvolvido por [Pedro Bitencourt](https://www.linkedin.com/in/-pedrobitencourt/), com apoio de agentes de IA na escrita do código, na revisão e nos testes. Os commits mais recentes registram essa coautoria.
