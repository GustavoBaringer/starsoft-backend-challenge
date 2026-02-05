# ADR 006 - Fase 6: Documentação e Testes

## Status
Aceito

## Contexto
Documentar a API, garantir qualidade com testes e README para execução e avaliação.

## Decisão
- **Swagger/OpenAPI** em **/api-docs** com tags por domínio (sessions, reservations, availability).
- Descrições e retornos nos controllers; **Idempotency-Key** documentado como header obrigatório.
- **Testes unitários** para services (SessionService, ReservationService) com mocks de repositórios e dependências externas.
- **Testes e2e** opcionais com supertest; podem exigir infra (DB, Redis, RabbitMQ) ou ser desabilitados em CI sem infra.
- **README** com visão geral, tecnologias, como executar, estratégias de concorrência, endpoints e decisões.
- **ADRs** em **/docs** para cada fase do plano.

## Consequências
- API autodocumentada e fácil de testar manualmente.
- Cobertura de regras de negócio nos testes unitários.
- Avaliadores conseguem subir e testar o sistema com um comando.
