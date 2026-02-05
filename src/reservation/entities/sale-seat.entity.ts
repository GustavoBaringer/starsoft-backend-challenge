import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { Sale } from './sale.entity';
import { SessionSeat } from '../../session/entities/session-seat.entity';

@Entity('sale_seats')
export class SaleSeat {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'sale_id' })
  saleId: string;

  @ManyToOne(() => Sale, (s) => s.saleSeats, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sale_id' })
  sale: Sale;

  @Column({ name: 'session_seat_id' })
  sessionSeatId: number;

  @ManyToOne(() => SessionSeat, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_seat_id' })
  sessionSeat: SessionSeat;
}
