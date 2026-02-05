import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from './entities/session.entity';
import { SessionSeat } from './entities/session-seat.entity';

@Injectable()
export class SessionRepository {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(SessionSeat)
    private readonly sessionSeatRepo: Repository<SessionSeat>,
  ) {}

  async create(session: Partial<Session>): Promise<Session> {
    const entity = this.sessionRepo.create(session);
    return this.sessionRepo.save(entity);
  }

  async findById(id: string): Promise<Session | null> {
    return this.sessionRepo.findOne({
      where: { id },
      relations: { seats: true },
    });
  }

  async addSeats(sessionId: string, seatLabels: string[]): Promise<SessionSeat[]> {
    const seats = seatLabels.map((label, index) =>
      this.sessionSeatRepo.create({
        sessionId,
        seatLabel: label,
        positionOrder: index,
      }),
    );
    return this.sessionSeatRepo.save(seats);
  }

  async findSeatsBySessionId(sessionId: string): Promise<SessionSeat[]> {
    return this.sessionSeatRepo.find({
      where: { sessionId },
      order: { positionOrder: 'ASC' },
    });
  }

  async findSeatById(id: number): Promise<SessionSeat | null> {
    return this.sessionSeatRepo.findOne({ where: { id } });
  }

  async findSeatsByIds(ids: number[]): Promise<SessionSeat[]> {
    if (ids.length === 0) return [];
    return this.sessionSeatRepo
      .createQueryBuilder('s')
      .where('s.id IN (:...ids)', { ids })
      .getMany();
  }
}
