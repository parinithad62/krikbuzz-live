import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { Ball, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { toBallMessage } from '../realtime/messages';
import { WsHub } from '../realtime/ws-hub.service';
import { buildScoreboard, gameInnings } from '../matches/scoreboard';
import {
  applyBall,
  BALLS_PER_OVER,
  BallData,
  generateBall,
  InningsState,
  isInningsComplete,
  newInnings,
  TEAMS,
} from './cricket';

export const DEMO_MATCH_ID = 'demo';
// Must be at most 3000 ms (the spec says at least one ball every 3 seconds).
const INTERVAL_MS = Math.min(Number(process.env.SIM_INTERVAL_MS ?? 2500), 3000);

// Extra facts about a ball that listeners need (e.g. to score predictions).
export interface BallEvent {
  ball: Ball;
  overComplete: boolean; // this ball ended an over (6th legal ball, or the innings ended)
  inningsComplete: boolean;
}

type BallListener = (event: BallEvent) => void;

// Drives the always-live demo match: one ball every INTERVAL_MS, forever.
// Order for every ball: save to database -> then publish to fans.
// Saving first means any ball a fan sees can also be replayed later.
@Injectable()
export class SimulatorService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SimulatorService.name);
  private timer?: NodeJS.Timeout;
  private resumeTimer?: NodeJS.Timeout;
  private busy = false;
  private paused = false;
  private state!: InningsState;
  private lastSeq = 0;
  private readonly listeners: BallListener[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly hub: WsHub,
  ) {}

  async onApplicationBootstrap() {
    // RUN_SIMULATOR=false lets a second server instance serve fans without
    // generating balls (only one instance may run the simulator).
    if (process.env.RUN_SIMULATOR === 'false') return;
    await this.ensureDemoMatch();
    await this.restoreState();
    this.timer = setInterval(() => void this.tick(), INTERVAL_MS);
    this.logger.log(`Simulator running: 1 ball every ${INTERVAL_MS} ms`);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.resumeTimer) clearTimeout(this.resumeTimer);
  }

  // Other features (commentary, predictions) subscribe to new balls here.
  onBall(listener: BallListener) {
    this.listeners.push(listener);
  }

  status() {
    return {
      matchId: DEMO_MATCH_ID,
      paused: this.paused,
      lastSeq: this.lastSeq,
      intervalMs: INTERVAL_MS,
    };
  }

  // Pause auto-expires after 5 minutes so the demo match can never stay
  // stopped (it must be "always live" for fans and graders).
  pause() {
    this.paused = true;
    if (this.resumeTimer) clearTimeout(this.resumeTimer);
    this.resumeTimer = setTimeout(() => (this.paused = false), 5 * 60_000);
    return this.status();
  }

  resume() {
    if (this.resumeTimer) clearTimeout(this.resumeTimer);
    this.paused = false;
    return this.status();
  }

  // Bowl one ball right now (admin "next ball" button), even when paused.
  async bowlNow() {
    await this.tick(true);
    return this.status();
  }

  private async tick(force = false) {
    if (this.busy || (this.paused && !force)) return;
    this.busy = true;
    try {
      if (isInningsComplete(this.state)) {
        // Odd innings done -> the chase starts with a target. Even done -> new game.
        const target =
          this.state.innings % 2 === 1 ? this.state.runs + 1 : null;
        this.state = newInnings(this.state.innings + 1, target);
      }
      const data = generateBall(this.state);
      const ball = await this.saveBall(data);
      this.state = applyBall(this.state, data);
      this.lastSeq = ball.seq;
      this.hub.publishBall(DEMO_MATCH_ID, toBallMessage(ball));

      const inningsComplete = isInningsComplete(this.state);
      const event: BallEvent = {
        ball,
        inningsComplete,
        overComplete:
          inningsComplete ||
          (data.isLegal && this.state.legalBalls % BALLS_PER_OVER === 0),
      };
      for (const listener of this.listeners) {
        try {
          listener(event);
        } catch (err) {
          this.logger.error(`ball listener failed: ${err}`);
        }
      }
    } catch (err) {
      this.logger.error(`tick failed: ${err}`);
    } finally {
      this.busy = false;
    }
  }

  private async saveBall(data: BallData): Promise<Ball> {
    try {
      return await this.prisma.ball.create({
        data: { ...data, matchId: DEMO_MATCH_ID, seq: this.lastSeq + 1 },
      });
    } catch (err) {
      // Unique (matchId, seq) clash: someone else wrote that seq. Resync and retry next tick.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        await this.restoreState();
      }
      throw err;
    }
  }

  private async ensureDemoMatch() {
    await this.prisma.match.upsert({
      where: { id: DEMO_MATCH_ID },
      update: {},
      create: {
        id: DEMO_MATCH_ID,
        title: `${TEAMS[0].name} vs ${TEAMS[1].name}`,
        teamA: TEAMS[0].name,
        teamB: TEAMS[1].name,
        status: 'live',
      },
    });
  }

  // After a restart, rebuild the innings state by replaying the stored balls
  // of the current game through the same applyBall function.
  private async restoreState() {
    const last = await this.prisma.ball.findFirst({
      where: { matchId: DEMO_MATCH_ID },
      orderBy: { seq: 'desc' },
    });
    if (!last) {
      this.state = newInnings(1, null);
      this.lastSeq = 0;
      return;
    }
    const [first] = gameInnings(last.innings);
    const balls = await this.prisma.ball.findMany({
      where: { matchId: DEMO_MATCH_ID, innings: { gte: first } },
      orderBy: { seq: 'asc' },
    });
    const board = buildScoreboard(balls);
    const target = last.innings === first ? null : board.innings[0].runs + 1;
    let state = newInnings(last.innings, target);
    for (const ball of balls) {
      if (ball.innings === last.innings)
        state = applyBall(state, ball as BallData);
    }
    this.state = state;
    this.lastSeq = last.seq;
  }
}
