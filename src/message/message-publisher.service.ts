import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { LoggerService } from '../logger/logger.service';

export const EXCHANGE = 'cinema.events';
export const TOPIC_RESERVATION_CREATED = 'reservation.created';
export const TOPIC_PAYMENT_CONFIRMED = 'payment.confirmed';
export const TOPIC_RESERVATION_EXPIRED = 'reservation.expired';
export const TOPIC_SEAT_RELEASED = 'seat.released';

@Injectable()
export class MessagePublisherService implements OnModuleDestroy {
  private channel: amqp.Channel | null = null;
  private connection: { createChannel(): Promise<amqp.Channel>; close(): Promise<void> } | null =
    null;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch (e) {
      this.logger.warn('Error closing RabbitMQ connection', 'MessagePublisher', {
        error: String(e),
      });
    }
  }

  private async connect(): Promise<void> {
    const url =
      this.config.get<string>('RABBITMQ_URL') ??
      `amqp://${this.config.get('RABBITMQ_USER', 'guest')}:${this.config.get('RABBITMQ_PASSWORD', 'guest')}@${this.config.get('RABBITMQ_HOST', 'localhost')}:${this.config.get('RABBITMQ_PORT', 5672)}`;
    try {
      const conn = (await amqp.connect(url)) as unknown as {
        createChannel(): Promise<amqp.Channel>;
        close(): Promise<void>;
      };
      this.connection = conn;
      const ch = await conn.createChannel();
      this.channel = ch;
      await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
      this.logger.log('RabbitMQ connected', 'MessagePublisher');
    } catch (e) {
      this.logger.error('Failed to connect to RabbitMQ', String(e), 'MessagePublisher', {
        url: url.replace(/:[^:@]+@/, ':***@'),
      });
      throw e;
    }
  }

  private async ensureChannel(): Promise<amqp.Channel> {
    if (!this.channel) await this.connect();
    if (!this.channel) throw new Error('RabbitMQ channel not available');
    return this.channel;
  }

  async publishReservationCreated(payload: {
    reservationId: string;
    sessionId: string;
    seatIds: number[];
    userIdentifier: string;
    expiresAt: string;
  }): Promise<void> {
    const ch = await this.ensureChannel();
    ch.publish(EXCHANGE, TOPIC_RESERVATION_CREATED, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
    });
    this.logger.debug('Published reservation.created', 'MessagePublisher', payload);
  }

  async publishPaymentConfirmed(payload: {
    saleId: string;
    reservationId: string;
    sessionId: string;
    userIdentifier: string;
    totalCents: number;
  }): Promise<void> {
    const ch = await this.ensureChannel();
    ch.publish(EXCHANGE, TOPIC_PAYMENT_CONFIRMED, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
    });
    this.logger.debug('Published payment.confirmed', 'MessagePublisher', payload);
  }

  async publishReservationExpired(payload: {
    reservationId: string;
    sessionId: string;
    seatIds: number[];
  }): Promise<void> {
    const ch = await this.ensureChannel();
    ch.publish(EXCHANGE, TOPIC_RESERVATION_EXPIRED, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
    });
    this.logger.debug('Published reservation.expired', 'MessagePublisher', payload);
  }

  async publishSeatReleased(payload: { sessionId: string; sessionSeatId: number }): Promise<void> {
    const ch = await this.ensureChannel();
    ch.publish(EXCHANGE, TOPIC_SEAT_RELEASED, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
    });
    this.logger.debug('Published seat.released', 'MessagePublisher', payload);
  }
}
