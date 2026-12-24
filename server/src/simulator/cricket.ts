// Pure cricket logic: no database, no timers. Easy to unit test.
//
// Conventions used everywhere in the app:
// - `innings` keeps increasing forever (1, 2, 3, 4, ...). Innings 1+2 are game 1,
//   3+4 are game 2, and so on. That is how the demo match "loops forever".
// - `over` is 0-based, like cricket notation: the first over is over 0 (balls 0.1 to 0.6).
// - Wides and no-balls are not legal balls: they don't count toward the over.

export const OVERS_PER_INNINGS = Number(process.env.OVERS_PER_INNINGS ?? 5);
export const BALLS_PER_OVER = 6;

export interface Team {
  name: string;
  batters: string[]; // batting order, 11 players
  bowlers: string[]; // bowlers rotate one over each
}

// Fictional teams and players.
export const TEAMS: [Team, Team] = [
  {
    name: 'Bengaluru Blazers',
    batters: [
      'Arjun Rao',
      'Vikram Iyer',
      'Kiran Shetty',
      'Rahul Menon',
      'Sameer Khan',
      'Dev Patil',
      'Nikhil Gowda',
      'Imran Shaikh',
      'Pranav Joshi',
      'Tejas Naik',
      'Manoj Hegde',
    ],
    bowlers: [
      'Tejas Naik',
      'Manoj Hegde',
      'Pranav Joshi',
      'Imran Shaikh',
      'Dev Patil',
    ],
  },
  {
    name: 'Chennai Chargers',
    batters: [
      'Karthik Raman',
      'Suresh Babu',
      'Ashwin Kumar',
      'Vijay Anand',
      'Ravi Teja',
      'Gautam Pillai',
      'Harish Nair',
      'Lokesh Varma',
      'Mohan Das',
      'Ajay Krishnan',
      'Bala Murugan',
    ],
    bowlers: [
      'Bala Murugan',
      'Ajay Krishnan',
      'Mohan Das',
      'Lokesh Varma',
      'Harish Nair',
    ],
  },
];

// The fields of a delivery (same names as the Ball table).
export interface BallData {
  innings: number;
  over: number;
  ballInOver: number; // legal balls bowled in this over after this delivery (1-6)
  batter: string;
  bowler: string;
  runs: number; // runs off the bat
  extras: number; // wide / no-ball runs
  extraType: 'wide' | 'noball' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
}

export interface InningsState {
  innings: number;
  battingTeam: Team;
  bowlingTeam: Team;
  runs: number;
  wickets: number;
  legalBalls: number;
  striker: number; // index into battingTeam.batters
  nonStriker: number;
  nextBatter: number;
  target: number | null; // runs needed to win (second innings of a game only)
}

export function teamsFor(innings: number): { batting: Team; bowling: Team } {
  // Odd innings: team 0 bats first. Even innings: team 1 chases.
  return innings % 2 === 1
    ? { batting: TEAMS[0], bowling: TEAMS[1] }
    : { batting: TEAMS[1], bowling: TEAMS[0] };
}

export function newInnings(
  innings: number,
  target: number | null,
): InningsState {
  const { batting, bowling } = teamsFor(innings);
  return {
    innings,
    battingTeam: batting,
    bowlingTeam: bowling,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    striker: 0,
    nonStriker: 1,
    nextBatter: 2,
    target,
  };
}

export function isInningsComplete(s: InningsState): boolean {
  return (
    s.wickets >= 10 ||
    s.legalBalls >= OVERS_PER_INNINGS * BALLS_PER_OVER ||
    (s.target !== null && s.runs >= s.target)
  );
}

// Update the state with one delivery. Used both for live balls and to rebuild
// the state from the database after a restart, so it must only use the ball data.
export function applyBall(s: InningsState, ball: BallData): InningsState {
  const next = { ...s };
  next.runs += ball.runs + ball.extras;
  if (ball.isLegal) next.legalBalls += 1;

  if (ball.isWicket) {
    next.wickets += 1;
    if (next.wickets < 10) {
      next.striker = next.nextBatter;
      next.nextBatter += 1;
    }
  } else if (ball.runs % 2 === 1) {
    [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
  }

  // End of over: batters swap ends.
  if (ball.isLegal && next.legalBalls % BALLS_PER_OVER === 0) {
    [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
  }
  return next;
}

// Pick a random outcome for the next delivery. `rand` returns 0..1 (Math.random in prod).
export function generateBall(
  s: InningsState,
  rand: () => number = Math.random,
): BallData {
  const over = Math.floor(s.legalBalls / BALLS_PER_OVER);
  const legalInOver = s.legalBalls % BALLS_PER_OVER;
  const base = {
    innings: s.innings,
    over,
    batter: s.battingTeam.batters[s.striker],
    bowler: s.bowlingTeam.bowlers[over % s.bowlingTeam.bowlers.length],
  };

  const r = rand();
  if (r < 0.03) {
    return {
      ...base,
      ballInOver: legalInOver,
      runs: 0,
      extras: 1,
      extraType: 'wide',
      isLegal: false,
      isWicket: false,
      wicketType: null,
    };
  }
  if (r < 0.04) {
    const batRuns = pick([0, 1, 4], rand);
    return {
      ...base,
      ballInOver: legalInOver,
      runs: batRuns,
      extras: 1,
      extraType: 'noball',
      isLegal: false,
      isWicket: false,
      wicketType: null,
    };
  }

  const legal = {
    ...base,
    ballInOver: legalInOver + 1,
    extras: 0,
    extraType: null,
    isLegal: true,
  };
  const o = rand();
  if (o < 0.05) {
    const wicketType = pick(['bowled', 'caught', 'lbw', 'run out'], rand);
    return { ...legal, runs: 0, isWicket: true, wicketType };
  }
  // Cumulative chances for runs off the bat.
  const runs =
    o < 0.4 ? 0 : o < 0.72 ? 1 : o < 0.82 ? 2 : o < 0.84 ? 3 : o < 0.95 ? 4 : 6;
  return { ...legal, runs, isWicket: false, wicketType: null };
}

function pick<T>(items: T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length) % items.length];
}
