import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
  ParseUUIDPipe,
  BadRequestException,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ReservationService } from './reservation.service';
import { CreateReservationDto } from './dto/create-reservation.dto';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationController {
  constructor(private readonly reservationService: ReservationService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Chave única para idempotência',
  })
  @ApiOperation({ summary: 'Reservar assentos (válido por 30 segundos)' })
  @ApiResponse({ status: 201, description: 'Reserva criada. Retorna id e expiresAt.' })
  @ApiResponse({ status: 400, description: 'Dados inválidos' })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada' })
  @ApiResponse({ status: 409, description: 'Assentos indisponíveis' })
  create(@Body() dto: CreateReservationDto, @Headers('idempotency-key') idempotencyKey: string) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key é obrigatório');
    }
    return this.reservationService.createReservation(dto, idempotencyKey.trim());
  }

  @Post(':id/confirm-payment')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Chave única para idempotência',
  })
  @ApiOperation({ summary: 'Confirmar pagamento e converter reserva em venda' })
  @ApiResponse({ status: 200, description: 'Pagamento confirmado. Retorna saleId e totalCents.' })
  @ApiResponse({ status: 400, description: 'Reserva expirada ou já confirmada' })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada' })
  @ApiResponse({ status: 409, description: 'Conflito de concorrência' })
  confirmPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('Header Idempotency-Key é obrigatório');
    }
    return this.reservationService.confirmPayment(id, idempotencyKey.trim());
  }
}
