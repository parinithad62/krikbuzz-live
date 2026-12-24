import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toBallMessage } from '../realtime/messages';
import { buildScoreboard, gameInnings } from './scoreboard';

@Injectable()
export class MatchesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const matches = await this.prisma.match.findMany({
      orderBy: { createdAt: 'asc' },
    });
    const withScores = await Promise.all(
      matches.map(async (m) => ({
        ...m,
        scoreboard: await this.scoreboard(m.id),
      })),
    );
    return { matches: withScores };
  }

  async get(id: string) {
    const match = await this.prisma.match.findUnique({ where: { id } });
    if (!match) throw new NotFoundException('Match not found');
    return { match, scoreboard: await this.scoreboard(id) };
  }

  // Every ball after `since`, in seq order (used by clients to catch up over HTTP).
  async ballsSince(id: string, sinceRaw: string | undefined) {
    const since =
      sinceRaw === undefined || sinceRaw === '' ? 0 : Number(sinceRaw);
    if (!Number.isInteger(since) || since < 0) {
      throw new BadRequestException('since must be a non-negative integer');
    }
    await this.assertExists(id);
    const balls = await this.prisma.ball.findMany({
      where: { matchId: id, seq: { gt: since } },
      orderBy: { seq: 'asc' },
    });
    return { balls: balls.map(toBallMessage) };
  }

  // Scoreboard of the current game, computed from the stored balls.
  async scoreboard(id: string) {
    const last = await this.prisma.ball.findFirst({
      where: { matchId: id },
      orderBy: { seq: 'desc' },
    });
    if (!last) return buildScoreboard([]);
    const [first] = gameInnings(last.innings);
    const balls = await this.prisma.ball.findMany({
      where: { matchId: id, innings: { gte: first } },
      orderBy: { seq: 'asc' },
    });
    return buildScoreboard(balls);
  }

  async assertExists(id: string) {
    const match = await this.prisma.match.findUnique({ where: { id } });
    if (!match) throw new NotFoundException('Match not found');
    return match;
  }
}
