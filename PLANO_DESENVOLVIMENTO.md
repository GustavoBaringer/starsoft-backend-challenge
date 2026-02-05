# Plano de Desenvolvimento e Implementação — Sistema de Ingressos de Cinema

## 1. Visão geral da solução

Sistema de venda de ingressos para rede de cinemas com foco em **concorrência segura**, **reservas temporárias** (30s) e **processamento assíncrono**. Garantias principais: nenhum assento vendido duas vezes, coordenação entre múltiplas instâncias e liberação automática de reservas expiradas.

---

## 2. Escolha de tecnologias

| Componente            | Escolha    | Justificativa                                                                                                                                         |
| --------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Framework**         | NestJS     | Requisito do desafio; injeção de dependência, módulos e integração nativa com mensageria e cache.                                                     |
| **Banco relacional**  | PostgreSQL | ACID forte, suporte a row-level locking e constraints, amplamente usado em cenários de alta concorrência.                                             |
| **Mensageria**        | RabbitMQ   | Mais simples de operar em Docker que Kafka para o escopo; exchanges/filas adequadas para eventos (reserva criada, pago, expirada); fácil DLQ e retry. |
| **Cache distribuído** | Redis      | Lock distribuído (Redlock ou single-instance lock) para coordenar reservas entre instâncias; opcionalmente cache de disponibilidade por sessão.       |

Alternativa válida: Kafka se o foco fosse alto throughput e replay; para o desafio, RabbitMQ atende e reduz complexidade operacional.

---

## 3. Arquitetura

### 3.1 Camadas (alinhado às suas regras)

- **Controller**: apenas HTTP, validação de entrada (DTOs), delega para Service, documentação Swagger.
- **Service**: orquestração, regras de negócio, chamada a Repository e MessagePublisher, sem acesso direto a DB.
- **Repository**: acesso a dados via **model** (TypeORM/Prisma); queries pelo model, uso de DB apenas se estritamente necessário.
- **MessagePublisher / Consumers**: publicar e consumir eventos de forma desacoplada.

Padrão: Controller → Service → Repository (e Service → MessagePublisher).

### 3.2 Módulos NestJS sugeridos

- `ConfigModule` — variáveis de ambiente
- `SessionModule` — sessões, salas, assentos (gestão)
- `ReservationModule` — reserva, confirmação de pagamento, consultas
- `MessageModule` — abstração RabbitMQ (publish/consume)
- `CacheModule` — abstração Redis (lock + opcional cache)
- `LoggerModule` — logging estruturado (DEBUG, INFO, WARN, ERROR)

Cada módulo com seus Services, Repositories e DTOs.

### 3.3 Fluxo de dados (resumo)

- **Reserva**: Controller → ReservationService → (Redis lock por sessão ou por assentos) → SessionRepository/ReservationRepository → publicar `reservation.created` → retornar ID e expiresAt.
- **Pagamento**: Controller → ReservationService → validar reserva ativa → transação: reserva → venda, liberar assentos da reserva → publicar `payment.confirmed` → retornar sucesso.
- **Expiração**: Consumer escutando `reservation.created` agenda job em 30s OU consumer de TTL/evento; ao expirar, libera assentos e publica `reservation.expired` / `seat.released`.

---

## 4. Estratégias de concorrência e consistência

### 4.1 Garantir que nenhum assento seja vendido duas vezes

1. **Lock distribuído (Redis)**  
   Ao reservar, obter lock por **sessão** (ou por conjunto de assentos) antes de verificar disponibilidade e persistir. Ordem de lock: **sempre ordenar os IDs dos assentos** (ex.: assento 1 e 3 → lock na ordem 1, 3) para evitar deadlock entre dois clientes (A: 1,3 e B: 3,1).
2. **Constraint no banco**  
   Unique (session_id, seat_id) em uma tabela de “ocupação” (reservas ativas + vendas), ou status do assento por sessão, de forma que duas reservas para o mesmo assento na mesma sessão não sejam possível.
3. **Transação**  
   Verificação de disponibilidade + criação de reserva (e, no pagamento, conversão reserva → venda) dentro de transação com nível de isolamento adequado (ex.: Read Committed ou Repeatable Read conforme necessidade).

### 4.2 Coordenação entre múltiplas instâncias

- **Redis** como única fonte de lock entre instâncias: apenas uma instância segura o lock por sessão (ou por assentos ordenados) em um dado momento.
- **RabbitMQ**: todas as instâncias podem publicar; consumers podem ser competitivos (uma mensagem processada por um único consumer) para processar expiração e eventos.

### 4.3 Prevenção de deadlock (assentos 1 e 3 vs 3 e 1)

- **Ordenação estrita**: ao reservar assentos [3, 1], sempre solicitar locks na ordem [1, 3]. Assim, se A quer [1, 3] e B quer [3, 1], ambos competem na ordem 1 → 3; um obtém 1 e depois 3, o outro espera e depois falha ou obtém o que restar, sem ciclo de espera.

### 4.4 Idempotência (cliente reenvia por timeout)

- **Idempotency-Key** no header (ex.: `Idempotency-Key: uuid`) na **reserva** e na **confirmação de pagamento**.
- Armazenar em Redis: `idempotency_key → response` (ou reserva_id) com TTL (ex.: 24h). Se a chave já existir, retornar a mesma resposta sem reprocessar.

---

## 5. Modelo de dados (schema sugerido)

- **sessions**  
  id, movie_name, room_name, starts_at, ticket_price_cents, created_at, updated_at.

- **session_seats**  
  id, session_id, seat_label (ex.: "A1", "A2"), position_order (para ordenação), unique(session_id, seat_label).

- **reservations**  
  id, session_id, user_identifier (email ou id), status (ACTIVE, CONFIRMED, EXPIRED), expires_at, idempotency_key (unique, nullable), created_at, updated_at.

- **reservation_seats**  
  id, reservation_id, session_seat_id, unique(reservation_id, session_seat_id).  
  Garantir no app + constraint que um session_seat_id não apareça em mais de uma reservation ACTIVE para a mesma session (pode ser via trigger ou constraint única em (session_seat_id) onde status = ACTIVE, dependendo do SGBD).

- **sales**  
  id, reservation_id, session_id, user_identifier, total_cents, confirmed_at.

- **sale_seats**  
  id, sale_id, session_seat_id.

Regra: um `session_seat` só pode estar em uma única `reservation` com status ACTIVE ou em uma `sale` para aquela sessão. Isso pode ser garantido por unique parcial (PostgreSQL: UNIQUE + WHERE) ou por checagem na aplicação dentro da transação + lock.

---

## 6. API REST (endpoints)

- `POST /sessions` — criar sessão (filme, horário, sala, preço).
- `POST /sessions/:id/seats` — definir assentos da sessão (mín. 16), ex.: body `[{ "seatLabel": "A1" }, ...]`.
- `POST /reservations` — reservar assentos (body: sessionId, seatIds ou seatLabels, userIdentifier; header: Idempotency-Key opcional). Response: reservationId, expiresAt.
- `POST /reservations/:id/confirm-payment` — confirmar pagamento (header: Idempotency-Key opcional). Response: saleId, total.
- `GET /sessions/:id/availability` — disponibilidade em tempo real (assentos livres, reservados, vendidos).
- `GET /users/:userIdentifier/purchases` — histórico de compras (vendas) do usuário.

Todos com descrição de função, retornos e mapeamento Swagger nos controllers.

---

## 7. Mensageria (eventos e consumers)

- **Publicar**

  - `reservation.created` — payload: reservationId, sessionId, seatIds, userId, expiresAt.
  - `payment.confirmed` — payload: saleId, reservationId, sessionId, userId, total.
  - `reservation.expired` — payload: reservationId, sessionId, seatIds.
  - `seat.released` — pode ser derivado de reservation.expired (um evento por assento ou um com lista).

- **Consumir**
  - `reservation.created`: agendar expiração em 30s (job em memória com delay ou fila com TTL/Delay); ao expirar, marcar reserva como EXPIRED, liberar assentos, publicar `reservation.expired` (e opcionalmente `seat.released`).
  - Outros eventos: auditoria, métricas, notificações (conforme tempo).

DLQ e retry com backoff exponencial: configurar na fila/consumer RabbitMQ (diferencial).

---

## 8. Logging

- Logger estruturado (JSON em produção), níveis DEBUG, INFO, WARN, ERROR.
- Incluir requestId, userId, reservationId onde fizer sentido.
- Usar em pontos críticos: tentativa de reserva, lock adquirido/perdido, confirmação de pagamento, expiração.

---

## 9. Segurança

- Validação de entrada em todos os endpoints (DTOs + class-validator).
- Rate limiting (diferencial): por IP ou por userIdentifier para reserva e confirmação.
- Não expor stack traces em produção.
- Variáveis sensíveis via env (sem secrets no código).
- CORS configurado de forma explícita.

---

## 10. Qualidade de código e ferramentas

- ESLint + Prettier configurados.
- Princípios SOLID: serviços com responsabilidade única, injeção de dependências, interfaces onde fizer sentido (ex.: IReservationRepository, IMessagePublisher).
- Tratamento de erros: filtros de exceção NestJS, DTOs de erro padronizados.
- Sem comentários no código (conforme sua regra); nomes e funções autoexplicativos.
- Descrições de funções com retorno e Swagger nos controllers.

---

## 11. Testes

- **Unitários**: Services e lógica de negócio, mockando Repository e MessagePublisher/Cache; cobertura alvo 60–70% (diferencial + sua regra).
- **Integração**: API (reserva, confirmação, disponibilidade) com DB e Redis em container; opcional RabbitMQ.
- **Concorrência (diferencial)**: script ou teste que simula N usuários reservando o mesmo assento; esperado apenas 1 reserva bem-sucedida.

Executar testes após mudanças (sua regra).

---

## 12. Docker e ambiente

- **docker-compose.yml** com:
  - app (NestJS), build do Dockerfile.
  - postgres (porta 5432).
  - redis (porta 6379).
  - rabbitmq (portas 5672, 15672).
- **Um comando**: `docker-compose up` sobe todos os serviços e a aplicação.
- Variáveis de ambiente: DATABASE_URL, REDIS_URL, RABBITMQ_URL, NODE_ENV, etc.
- Dados iniciais: script ou migration que cria uma sessão de exemplo com 16+ assentos (ou endpoint/doc para popular).

---

## 13. Ordem de implementação sugerida (fases)

1. **Fase 1 — Base**

   - Projeto NestJS (CLI), estrutura de pastas (modules, controllers, services, repositories).
   - Docker Compose (PostgreSQL, Redis, RabbitMQ) + Dockerfile da app.
   - ConfigModule, LoggerModule (estruturado).
   - ESLint e Prettier.

2. **Fase 2 — Domínio e persistência**

   - Entidades TypeORM (ou Prisma): Session, SessionSeat, Reservation, ReservationSeat, Sale, SaleSeat.
   - Migrations.
   - Repositories (Session, Reservation, Sale) usando models.
   - Regras de unique e transações onde necessário.

3. **Fase 3 — Concorrência e reserva**

   - Integração Redis (lock distribuído).
   - Ordenação de assentos para lock.
   - ReservationService: reservar com lock + transação + idempotency (Redis).
   - Endpoints: POST /sessions, POST /sessions/:id/seats, POST /reservations, GET /sessions/:id/availability.

4. **Fase 4 — Pagamento e vendas**

   - POST /reservations/:id/confirm-payment (validação, transação reserva → venda, idempotency).
   - GET /users/:userIdentifier/purchases.
   - Publicação de eventos: reservation.created, payment.confirmed.

5. **Fase 5 — Mensageria e expiração**

   - MessageModule (RabbitMQ): publish + consumer para reservation.created.
   - Job/consumer de expiração em 30s: marcar reserva EXPIRED, liberar assentos, publicar reservation.expired.

6. **Fase 6 — Documentação e testes**

   - Swagger em /api-docs, descrições e retornos.
   - Testes unitários (services principais).
   - Testes de integração e, se possível, de concorrência.
   - README conforme exigido no desafio (visão geral, tecnologias, como executar, estratégias, endpoints, decisões, limitações, melhorias).

7. **Fase 7 — Diferenciais (se houver tempo)**
   - DLQ e retry com backoff.
   - Rate limiting.
   - Script de exemplo do fluxo (criar sessão, 16 assentos, 2 usuários no mesmo assento, verificar reservas e pagamento).

---

## 14. Dúvidas e premissas

- **Identificação do usuário**: como não há auth obrigatória no enunciado, assume-se um `userIdentifier` (ex.: email) enviado no body/header para reserva e histórico. Documentar no README.
- **Mínimo 16 assentos**: por sessão; validação ao definir assentos da sessão.
- **Preço**: por sessão (ticket_price na session); total da venda = preço × quantidade de assentos.
- **Expiração**: 30 segundos a partir da criação da reserva; consumer/job executa na hora exata ou o mais próximo possível.

Se quiser, na sequência podemos detalhar uma fase por vez (por exemplo, só Fase 1 e 2) ou já partir para a implementação começando pela base (NestJS + Docker + módulos iniciais).

---

## 15. Resumo executivo

- **Stack**: NestJS, PostgreSQL, Redis, RabbitMQ.
- **Concorrência**: lock Redis com ordenação de assentos + constraints no DB + transações.
- **Múltiplas instâncias**: coordenação via Redis.
- **Deadlock**: evitado por ordenação estrita dos assentos no lock.
- **Idempotência**: Idempotency-Key + Redis.
- **Código**: Controller → Service → Repository; Swagger; sem comentários; testes e lint.

Este plano cobre requisitos obrigatórios, edge cases e diferenciais opcionais, e está alinhado às suas regras de arquitetura e qualidade. Se concordar, o próximo passo é implementar a Fase 1 (base do projeto + Docker + config + logger).
