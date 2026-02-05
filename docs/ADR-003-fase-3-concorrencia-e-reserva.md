# ADR 003 - Fase 3: Concorrência e Reserva

## Status
Aceito

## Contexto
Evitar que o mesmo assento seja reservado por mais de um usuário ao mesmo tempo, inclusive entre múltiplas instâncias da aplicação.

## Decisão
- **Redis** para lock distribuído por assento: chave `lock:seat:{sessionId}:{seatId}`.
- **Ordenação estrita** dos IDs dos assentos antes de adquirir locks (ex.: [3, 1] → locks na ordem 1, 3) para evitar deadlock entre dois clientes (A: 1 e 3, B: 3 e 1).
- **Idempotency-Key** obrigatório no header; resposta da reserva (e da confirmação) armazenada em Redis com TTL para retornos duplicados.
- Verificação de disponibilidade (reservas ativas + vendas) dentro do bloco protegido pelo lock.

## Consequências
- Apenas uma reserva por conjunto de assentos em condição de corrida.
- Deadlock evitado pela ordem determinística dos locks.
- Cliente pode reenviar requisição sem criar reserva duplicada.
