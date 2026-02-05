import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SessionService } from './session.service';
import { SessionRepository } from './session.repository';
import { CreateSessionDto } from './dto/create-session.dto';
import { CreateSeatsDto } from './dto/create-seats.dto';

describe('SessionService', () => {
  let service: SessionService;
  let repository: SessionRepository;

  const mockSession = {
    id: 'uuid-session',
    movieName: 'Filme X',
    roomName: 'Sala 1',
    startsAt: new Date(),
    ticketPriceCents: 2500,
    createdAt: new Date(),
    updatedAt: new Date(),
    seats: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionService,
        {
          provide: SessionRepository,
          useValue: {
            create: jest.fn().mockResolvedValue(mockSession),
            findById: jest.fn().mockResolvedValue(mockSession),
            addSeats: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<SessionService>(SessionService);
    repository = module.get<SessionRepository>(SessionRepository);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a session', async () => {
      const dto: CreateSessionDto = {
        movieName: 'Filme X',
        roomName: 'Sala 1',
        startsAt: '2026-12-01T19:00:00.000Z',
        ticketPriceCents: 2500,
      };
      const result = await service.create(dto);
      expect(repository.create).toHaveBeenCalledWith({
        movieName: dto.movieName,
        roomName: dto.roomName,
        startsAt: new Date(dto.startsAt),
        ticketPriceCents: dto.ticketPriceCents,
      });
      expect(result).toEqual(mockSession);
    });
  });

  describe('addSeats', () => {
    it('should add seats when session exists', async () => {
      const dto: CreateSeatsDto = {
        seatLabels: Array(16)
          .fill('A1')
          .map((_, i) => `A${i + 1}`),
      };
      await service.addSeats('uuid-session', dto);
      expect(repository.findById).toHaveBeenCalledWith('uuid-session');
      expect(repository.addSeats).toHaveBeenCalledWith('uuid-session', dto.seatLabels);
    });

    it('should throw NotFoundException when session does not exist', async () => {
      jest.spyOn(repository, 'findById').mockResolvedValue(null);
      const dto: CreateSeatsDto = {
        seatLabels: Array(16)
          .fill('A1')
          .map((_, i) => `A${i + 1}`),
      };
      await expect(service.addSeats('invalid-id', dto)).rejects.toThrow(NotFoundException);
      expect(repository.addSeats).not.toHaveBeenCalled();
    });
  });

  describe('getById', () => {
    it('should return session when found', async () => {
      const result = await service.getById('uuid-session');
      expect(result).toEqual(mockSession);
    });

    it('should throw NotFoundException when session does not exist', async () => {
      jest.spyOn(repository, 'findById').mockResolvedValue(null);
      await expect(service.getById('invalid-id')).rejects.toThrow(NotFoundException);
    });
  });
});
