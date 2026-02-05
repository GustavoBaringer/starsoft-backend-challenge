import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { ReservationRepository } from './reservation.repository';
import { SessionRepository } from '../session/session.repository';
import { CacheService } from '../cache/cache.service';
import { MessagePublisherService } from '../message/message-publisher.service';
import { LoggerService } from '../logger/logger.service';
import { ReservationStatus } from './entities/reservation.entity';
import { CreateReservationDto } from './dto/create-reservation.dto';

const RESERVATION_TTL_SECONDS = 30;
const LOCK_SEAT_PREFIX = 'lock:seat:';

@Injectable()
export class ReservationService {
  constructor(
    private readonly reservationRepository: ReservationRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly cache: CacheService,
    private readonly messagePublisher: MessagePublisherService,
    private readonly logger: LoggerService,
  ) { }

  async createReservation(
    dto: CreateReservationDto,
    idempotencyKey: string,
  ): Promise<{ id: string; expiresAt: string }> {
    const cached = await this.cache.getIdempotencyResponse(idempotencyKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { id: string; expiresAt: string };
      return parsed;
    }
    const session = await this.sessionRepository.findById(dto.sessionId);
    if (!session) {
      throw new NotFoundException('Sessão não encontrada');
    }
    const seats = await this.sessionRepository.findSeatsByIds(dto.sessionSeatIds);
    if (seats.length !== dto.sessionSeatIds.length) {
      throw new BadRequestException('Um ou mais assentos não pertencem à sessão');
    }
    const sortedIds = [...dto.sessionSeatIds].sort((a, b) => a - b);
    const lockKeys = sortedIds.map((id) => `${LOCK_SEAT_PREFIX}${dto.sessionId}:${id}`);
    const acquired = await this.cache.acquireLocksInOrder(lockKeys);
    if (!acquired) {
      throw new ConflictException('Assentos em uso; tente novamente');
    }
    try {
      const [activeReservations, soldSeats] = await Promise.all([
        this.reservationRepository.findActiveReservationsBySessionSeatIds(
          dto.sessionId,
          dto.sessionSeatIds,
        ),
        this.reservationRepository.findSalesBySessionSeatIds(dto.sessionId, dto.sessionSeatIds),
      ]);
      if (activeReservations.length > 0 || soldSeats.length > 0) {
        throw new ConflictException('Um ou mais assentos não estão disponíveis');
      }
      const expiresAt = new Date(Date.now() + RESERVATION_TTL_SECONDS * 1000);
      const reservation = await this.reservationRepository.createReservation(
        {
          sessionId: dto.sessionId,
          userIdentifier: dto.userIdentifier,
          status: ReservationStatus.ACTIVE,
          expiresAt,
          idempotencyKey,
        },
        dto.sessionSeatIds,
      );
      await this.messagePublisher.publishReservationCreated({
        reservationId: reservation.id,
        sessionId: dto.sessionId,
        seatIds: dto.sessionSeatIds,
        userIdentifier: dto.userIdentifier,
        expiresAt: expiresAt.toISOString(),
      });
      const response = { id: reservation.id, expiresAt: expiresAt.toISOString() };
      await this.cache.setIdempotencyResponse(idempotencyKey, JSON.stringify(response));
      this.logger.info('Reservation created', 'ReservationService', {
        reservationId: reservation.id,
        sessionId: dto.sessionId,
      });
      return response;
    } finally {
      await this.cache.releaseLocks(acquired);
    }
  }

  async confirmPayment(
    reservationId: string,
    idempotencyKey: string,
  ): Promise<{ saleId: string; totalCents: number }> {
    const cached = await this.cache.getIdempotencyResponse(idempotencyKey);
    if (cached) {
      return JSON.parse(cached) as { saleId: string; totalCents: number };
    }
    const reservation = await this.reservationRepository.findById(reservationId);
    if (!reservation) {
      throw new NotFoundException('Reserva não encontrada');
    }
    if (reservation.status !== ReservationStatus.ACTIVE) {
      throw new BadRequestException(
        reservation.status === ReservationStatus.EXPIRED
          ? 'Reserva expirada'
          : 'Reserva já confirmada',
      );
    }
    if (new Date() > reservation.expiresAt) {
      await this.reservationRepository.expireReservation(reservationId);
      throw new BadRequestException('Reserva expirada');
    }
    const sessionSeatIds = reservation.reservationSeats.map((rs) => rs.sessionSeatId);
    const sortedIds = [...sessionSeatIds].sort((a, b) => a - b);
    const lockKeys = sortedIds.map((id) => `${LOCK_SEAT_PREFIX}${reservation.sessionId}:${id}`);
    const acquired = await this.cache.acquireLocksInOrder(lockKeys);
    if (!acquired) {
      throw new ConflictException('Recurso em uso; tente novamente');
    }
    try {
      const [activeReservations, soldSeats] = await Promise.all([
        this.reservationRepository.findActiveReservationsBySessionSeatIds(
          reservation.sessionId,
          sessionSeatIds,
        ),
        this.reservationRepository.findSalesBySessionSeatIds(reservation.sessionId, sessionSeatIds),
      ]);
      const otherActive = activeReservations.filter((rs) => rs.reservationId !== reservationId);
      if (otherActive.length > 0 || soldSeats.length > 0) {
        throw new ConflictException('Um ou mais assentos não estão mais disponíveis');
      }
      const session = await this.sessionRepository.findById(reservation.sessionId);
      if (!session) throw new NotFoundException('Sessão não encontrada');
      const totalCents = session.ticketPriceCents * sessionSeatIds.length;
      const sale = await this.reservationRepository.createSale(
        reservationId,
        reservation.sessionId,
        reservation.userIdentifier,
        totalCents,
        sessionSeatIds,
      );
      await this.reservationRepository.updateReservationStatus(
        reservationId,
        ReservationStatus.CONFIRMED,
      );
      await this.messagePublisher.publishPaymentConfirmed({
        saleId: sale.id,
        reservationId,
        sessionId: reservation.sessionId,
        userIdentifier: reservation.userIdentifier,
        totalCents,
      });
      const response = { saleId: sale.id, totalCents };
      await this.cache.setIdempotencyResponse(idempotencyKey, JSON.stringify(response));
      this.logger.info('Payment confirmed', 'ReservationService', {
        saleId: sale.id,
        reservationId,
      });
      return response;
    } finally {
      await this.cache.releaseLocks(acquired);
    }
  }

  async getAvailability(sessionId: string): Promise<{
    available: number[];
    reserved: number[];
    sold: number[];
  }> {
    const session = await this.sessionRepository.findById(sessionId);
    if (!session) throw new NotFoundException('Sessão não encontrada');
    const seatIds = session.seats.map((s: { id: number }) => s.id);
    const [activeReservationSeats, saleSeats] = await Promise.all([
      this.reservationRepository.findActiveReservationsBySessionSeatIds(sessionId, seatIds),
      this.reservationRepository.findSalesBySessionSeatIds(sessionId, seatIds),
    ]);
    const reserved = [...new Set(activeReservationSeats.map((rs) => rs.sessionSeatId))];
    const sold = [...new Set(saleSeats.map((ss) => ss.sessionSeatId))];
    const unavailable = new Set([...reserved, ...sold]);
    const available = seatIds.filter((id: number) => !unavailable.has(id));
    return { available, reserved, sold };
  }

  async getPurchaseHistory(userIdentifier: string) {
    return this.reservationRepository.findSalesByUserIdentifier(userIdentifier);
  }
}
