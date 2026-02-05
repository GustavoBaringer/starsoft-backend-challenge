# ADR 001 - Fase 1: Ambiente e Base do Projeto

## Status

Aceito

## Contexto

Necessidade de configurar o ambiente de desenvolvimento com Docker, NestJS, ferramentas de qualidade e logging estruturado.

## Decisão

- **NestJS** como framework (requisito do desafio).
- **Docker Compose** com serviços: app, PostgreSQL, Redis, RabbitMQ.
- **ConfigModule** (NestJS Config) para variáveis de ambiente.
- **LoggerService** customizado com níveis DEBUG, INFO, WARN, ERROR e saída JSON.
- **ESLint** e **Prettier** para padrão de código.
- Um único comando `docker-compose up` sobe toda a stack.

## Consequências

- Desenvolvedores têm ambiente reproduzível.
- Logs estruturados facilitam observabilidade em produção.
