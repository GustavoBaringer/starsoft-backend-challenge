import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, IsArray, ArrayMinSize, IsInt, Min } from 'class-validator';

export class CreateReservationDto {
  @ApiProperty({ example: 'uuid-session-id' })
  @IsUUID()
  sessionId: string;

  @ApiProperty({ example: ['user@email.com'] })
  @IsString()
  userIdentifier: string;

  @ApiProperty({ example: [1, 2, 3], description: 'IDs dos assentos (session_seat_id)' })
  @IsArray()
  @ArrayMinSize(1)
  @IsInt({ each: true })
  @Min(1, { each: true })
  sessionSeatIds: number[];
}
