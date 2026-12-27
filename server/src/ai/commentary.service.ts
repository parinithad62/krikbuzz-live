import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Ball } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WsHub } from '../realtime/ws-hub.service';
import { SimulatorService } from '../simulator/simulator.service';
import {
  COMMENTARY_SYSTEM_PROMPT,
  describeBall,
  templateCommentary,
} from './commentary';
import { LlmService } from './llm.service';

// One line of commentary per ball. It runs AFTER the ball has already been sent
// to fans, in the background, so it can never delay the live feed. When it is
// ready it is saved on the ball and pushed as a separate "commentary" message.
@Injectable()
export class CommentaryService implements OnModuleInit {
  private readonly logger = new Logger(CommentaryService.name);

  constructor(
    private readonly simulator: SimulatorService,
    private readonly llm: LlmService,
    private readonly prisma: PrismaService,
    private readonly hub: WsHub,
  ) {}

  onModuleInit() {
    this.simulator.onBall(({ ball }) => {
      this.comment(ball).catch((err) =>
        this.logger.warn(
          `commentary failed for seq ${ball.seq}: ${String(err)}`,
        ),
      );
    });
  }

  async comment(ball: Ball) {
    // Save LLM quota: only call the LLM while someone is watching.
    let text: string | null = null;
    if (this.hub.connectionCount(ball.matchId) > 0) {
      text = await this.llm.complete(
        [
          { role: 'system', content: COMMENTARY_SYSTEM_PROMPT },
          { role: 'user', content: describeBall(ball) },
        ],
        {
          purpose: 'commentary',
          maxTokens: 60,
          temperature: 0.8,
          timeoutMs: 4000,
        },
      );
    }
    if (!text) text = templateCommentary(ball);
    text = text.replace(/\s+/g, ' ').slice(0, 200);

    await this.prisma.ball.update({
      where: { id: ball.id },
      data: { commentary: text },
    });
    this.hub.broadcast(ball.matchId, {
      type: 'commentary',
      matchId: ball.matchId,
      seq: ball.seq,
      text,
    });
  }
}
