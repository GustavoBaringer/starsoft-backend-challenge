import { Injectable, NotFoundException } from '@nestjs/common';
import { SessionRepository } from './session.repository';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';
import { CreateSeatsDto } from './dto/create-seats.dto';

@Injectable()
export class SessionService {
  constructor(private readonly sessionRepository: SessionRepository) {}

  async create(dto: CreateSessionDto): Promise<Session> {
    return this.sessionRepository.create({
      movieName: dto.movieName,
      roomName: dto.roomName,
      startsAt: new Date(dto.startsAt),
      ticketPriceCents: dto.ticketPriceCents,
    });
  }

  async addSeats(sessionId: string, dto: CreateSeatsDto): Promise<void> {
    const session = await this.sessionRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Sessão não encontrada');
    }
    await this.sessionRepository.addSeats(sessionId, dto.seatLabels);
  }

  async getById(id: string): Promise<Session> {
    const session = await this.sessionRepository.findById(id);
    if (!session) {
      throw new NotFoundException('Sessão não encontrada');
    }
    return session;
  }
}
