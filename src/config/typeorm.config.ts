import { DataSource, DataSourceOptions } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Session } from '../session/entities/session.entity';
import { SessionSeat } from '../session/entities/session-seat.entity';
import { Reservation } from '../reservation/entities/reservation.entity';
import { ReservationSeat } from '../reservation/entities/reservation-seat.entity';
import { Sale } from '../reservation/entities/sale.entity';
import { SaleSeat } from '../reservation/entities/sale-seat.entity';

const entities = [Session, SessionSeat, Reservation, ReservationSeat, Sale, SaleSeat];

export const typeOrmConfig = {
  inject: [ConfigService],
  useFactory: (config: ConfigService): DataSourceOptions => ({
    type: 'postgres',
    host: config.get<string>('DB_HOST', 'localhost'),
    port: config.get<number>('DB_PORT', 5432),
    username: config.get<string>('DB_USERNAME', 'postgres'),
    password: config.get<string>('DB_PASSWORD', 'postgres'),
    database: config.get<string>('DB_DATABASE', 'cinema'),
    entities,
    migrations: [__dirname + '/../migrations/*{.ts,.js}'],
    synchronize: config.get<string>('NODE_ENV') === 'development',
    logging: config.get<string>('NODE_ENV') === 'development',
  }),
};

const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_DATABASE ?? 'cinema',
  entities,
  migrations: [__dirname + '/../migrations/*{.ts,.js}'],
  synchronize: false,
};

export default new DataSource(dataSourceOptions);
