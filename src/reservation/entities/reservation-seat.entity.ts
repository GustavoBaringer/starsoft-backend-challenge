import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Reservation } from './reservation.entity';
import { SessionSeat } from '../../session/entities/session-seat.entity';

@Entity('reservation_seats')
export class ReservationSeat {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'reservation_id' })
  reservationId: string;

  @ManyToOne(() => Reservation, (r) => r.reservationSeats, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reservation_id' })
  reservation: Reservation;

  @Column({ name: 'session_seat_id' })
  sessionSeatId: number;

  @ManyToOne(() => SessionSeat, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_seat_id' })
  sessionSeat: SessionSeat;
}
