# ADR 005 - Fase 5: Expiração de Reservas

## Status
Aceito

## Contexto
Reservas não confirmadas devem liberar os assentos após 30 segundos.

## Decisão
- **Cron** com **@nestjs/schedule** a cada 5 segundos.
- Job consulta reservas com status ACTIVE e **expires_at < now()**.
- Para cada uma: atualiza status para EXPIRED e publica evento **reservation.expired** no RabbitMQ.
- Não foi usado RabbitMQ com mensagem atrasada (ex.: plugin x-delayed-message) para evitar dependência de plugin e manter simplicidade; o cron é suficiente e funciona em múltiplas instâncias.

## Consequências
- Assentos são liberados em até ~35 segundos (janela do cron).
- Múltiplas instâncias podem rodar o cron; a atualização por ID evita processamento duplicado da mesma reserva.
