# ADR 004 - Fase 4: Pagamento e Mensageria

## Status
Aceito

## Contexto
Converter reserva em venda após confirmação de pagamento e notificar o sistema de forma assíncrona.

## Decisão
- Endpoint **POST /reservations/:id/confirm-payment** com **Idempotency-Key** obrigatório.
- Validação: reserva existe, status ACTIVE e não expirada.
- Mesmo esquema de lock (assentos ordenados) na confirmação para evitar race com expiração ou outra confirmação.
- Criação de **Sale** e **SaleSeat**; atualização da reserva para CONFIRMED.
- **RabbitMQ** exchange tópica `cinema.events`: publicação de **reservation.created** e **payment.confirmed**.

## Consequências
- Fluxo reserva → pagamento consistente.
- Eventos permitem auditoria, notificações e processamento assíncrono futuro.
