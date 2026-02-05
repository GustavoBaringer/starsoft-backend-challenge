import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ArrayMinSize, IsString, MaxLength } from 'class-validator';

export class CreateSeatsDto {
  @ApiProperty({
    example: [
      'A1',
      'A2',
      'A3',
      'A4',
      'B1',
      'B2',
      'B3',
      'B4',
      'C1',
      'C2',
      'C3',
      'C4',
      'D1',
      'D2',
      'D3',
      'D4',
    ],
    minItems: 16,
  })
  @IsArray()
  @ArrayMinSize(16, { message: 'Mínimo de 16 assentos por sessão' })
  @IsString({ each: true })
  @MaxLength(10, { each: true })
  seatLabels: string[];
}
