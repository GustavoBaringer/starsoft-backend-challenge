import { DataSource } from 'typeorm';
import { Session } from '../session/entities/session.entity';
import { SessionSeat } from '../session/entities/session-seat.entity';
import { Reservation } from '../reservation/entities/reservation.entity';
import { ReservationSeat } from '../reservation/entities/reservation-seat.entity';
import { Sale } from '../reservation/entities/sale.entity';
import { SaleSeat } from '../reservation/entities/sale-seat.entity';

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_DATABASE ?? 'cinema',
  entities: [Session, SessionSeat, Reservation, ReservationSeat, Sale, SaleSeat],
  migrations: [__dirname + '/../migrations/*{.ts,.js}'],
  synchronize: false,
});
