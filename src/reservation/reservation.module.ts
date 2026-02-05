import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reservation } from './entities/reservation.entity';
import { ReservationSeat } from './entities/reservation-seat.entity';
import { Sale } from './entities/sale.entity';
import { SaleSeat } from './entities/sale-seat.entity';
import { ReservationRepository } from './reservation.repository';
import { ReservationService } from './reservation.service';
import { ReservationController } from './reservation.controller';
import { AvailabilityController } from './availability.controller';
import { ReservationExpirationScheduler } from './reservation-expiration.scheduler';
import { SessionModule } from '../session/session.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Reservation, ReservationSeat, Sale, SaleSeat]),
    SessionModule,
  ],
  controllers: [ReservationController, AvailabilityController],
  providers: [ReservationRepository, ReservationService, ReservationExpirationScheduler],
  exports: [ReservationRepository, ReservationService],
})
export class ReservationModule {}
