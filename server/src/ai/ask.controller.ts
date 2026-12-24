import { Body, Controller, HttpCode, Ip, Param, Post } from '@nestjs/common';
import { AskService } from './ask.service';

@Controller('matches/:id/ask')
export class AskController {
  constructor(private readonly askService: AskService) {}

  // Body: { question } -> { answer }
  @Post()
  @HttpCode(200)
  ask(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string) {
    return this.askService.ask(id, body, ip);
  }
}
