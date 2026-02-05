import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { ReservationService } from './reservation.service';
import { ReservationRepository } from './reservation.repository';
import { SessionRepository } from '../session/session.repository';
import { CacheService } from '../cache/cache.service';
import { MessagePublisherService } from '../message/message-publisher.service';
import { LoggerService } from '../logger/logger.service';
import { ReservationStatus } from './entities/reservation.entity';

describe('ReservationService', () => {
  let service: ReservationService;
  let reservationRepository: ReservationRepository;
  let sessionRepository: SessionRepository;
  let cache: CacheService;

  const mockSession = {
    id: 'session-1',
    movieName: 'Filme X',
    roomName: 'Sala 1',
    startsAt: new Date(),
    ticketPriceCents: 2500,
    seats: [{ id: 1 }, { id: 2 }],
  };

  const mockReservation = {
    id: 'reservation-1',
    sessionId: 'session-1',
    userIdentifier: 'user@test.com',
    status: ReservationStatus.ACTIVE,
    expiresAt: new Date(Date.now() + 30000),
    reservationSeats: [{ sessionSeatId: 1 }, { sessionSeatId: 2 }],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationService,
        {
          provide: ReservationRepository,
          useValue: {
            createReservation: jest.fn().mockResolvedValue(mockReservation),
            findById: jest.fn().mockResolvedValue(mockReservation),
            findByIdempotencyKey: jest.fn().mockResolvedValue(null),
            findActiveReservationsBySessionSeatIds: jest.fn().mockResolvedValue([]),
            findSalesBySessionSeatIds: jest.fn().mockResolvedValue([]),
            findExpiredActiveReservations: jest.fn().mockResolvedValue([]),
            expireReservation: jest.fn().mockResolvedValue(true),
            createSale: jest.fn().mockResolvedValue({ id: 'sale-1', totalCents: 5000 }),
            updateReservationStatus: jest.fn().mockResolvedValue(undefined),
            findSalesByUserIdentifier: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: SessionRepository,
          useValue: {
            findById: jest.fn().mockResolvedValue(mockSession),
            findSeatsByIds: jest.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]),
          },
        },
        {
          provide: CacheService,
          useValue: {
            getIdempotencyResponse: jest.fn().mockResolvedValue(null),
            setIdempotencyResponse: jest.fn().mockResolvedValue(undefined),
            acquireLocksInOrder: jest.fn().mockResolvedValue(['lock1', 'lock2']),
            releaseLocks: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: MessagePublisherService,
          useValue: {
            publishReservationCreated: jest.fn().mockResolvedValue(undefined),
            publishPaymentConfirmed: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LoggerService,
          useValue: {
            log: jest.fn(),
            info: jest.fn(),
            debug: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ReservationService>(ReservationService);
    reservationRepository = module.get<ReservationRepository>(ReservationRepository);
    sessionRepository = module.get<SessionRepository>(SessionRepository);
    cache = module.get<CacheService>(CacheService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createReservation', () => {
    it('should create reservation when seats are available', async () => {
      const dto = {
        sessionId: 'session-1',
        userIdentifier: 'user@test.com',
        sessionSeatIds: [1, 2],
      };
      const result = await service.createReservation(dto, 'idem-key-1');
      expect(result).toHaveProperty('id', mockReservation.id);
      expect(result).toHaveProperty('expiresAt');
      expect(cache.acquireLocksInOrder).toHaveBeenCalled();
    });

    it('should return cached response when idempotency key exists', async () => {
      const cached = { id: 'res-1', expiresAt: new Date().toISOString() };
      jest.spyOn(cache, 'getIdempotencyResponse').mockResolvedValue(JSON.stringify(cached));
      const dto = {
        sessionId: 'session-1',
        userIdentifier: 'user@test.com',
        sessionSeatIds: [1, 2],
      };
      const result = await service.createReservation(dto, 'idem-key-1');
      expect(result).toEqual(cached);
      expect(reservationRepository.createReservation).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when session does not exist', async () => {
      jest.spyOn(sessionRepository, 'findById').mockResolvedValue(null);
      const dto = {
        sessionId: 'invalid',
        userIdentifier: 'user@test.com',
        sessionSeatIds: [1, 2],
      };
      await expect(service.createReservation(dto, 'idem-key-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException when lock cannot be acquired', async () => {
      jest.spyOn(cache, 'acquireLocksInOrder').mockResolvedValue(null);
      const dto = {
        sessionId: 'session-1',
        userIdentifier: 'user@test.com',
        sessionSeatIds: [1, 2],
      };
      await expect(service.createReservation(dto, 'idem-key-1')).rejects.toThrow(ConflictException);
    });
  });

  describe('confirmPayment', () => {
    it('should confirm payment and return saleId and totalCents', async () => {
      const result = await service.confirmPayment('reservation-1', 'idem-pay-1');
      expect(result).toHaveProperty('saleId', 'sale-1');
      expect(result).toHaveProperty('totalCents', 5000);
    });

    it('should throw NotFoundException when reservation does not exist', async () => {
      jest.spyOn(reservationRepository, 'findById').mockResolvedValue(null);
      await expect(service.confirmPayment('invalid-reservation', 'idem-pay-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when reservation is expired', async () => {
      jest.spyOn(reservationRepository, 'findById').mockResolvedValue({
        ...mockReservation,
        status: ReservationStatus.EXPIRED,
      } as import('./entities/reservation.entity').Reservation);
      await expect(service.confirmPayment('reservation-1', 'idem-pay-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('getAvailability', () => {
    it('should return available, reserved and sold seat ids', async () => {
      jest
        .spyOn(reservationRepository, 'findActiveReservationsBySessionSeatIds')
        .mockResolvedValue([]);
      jest.spyOn(reservationRepository, 'findSalesBySessionSeatIds').mockResolvedValue([]);
      const result = await service.getAvailability('session-1');
      expect(result).toHaveProperty('available');
      expect(result).toHaveProperty('reserved');
      expect(result).toHaveProperty('sold');
      expect(Array.isArray(result.available)).toBe(true);
    });

    it('should throw NotFoundException when session does not exist', async () => {
      jest.spyOn(sessionRepository, 'findById').mockResolvedValue(null);
      await expect(service.getAvailability('invalid-session')).rejects.toThrow(NotFoundException);
    });
  });
});
