import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toBallMessage } from '../realtime/messages';
import { SimulatorService } from '../simulator/simulator.service';
import { buildScoreboard, gameInnings, Scoreboard } from './scoreboard';

@Injectable()
export class MatchesService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly simulator: SimulatorService,
  ) {}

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

  // Scoreboard cache: computed once per new ball, then served from memory.
  // Every fan's page asks for the scoreboard after each ball, so without this
  // the database would get one query per fan per ball.
  private readonly scoreboardCache = new Map<string, Promise<Scoreboard>>();

  onModuleInit() {
    this.simulator.onBall(({ ball }) =>
      this.scoreboardCache.delete(ball.matchId),
    );
  }

  scoreboard(id: string): Promise<Scoreboard> {
    let cached = this.scoreboardCache.get(id);
    if (!cached) {
      cached = this.computeScoreboard(id);
      this.scoreboardCache.set(id, cached);
      cached.catch(() => this.scoreboardCache.delete(id));
      // Safety net: never serve a cached scoreboard older than 3 seconds
      // (e.g. on an instance that does not run the simulator).
      setTimeout(() => {
        if (this.scoreboardCache.get(id) === cached)
          this.scoreboardCache.delete(id);
      }, 3000).unref();
    }
    return cached;
  }

  // Scoreboard of the current game, computed from the stored balls.
  private async computeScoreboard(id: string): Promise<Scoreboard> {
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
