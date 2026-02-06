import { MigrationInterface, QueryRunner } from "typeorm";

export class SchemaSync1770343276490 implements MigrationInterface {
    name = 'SchemaSync1770343276490'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "session_seats" ("id" SERIAL NOT NULL, "session_id" uuid NOT NULL, "seat_label" character varying(10) NOT NULL, "position_order" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_01e14858a033a897c864f868e94" UNIQUE ("session_id", "seat_label"), CONSTRAINT "PK_534abf99898c7dab6133fd892fc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "movie_name" character varying NOT NULL, "room_name" character varying NOT NULL, "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ticket_price_cents" integer NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "reservation_seats" ("id" SERIAL NOT NULL, "reservation_id" uuid NOT NULL, "session_seat_id" integer NOT NULL, CONSTRAINT "PK_a8e72d786e30dcfdb3d44eccf95" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."reservations_status_enum" AS ENUM('ACTIVE', 'CONFIRMED', 'EXPIRED')`);
        await queryRunner.query(`CREATE TABLE "reservations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "session_id" uuid NOT NULL, "user_identifier" character varying NOT NULL, "status" "public"."reservations_status_enum" NOT NULL DEFAULT 'ACTIVE', "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "idempotency_key" character varying, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_6b0a68b6082ee14612e6b5cbc44" UNIQUE ("idempotency_key"), CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sale_seats" ("id" SERIAL NOT NULL, "sale_id" uuid NOT NULL, "session_seat_id" integer NOT NULL, CONSTRAINT "PK_6151debe3a186d4a3f5db1c6ca7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sales" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "reservation_id" uuid NOT NULL, "session_id" uuid NOT NULL, "user_identifier" character varying NOT NULL, "total_cents" integer NOT NULL, "confirmed_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "session_seats" ADD CONSTRAINT "FK_0d1db917c920f49166827db24a6" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservation_seats" ADD CONSTRAINT "FK_98dc2825365623eaf629d5e7074" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservation_seats" ADD CONSTRAINT "FK_9af83bc37f87f5a917e9cc394a1" FOREIGN KEY ("session_seat_id") REFERENCES "session_seats"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reservations" ADD CONSTRAINT "FK_b069fceb9fa6d2959cd58ba5dfc" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sale_seats" ADD CONSTRAINT "FK_cd29d33b04a5eadc7d952c3646e" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sale_seats" ADD CONSTRAINT "FK_c5313a95507ca1c86857f1ab727" FOREIGN KEY ("session_seat_id") REFERENCES "session_seats"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_50780cf24053118938ecf2502d3" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sales" ADD CONSTRAINT "FK_b326b11849693b64c1f87284384" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_b326b11849693b64c1f87284384"`);
        await queryRunner.query(`ALTER TABLE "sales" DROP CONSTRAINT "FK_50780cf24053118938ecf2502d3"`);
        await queryRunner.query(`ALTER TABLE "sale_seats" DROP CONSTRAINT "FK_c5313a95507ca1c86857f1ab727"`);
        await queryRunner.query(`ALTER TABLE "sale_seats" DROP CONSTRAINT "FK_cd29d33b04a5eadc7d952c3646e"`);
        await queryRunner.query(`ALTER TABLE "reservations" DROP CONSTRAINT "FK_b069fceb9fa6d2959cd58ba5dfc"`);
        await queryRunner.query(`ALTER TABLE "reservation_seats" DROP CONSTRAINT "FK_9af83bc37f87f5a917e9cc394a1"`);
        await queryRunner.query(`ALTER TABLE "reservation_seats" DROP CONSTRAINT "FK_98dc2825365623eaf629d5e7074"`);
        await queryRunner.query(`ALTER TABLE "session_seats" DROP CONSTRAINT "FK_0d1db917c920f49166827db24a6"`);
        await queryRunner.query(`DROP TABLE "sales"`);
        await queryRunner.query(`DROP TABLE "sale_seats"`);
        await queryRunner.query(`DROP TABLE "reservations"`);
        await queryRunner.query(`DROP TYPE "public"."reservations_status_enum"`);
        await queryRunner.query(`DROP TABLE "reservation_seats"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP TABLE "session_seats"`);
    }

}
