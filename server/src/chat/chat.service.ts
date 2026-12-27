import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { LlmService } from '../ai/llm.service';
import { AuthUser } from '../auth/auth.types';
import { MatchesService } from '../matches/matches.service';
import { PrismaService } from '../prisma/prisma.service';
import { WsHub } from '../realtime/ws-hub.service';
import { localModeration, MODERATION_SYSTEM_PROMPT } from './moderation';
import { RateLimiter } from './rate-limiter';

const MAX_LENGTH = 280;

@Injectable()
export class ChatService {
  // 5 messages per 10 seconds per fan (blocked attempts count too).
  private readonly limiter = new RateLimiter(5, 10_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matches: MatchesService,
    private readonly llm: LlmService,
    private readonly hub: WsHub,
  ) {}

  async recent(matchId: string) {
    await this.matches.assertExists(matchId);
    const rows = await this.prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { user: { select: { name: true } } },
    });
    return { messages: rows.reverse().map((m) => this.toApi(m)) };
  }

  async send(matchId: string, user: AuthUser, body: unknown) {
    await this.matches.assertExists(matchId);
    const raw = (body as { text?: unknown } | null)?.text;
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) throw new BadRequestException('text is required');
    if (text.length > MAX_LENGTH) {
      throw new BadRequestException(
        `Message must be at most ${MAX_LENGTH} characters`,
      );
    }

    if (!this.limiter.allow(`${matchId}:${user.id}`)) {
      throw new HttpException(
        'Slow down: at most 5 messages per 10 seconds',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (await this.isAbusive(text)) {
      throw new UnprocessableEntityException('Message blocked by moderation');
    }

    const saved = await this.prisma.chatMessage.create({
      data: { matchId, userId: user.id, text },
      include: { user: { select: { name: true } } },
    });
    const message = this.toApi(saved);
    this.hub.broadcast(matchId, { type: 'chat', ...message });
    return { message };
  }

  // Local word list first (instant), then the LLM for anything subtler.
  // If the LLM is unavailable we fall back to the local result only.
  private async isAbusive(text: string): Promise<boolean> {
    if (localModeration(text)) return true;
    const verdict = await this.llm.complete(
      [
        { role: 'system', content: MODERATION_SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
      { purpose: 'moderation', maxTokens: 3, temperature: 0, timeoutMs: 5000 },
    );
    return verdict?.toUpperCase().startsWith('BLOCK') ?? false;
  }

  private toApi(m: {
    id: number;
    matchId: string;
    userId: string;
    text: string;
    createdAt: Date;
    user: { name: string };
  }) {
    return {
      id: m.id,
      matchId: m.matchId,
      userId: m.userId,
      name: m.user.name,
      text: m.text,
      createdAt: m.createdAt,
    };
  }
}
