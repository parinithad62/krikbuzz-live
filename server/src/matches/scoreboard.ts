// Pure scoreboard maths from stored balls. Used by the API, the WebSocket
// messages and "Ask the match", so every number comes from the same place.
import {
  BALLS_PER_OVER,
  OVERS_PER_INNINGS,
  teamsFor,
} from '../simulator/cricket';

export interface BallLike {
  seq: number;
  innings: number;
  over: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: string | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  howOut: string | null;
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
}

export interface InningsSummary {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // "4.3" = 4 overs and 3 legal balls
  runRate: number; // runs per over, 2 decimals
  extras: number;
  batters: BatterLine[];
  bowlers: BowlerLine[];
}

export function oversText(legalBalls: number): string {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

export function runRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Math.round((runs / (legalBalls / BALLS_PER_OVER)) * 100) / 100;
}

export function summarizeInnings(
  innings: number,
  balls: BallLike[],
): InningsSummary {
  const { batting, bowling } = teamsFor(innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  const batters = new Map<string, BatterLine>();
  const bowlers = new Map<string, BowlerLine>();

  for (const b of balls) {
    if (b.innings !== innings) continue;
    runs += b.runs + b.extras;
    extras += b.extras;
    if (b.isLegal) legalBalls += 1;
    if (b.isWicket) wickets += 1;

    const bat = batters.get(b.batter) ?? {
      name: b.batter,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      howOut: null,
    };
    bat.runs += b.runs;
    if (b.extraType !== 'wide') bat.balls += 1; // a wide is not a ball faced
    if (b.runs === 4) bat.fours += 1;
    if (b.runs === 6) bat.sixes += 1;
    if (b.isWicket) {
      bat.out = true;
      bat.howOut = b.wicketType;
    }
    batters.set(b.batter, bat);

    const bowl = bowlers.get(b.bowler) ?? {
      name: b.bowler,
      legalBalls: 0,
      overs: '0.0',
      runs: 0,
      wickets: 0,
    };
    bowl.runs += b.runs + b.extras;
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket && b.wicketType !== 'run out') bowl.wickets += 1;
    bowl.overs = oversText(bowl.legalBalls);
    bowlers.set(b.bowler, bowl);
  }

  return {
    innings,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    runs,
    wickets,
    legalBalls,
    overs: oversText(legalBalls),
    runRate: runRate(runs, legalBalls),
    extras,
    batters: [...batters.values()],
    bowlers: [...bowlers.values()],
  };
}

// The game containing `innings`: game 1 = innings 1-2, game 2 = innings 3-4, ...
export function gameInnings(innings: number): [number, number] {
  const first = innings % 2 === 1 ? innings : innings - 1;
  return [first, first + 1];
}

export interface Scoreboard {
  oversPerInnings: number;
  currentInnings: number;
  target: number | null;
  innings: InningsSummary[];
  lastSeq: number;
}

// Scoreboard for the current game, from that game's balls (ordered by seq).
export function buildScoreboard(balls: BallLike[]): Scoreboard {
  if (balls.length === 0) {
    return {
      oversPerInnings: OVERS_PER_INNINGS,
      currentInnings: 1,
      target: null,
      innings: [],
      lastSeq: 0,
    };
  }
  const last = balls[balls.length - 1];
  const [first, second] = gameInnings(last.innings);
  const summaries = [summarizeInnings(first, balls)];
  if (last.innings === second) summaries.push(summarizeInnings(second, balls));
  return {
    oversPerInnings: OVERS_PER_INNINGS,
    currentInnings: last.innings,
    target: last.innings === second ? summaries[0].runs + 1 : null,
    innings: summaries,
    lastSeq: last.seq,
  };
}
