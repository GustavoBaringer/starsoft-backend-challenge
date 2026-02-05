import { Controller, Post, Get, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SessionService } from './session.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { CreateSeatsDto } from './dto/create-seats.dto';

@ApiTags('sessions')
@Controller('sessions')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  @ApiOperation({ summary: 'Criar sessão de cinema' })
  @ApiResponse({ status: 201, description: 'Sessão criada' })
  @ApiResponse({ status: 400, description: 'Dados inválidos' })
  create(@Body() dto: CreateSessionDto) {
    return this.sessionService.create(dto);
  }

  @Post(':id/seats')
  @ApiOperation({ summary: 'Definir assentos da sessão (mínimo 16)' })
  @ApiResponse({ status: 201, description: 'Assentos criados' })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada' })
  @ApiResponse({ status: 400, description: 'Validação (mínimo 16 assentos)' })
  addSeats(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateSeatsDto): Promise<void> {
    return this.sessionService.addSeats(id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar sessão por ID' })
  @ApiResponse({ status: 200, description: 'Sessão encontrada' })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada' })
  getById(@Param('id', ParseUUIDPipe) id: string) {
    return this.sessionService.getById(id);
  }
}
