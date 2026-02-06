# Cinema Tickets API

Sistema de gerenciamento de ingressos de cinema com reserva temporária (30s), confirmação de pagamento e proteção contra concorrência (múltiplos usuários/instâncias).

## Visão Geral

API REST em NestJS que permite criar sessões de cinema, definir assentos (mínimo 16), reservar assentos com validade de 30 segundos e confirmar pagamento convertendo reserva em venda. Garante que nenhum assento seja vendido duas vezes mesmo sob concorrência, usando Redis para lock distribuído e idempotência.

## Tecnologias Escolhidas

| Componente       | Escolha    | Motivo                                                                  |
| ---------------- | ---------- | ----------------------------------------------------------------------- |
| Framework        | NestJS     | Requisito do desafio; DI, módulos, integração com TypeORM e mensageria. |
| Banco relacional | PostgreSQL | ACID, row-level locking, amplamente usado em cenários de concorrência.  |
| Mensageria       | RabbitMQ   | Simples de operar no Docker; exchanges tópicas para eventos.            |
| Cache / lock     | Redis      | Lock distribuído entre instâncias; armazenamento de idempotency.        |

## Como Executar

### Pré-requisitos

- Docker e Docker Compose
- (Opcional) Node.js 20+ e npm para desenvolvimento local

### Subir o ambiente (um comando)

```bash
docker-compose up
```

Isso sobe: aplicação (porta 3000), PostgreSQL (5432), Redis (6379), RabbitMQ (5672 e management 15672). A API fica em `http://localhost:3000`. A documentação Swagger em **http://localhost:3000/api-docs**.

### Popular dados iniciais

1. Criar uma sessão:

```bash
curl -X POST http://localhost:3000/sessions \
  -H "Content-Type: application/json" \
  -d '{"movieName":"Filme X - 19:00","roomName":"Sala 1","startsAt":"2026-12-01T19:00:00.000Z","ticketPriceCents":2500}'
```

2. Anote o `id` da sessão retornado e defina os assentos (mínimo 16):

```bash
curl -X POST http://localhost:3000/sessions/{SESSION_ID}/seats \
  -H "Content-Type: application/json" \
  -d '{"seatLabels":["A1","A2","A3","A4","B1","B2","B3","B4","C1","C2","C3","C4","D1","D2","D3","D4"]}'
```

### Executar testes

- **Testes unitários** (sem infra):

```bash
npm install
npm run test
```

- **Testes e2e** exigem PostgreSQL, Redis e RabbitMQ (por exemplo, `docker-compose up -d postgres redis rabbitmq` em outro terminal) e depois:

```bash
npm run test:e2e
```

## Estratégias Implementadas

### Race condition (dois usuários no mesmo assento)

- Lock distribuído no **Redis** por assento: chave `lock:seat:{sessionId}:{seatId}`.
- Antes de criar a reserva, o serviço adquire locks para **todos** os assentos solicitados, em **ordem crescente de ID**, para evitar deadlock. Quem conseguir o lock primeiro conclui a reserva; o outro recebe 409 (conflito).

### Coordenação entre múltiplas instâncias

- Redis é a única fonte de verdade para locks; todas as instâncias usam as mesmas chaves.
- Banco de dados com transações e checagem de disponibilidade (reservas ativas + vendas) dentro do bloco protegido pelo lock.

### Deadlock (A reserva 1 e 3, B reserva 3 e 1)

- **Ordenação estrita**: sempre solicitar locks na ordem dos IDs dos assentos (ex.: 1, 3). Assim ambos os clientes competem na mesma ordem e não formam ciclo de espera.

### Idempotência

- Header **Idempotency-Key** obrigatório em reserva e confirmação de pagamento.
- Resposta armazenada em Redis com TTL; requisição repetida com a mesma chave retorna a mesma resposta sem reprocessar.

### Expiração em 30 segundos

- Job **cron** a cada 5 segundos busca reservas com status ACTIVE e `expires_at < now()`, marca como EXPIRED e publica evento `reservation.expired` no RabbitMQ.

## Endpoints da API

| Método | Endpoint                          | Descrição                                                    |
| ------ | --------------------------------- | ------------------------------------------------------------ |
| GET    | /                                 | Health check                                                 |
| POST   | /sessions                         | Criar sessão (filme, sala, horário, preço)                   |
| POST   | /sessions/:id/seats               | Definir assentos (mín. 16)                                   |
| GET    | /sessions/:id                     | Buscar sessão                                                |
| POST   | /reservations                     | Reservar assentos (header **Idempotency-Key** obrigatório)   |
| POST   | /reservations/:id/confirm-payment | Confirmar pagamento (header **Idempotency-Key** obrigatório) |
| GET    | /sessions/:id/availability        | Disponibilidade de assentos (available, reserved, sold)      |
| GET    | /users/:userIdentifier/purchases  | Histórico de compras do usuário                              |

Exemplos de uso estão no Swagger: **http://localhost:3000/api-docs**.

## Decisões Técnicas

- **TypeORM** com entidades explícitas e `synchronize` em desenvolvimento para agilizar o desafio; em produção seriam usadas migrations.
- **Expiração por cron** em vez de fila com delay (ex.: plugin RabbitMQ) para não depender de plugins e manter comportamento previsível em múltiplas instâncias.
- **Identificação do usuário** por campo `userIdentifier` (ex.: email) no body/header, sem camada de autenticação completa no escopo do desafio.

## Limitações Conhecidas

- Testes e2e dependem de infra (DB, Redis, RabbitMQ) rodando.
- Rate limiting e DLQ/retry com backoff são diferenciais não implementados no núcleo.

## Melhorias Futuras

- Migrations TypeORM em produção (desligar `synchronize`).
- Dead Letter Queue e retry com backoff exponencial no RabbitMQ.
- Rate limiting por IP/usuário.
- Testes de carga/concorrência (múltiplos usuários no mesmo assento).
- Autenticação (JWT) e autorização por recurso.

## Exemplo de fluxo para testar

Com a API rodando (`docker-compose up`):

1. **Criar sessão** "Filme X - 19:00":

   ```bash
   curl -s -X POST http://localhost:3000/sessions -H "Content-Type: application/json" \
     -d '{"movieName":"Filme X - 19:00","roomName":"Sala 1","startsAt":"2026-12-01T19:00:00.000Z","ticketPriceCents":2500}' | jq
   ```

   Anote o `id` retornado (ex.: `SESSION_ID`).

2. **Criar sala com 16 assentos** a R$ 25,00 (2500 centavos já definidos na sessão):

   ```bash
   curl -s -X POST http://localhost:3000/sessions/SESSION_ID/seats -H "Content-Type: application/json" \
     -d '{"seatLabels":["A1","A2","A3","A4","B1","B2","B3","B4","C1","C2","C3","C4","D1","D2","D3","D4"]}' | jq
   ```

3. **Consultar disponibilidade** (todos disponíveis):

   ```bash
   curl -s http://localhost:3000/sessions/SESSION_ID/availability | jq
   ```

4. **Simular 2 usuários reservando o mesmo assento** (ex.: assento ID 1). Em dois terminais, execute ao mesmo tempo:

   ```bash
   curl -s -X POST http://localhost:3000/reservations -H "Content-Type: application/json" -H "Idempotency-Key: user1-$(date +%s)" \
     -d '{"sessionId":"SESSION_ID","userIdentifier":"user1@test.com","sessionSeatIds":[1]}' | jq
   ```

   ```bash
   curl -s -X POST http://localhost:3000/reservations -H "Content-Type: application/json" -H "Idempotency-Key: user2-$(date +%s)" \
     -d '{"sessionId":"SESSION_ID","userIdentifier":"user2@test.com","sessionSeatIds":[1]}' | jq
   ```

   Apenas uma das requisições retorna 201 com `id` e `expiresAt`; a outra retorna 409 (Conflito).

5. **Confirmar pagamento** da reserva que obteve sucesso (use o `id` da reserva):

   ```bash
   curl -s -X POST http://localhost:3000/reservations/RESERVATION_ID/confirm-payment -H "Idempotency-Key: pay-$(date +%s)" | jq
   ```

   Resposta: `saleId` e `totalCents`.

6. **Histórico do usuário** (use o email do usuário que obteve sucesso no passo 4; `%40` = `@` codificado):
   ```bash
   curl -s "http://localhost:3000/users/user1%40test.com/purchases" | jq
   ```

Substitua `SESSION_ID` e `RESERVATION_ID` pelos valores retornados nos passos anteriores.

## Documentação das Fases (ADRs)

- [ADR 001 - Fase 1: Ambiente e Base](docs/ADR-001-fase-1-ambiente-e-base.md)
- [ADR 002 - Fase 2: Domínio e Persistência](docs/ADR-002-fase-2-dominio-e-persistencia.md)
- [ADR 003 - Fase 3: Concorrência e Reserva](docs/ADR-003-fase-3-concorrencia-e-reserva.md)
- [ADR 004 - Fase 4: Pagamento e Mensageria](docs/ADR-004-fase-4-pagamento-e-mensageria.md)
- [ADR 005 - Fase 5: Expiração de Reservas](docs/ADR-005-fase-5-expiracao-de-reservas.md)
- [ADR 006 - Fase 6: Documentação e Testes](docs/ADR-006-fase-6-documentacao-e-testes.md)
