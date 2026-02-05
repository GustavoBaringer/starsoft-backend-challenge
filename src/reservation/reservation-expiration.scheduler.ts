import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ReservationRepository } from './reservation.repository';
import { MessagePublisherService } from '../message/message-publisher.service';
import { LoggerService } from '../logger/logger.service';

@Injectable()
export class ReservationExpirationScheduler {
  constructor(
    private readonly reservationRepository: ReservationRepository,
    private readonly messagePublisher: MessagePublisherService,
    private readonly logger: LoggerService,
  ) {}

  @Cron(CronExpression.EVERY_5_SECONDS)
  async handleExpirations(): Promise<void> {
    const now = new Date();
    const expired = await this.reservationRepository.findExpiredActiveReservations(now);
    for (const reservation of expired) {
      try {
        const updated = await this.reservationRepository.expireReservation(reservation.id);
        if (updated) {
          const seatIds = reservation.reservationSeats?.map((rs) => rs.sessionSeatId) ?? [];
          await this.messagePublisher.publishReservationExpired({
            reservationId: reservation.id,
            sessionId: reservation.sessionId,
            seatIds,
          });
          this.logger.info('Reservation expired', 'ExpirationScheduler', {
            reservationId: reservation.id,
            sessionId: reservation.sessionId,
          });
        }
      } catch (e) {
        this.logger.error(
          `Failed to expire reservation ${reservation.id}`,
          String(e),
          'ExpirationScheduler',
        );
      }
    }
  }
}
