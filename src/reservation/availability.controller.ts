import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ReservationService } from './reservation.service';

@ApiTags('availability')
@Controller()
export class AvailabilityController {
  constructor(private readonly reservationService: ReservationService) {}

  @Get('sessions/:id/availability')
  @ApiOperation({ summary: 'Disponibilidade de assentos por sessão (tempo real)' })
  @ApiResponse({ status: 200, description: 'Listas available, reserved e sold (IDs dos assentos)' })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada' })
  getAvailability(@Param('id', ParseUUIDPipe) id: string) {
    return this.reservationService.getAvailability(id);
  }

  @Get('users/:userIdentifier/purchases')
  @ApiOperation({ summary: 'Histórico de compras do usuário' })
  @ApiResponse({ status: 200, description: 'Lista de vendas' })
  getPurchaseHistory(@Param('userIdentifier') userIdentifier: string) {
    return this.reservationService.getPurchaseHistory(userIdentifier);
  }
}
