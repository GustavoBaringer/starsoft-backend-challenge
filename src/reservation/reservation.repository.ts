import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reservation, ReservationStatus } from './entities/reservation.entity';
import { ReservationSeat } from './entities/reservation-seat.entity';
import { Sale } from './entities/sale.entity';
import { SaleSeat } from './entities/sale-seat.entity';

@Injectable()
export class ReservationRepository {
  constructor(
    @InjectRepository(Reservation)
    private readonly reservationRepo: Repository<Reservation>,
    @InjectRepository(ReservationSeat)
    private readonly reservationSeatRepo: Repository<ReservationSeat>,
    @InjectRepository(Sale)
    private readonly saleRepo: Repository<Sale>,
    @InjectRepository(SaleSeat)
    private readonly saleSeatRepo: Repository<SaleSeat>,
  ) {}

  async createReservation(
    data: Partial<Reservation>,
    sessionSeatIds: number[],
  ): Promise<Reservation> {
    const reservation = this.reservationRepo.create(data);
    const saved = await this.reservationRepo.save(reservation);
    const seats = sessionSeatIds.map((sessionSeatId) =>
      this.reservationSeatRepo.create({
        reservationId: saved.id,
        sessionSeatId,
      }),
    );
    await this.reservationSeatRepo.save(seats);
    return this.reservationRepo.findOne({
      where: { id: saved.id },
      relations: { reservationSeats: { sessionSeat: true } },
    }) as Promise<Reservation>;
  }

  async findById(id: string): Promise<Reservation | null> {
    return this.reservationRepo.findOne({
      where: { id },
      relations: { reservationSeats: { sessionSeat: true }, session: true },
    });
  }

  async findByIdempotencyKey(key: string): Promise<Reservation | null> {
    return this.reservationRepo.findOne({
      where: { idempotencyKey: key },
      relations: { reservationSeats: { sessionSeat: true } },
    });
  }

  async findActiveReservationsBySessionSeatIds(
    sessionId: string,
    sessionSeatIds: number[],
  ): Promise<ReservationSeat[]> {
    if (sessionSeatIds.length === 0) return [];
    return this.reservationSeatRepo
      .createQueryBuilder('rs')
      .innerJoin('rs.reservation', 'r')
      .where('r.sessionId = :sessionId', { sessionId })
      .andWhere('r.status = :status', { status: ReservationStatus.ACTIVE })
      .andWhere('rs.sessionSeatId IN (:...ids)', { ids: sessionSeatIds })
      .getMany();
  }

  async findSalesBySessionSeatIds(
    sessionId: string,
    sessionSeatIds: number[],
  ): Promise<SaleSeat[]> {
    if (sessionSeatIds.length === 0) return [];
    return this.saleSeatRepo
      .createQueryBuilder('ss')
      .where('ss.saleId IN (SELECT id FROM sales WHERE session_id = :sessionId)', {
        sessionId,
      })
      .andWhere('ss.sessionSeatId IN (:...ids)', { ids: sessionSeatIds })
      .getMany();
  }

  async expireReservation(reservationId: string): Promise<boolean> {
    const result = await this.reservationRepo.update(
      { id: reservationId, status: ReservationStatus.ACTIVE },
      { status: ReservationStatus.EXPIRED },
    );
    return (result.affected ?? 0) > 0;
  }

  async findExpiredActiveReservations(now: Date): Promise<Reservation[]> {
    return this.reservationRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.reservationSeats', 'rs')
      .where('r.status = :status', { status: ReservationStatus.ACTIVE })
      .andWhere('r.expires_at < :now', { now })
      .getMany();
  }

  async createSale(
    reservationId: string,
    sessionId: string,
    userIdentifier: string,
    totalCents: number,
    sessionSeatIds: number[],
  ): Promise<Sale> {
    const sale = this.saleRepo.create({
      reservationId,
      sessionId,
      userIdentifier,
      totalCents,
    });
    const saved = await this.saleRepo.save(sale);
    const saleSeats = sessionSeatIds.map((sessionSeatId) =>
      this.saleSeatRepo.create({ saleId: saved.id, sessionSeatId }),
    );
    await this.saleSeatRepo.save(saleSeats);
    return saved;
  }

  async updateReservationStatus(id: string, status: ReservationStatus): Promise<void> {
    await this.reservationRepo.update({ id }, { status });
  }

  async findSalesByUserIdentifier(userIdentifier: string): Promise<Sale[]> {
    return this.saleRepo.find({
      where: { userIdentifier },
      relations: { saleSeats: { sessionSeat: true }, session: true },
      order: { confirmedAt: 'DESC' },
    });
  }
}
