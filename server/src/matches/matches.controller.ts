import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import {
  DEMO_MATCH_ID,
  SimulatorService,
} from '../simulator/simulator.service';
import { MatchesService } from './matches.service';

@Controller('matches')
export class MatchesController {
  constructor(
    private readonly matches: MatchesService,
    private readonly simulator: SimulatorService,
  ) {}

  @Get()
  list() {
    return this.matches.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.matches.get(id);
  }

  @Get(':id/balls')
  balls(@Param('id') id: string, @Query('since') since?: string) {
    return this.matches.ballsSince(id, since);
  }

  // Admin only. Body: { "action": "next" | "pause" | "resume" } (default "next").
  @Post(':id/simulate')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @Roles(Role.ADMIN)
  async simulate(@Param('id') id: string, @Body() body: { action?: string }) {
    await this.matches.assertExists(id);
    if (id !== DEMO_MATCH_ID) {
      throw new BadRequestException('Only the demo match is simulated');
    }
    const action = body?.action ?? 'next';
    if (action === 'pause') return this.simulator.pause();
    if (action === 'resume') return this.simulator.resume();
    if (action === 'next') return this.simulator.bowlNow();
    throw new BadRequestException('action must be next, pause or resume');
  }
}
