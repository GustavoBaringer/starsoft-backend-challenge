# ADR 002 - Fase 2: Domínio e Persistência

## Status
Aceito

## Contexto
Modelar sessões, assentos, reservas e vendas com banco relacional, garantindo integridade e suporte a concorrência.

## Decisão
- **TypeORM** para ORM (integração nativa com NestJS).
- Entidades: **Session**, **SessionSeat**, **Reservation**, **ReservationSeat**, **Sale**, **SaleSeat**.
- **SessionSeat** com constraint única (sessionId, seatLabel).
- **Reservation** com status ACTIVE | CONFIRMED | EXPIRED e campo **expiresAt**.
- Padrão **Repository** por agregado; queries feitas via model/repositório, evitando uso direto de DB facade.
- **synchronize: true** em desenvolvimento para criar/atualizar schema sem migrations no desafio.

## Consequências
- Schema claro e rastreável.
- Repositórios isolam acesso a dados e facilitam testes com mocks.
