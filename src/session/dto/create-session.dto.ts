import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsInt, Min, IsISO8601 } from 'class-validator';

export class CreateSessionDto {
  @ApiProperty({ example: 'Filme X' })
  @IsString()
  movieName: string;

  @ApiProperty({ example: 'Sala 1' })
  @IsString()
  roomName: string;

  @ApiProperty({ example: '2025-12-01T19:00:00.000Z' })
  @IsISO8601()
  startsAt: string;

  @ApiProperty({ example: 2500, description: 'Preço em centavos (R$ 25,00)' })
  @IsInt()
  @Min(1)
  ticketPriceCents: number;
}
