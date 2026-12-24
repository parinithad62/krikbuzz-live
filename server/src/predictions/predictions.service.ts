import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { MatchesService } from '../matches/matches.service';
import { PrismaService } from '../prisma/prisma.service';
import { WsHub } from '../realtime/ws-hub.service';
import { OVERS_PER_INNINGS } from '../simulator/cricket';
import { BallEvent, SimulatorService } from '../simulator/simulator.service';
import { bucketFor, isBucket, pointsFor } from './scoring';

@Injectable()
export class PredictionsService implements OnModuleInit {
  private readonly logger = new Logger(PredictionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matches: MatchesService,
    private readonly simulator: SimulatorService,
    private readonly hub: WsHub,
  ) {}

  onModuleInit() {
    // When an over finishes, score every prediction for it.
    this.simulator.onBall((event: BallEvent) => {
      if (!event.overComplete) return;
      const { matchId, innings, over } = event.ball;
      this.scoreOver(matchId, innings, over).catch((err) =>
        this.logger.error(`scoring failed: ${String(err)}`),
      );
    });
  }

  // Rules: the over must not have started yet (no ball bowled in it), it must be
  // in the current innings or the next one, and one prediction per fan per over.
  async create(matchId: string, user: AuthUser, body: unknown) {
    await this.matches.assertExists(matchId);
    const input = (body ?? {}) as Record<string, unknown>;
    const innings = Number(input.innings);
    const over = Number(input.over);
    if (!Number.isInteger(innings) || innings < 1) {
      throw new BadRequestException('innings must be a positive integer');
    }
    if (!Number.isInteger(over) || over < 0 || over >= OVERS_PER_INNINGS) {
      throw new BadRequestException(
        `over must be 0 to ${OVERS_PER_INNINGS - 1}`,
      );
    }
    if (!isBucket(input.bucket)) {
      throw new BadRequestException('bucket must be "0-5", "6-10" or "11+"');
    }

    const last = await this.prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
    });
    const currentInnings = last?.innings ?? 1;
    if (innings < currentInnings || innings > currentInnings + 1) {
      throw new ConflictException('Predictions are closed for that innings');
    }
    const started = await this.prisma.ball.findFirst({
      where: { matchId, innings, over },
      select: { id: true },
    });
    if (started)
      throw new ConflictException(
        'That over has already started: predictions are locked',
      );

    try {
      const prediction = await this.prisma.prediction.create({
        data: { matchId, userId: user.id, innings, over, bucket: input.bucket },
      });
      return { prediction };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('You already predicted this over');
      }
      throw err;
    }
  }

  async mine(matchId: string, user: AuthUser) {
    const predictions = await this.prisma.prediction.findMany({
      where: { matchId, userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { predictions };
  }

  async leaderboard(matchId: string) {
    await this.matches.assertExists(matchId);
    const rows = await this.prisma.prediction.groupBy({
      by: ['userId'],
      where: { matchId, points: { not: null } },
      _sum: { points: true },
      _count: { _all: true },
      orderBy: { _sum: { points: 'desc' } },
      take: 20,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: rows.map((r) => r.userId) } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return {
      leaderboard: rows.map((r, i) => ({
        rank: i + 1,
        userId: r.userId,
        name: names.get(r.userId) ?? 'Fan',
        points: r._sum.points ?? 0,
        predictions: r._count._all,
      })),
    };
  }

  async scoreOver(matchId: string, innings: number, over: number) {
    const balls = await this.prisma.ball.findMany({
      where: { matchId, innings, over },
      orderBy: { seq: 'asc' },
    });
    if (balls.length === 0) return;
    const runs = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    const firstBallAt = balls[0].createdAt;

    // Only predictions made before the first ball count (closes the tiny race
    // where a prediction is saved while the first ball is being saved).
    const predictions = await this.prisma.prediction.findMany({
      where: { matchId, innings, over, points: null },
    });
    await this.prisma.$transaction(
      predictions.map((p) =>
        this.prisma.prediction.update({
          where: { id: p.id },
          data: {
            points:
              p.createdAt < firstBallAt && isBucket(p.bucket)
                ? pointsFor(p.bucket, runs)
                : 0,
          },
        }),
      ),
    );

    this.hub.broadcast(matchId, {
      type: 'over_result',
      matchId,
      innings,
      over,
      runs,
      bucket: bucketFor(runs),
      predictionsScored: predictions.length,
    });
    this.hub.broadcast(matchId, {
      type: 'leaderboard',
      ...(await this.leaderboard(matchId)),
    });
  }
}
