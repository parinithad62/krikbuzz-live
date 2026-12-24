import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChatService } from './chat.service';

@Controller('matches/:id/chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  recent(@Param('id') id: string) {
    return this.chat.recent(id);
  }

  // Body: { text }. 429 when over the rate limit, 422 when blocked by moderation.
  @Post()
  @UseGuards(AuthGuard)
  send(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    return this.chat.send(id, user, body);
  }
}
