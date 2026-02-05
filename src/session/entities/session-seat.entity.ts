import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Session } from './session.entity';

@Entity('session_seats')
@Unique(['sessionId', 'seatLabel'])
export class SessionSeat {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'session_id' })
  sessionId: string;

  @ManyToOne(() => Session, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: Session;

  @Column({ name: 'seat_label', length: 10 })
  seatLabel: string;

  @Column({ name: 'position_order', type: 'int', default: 0 })
  positionOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
