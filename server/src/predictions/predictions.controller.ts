import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { PredictionsService } from './predictions.service';

@Controller('matches/:id')
export class PredictionsController {
  constructor(private readonly predictions: PredictionsService) {}

  // Body: { innings, over, bucket } with bucket "0-5" | "6-10" | "11+".
  @Post('predictions')
  @UseGuards(AuthGuard)
  create(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    return this.predictions.create(id, user, body);
  }

  @Get('predictions/me')
  @UseGuards(AuthGuard)
  mine(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.predictions.mine(id, user);
  }

  @Get('leaderboard')
  leaderboard(@Param('id') id: string) {
    return this.predictions.leaderboard(id);
  }
}
