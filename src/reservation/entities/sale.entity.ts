import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
} from 'typeorm';
import { Reservation } from './reservation.entity';
import { Session } from '../../session/entities/session.entity';
import { SaleSeat } from './sale-seat.entity';

@Entity('sales')
export class Sale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'reservation_id' })
  reservationId: string;

  @ManyToOne(() => Reservation)
  @JoinColumn({ name: 'reservation_id' })
  reservation: Reservation;

  @Column({ name: 'session_id' })
  sessionId: string;

  @ManyToOne(() => Session)
  @JoinColumn({ name: 'session_id' })
  session: Session;

  @Column({ name: 'user_identifier' })
  userIdentifier: string;

  @Column({ name: 'total_cents', type: 'int' })
  totalCents: number;

  @CreateDateColumn({ name: 'confirmed_at' })
  confirmedAt: Date;

  @OneToMany(() => SaleSeat, (ss) => ss.sale)
  saleSeats: SaleSeat[];
}
