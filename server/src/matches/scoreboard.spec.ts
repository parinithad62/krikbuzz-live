import {
  buildScoreboard,
  oversText,
  runRate,
  summarizeInnings,
  BallLike,
} from './scoreboard';

let seq = 0;
function ball(extra: Partial<BallLike>): BallLike {
  seq += 1;
  return {
    seq,
    innings: 1,
    over: 0,
    batter: 'A',
    bowler: 'B',
    runs: 0,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    ...extra,
  };
}

describe('scoreboard', () => {
  it('formats overs from legal balls only', () => {
    expect(oversText(0)).toBe('0.0');
    expect(oversText(9)).toBe('1.3');
    expect(runRate(15, 9)).toBe(10);
  });

  it('adds runs, extras and wickets correctly', () => {
    const balls = [
      ball({ runs: 4 }),
      ball({ extras: 1, extraType: 'wide', isLegal: false }),
      ball({ runs: 6, batter: 'A' }),
      ball({ isWicket: true, wicketType: 'caught' }),
    ];
    const s = summarizeInnings(1, balls);
    expect(s.runs).toBe(11);
    expect(s.wickets).toBe(1);
    expect(s.legalBalls).toBe(3);
    expect(s.overs).toBe('0.3');
    const a = s.batters.find((b) => b.name === 'A')!;
    expect(a.runs).toBe(10);
    expect(a.balls).toBe(3); // the wide is not a ball faced
    expect(a.out).toBe(true);
  });

  it('sets the target in the second innings', () => {
    const balls = [
      ball({ innings: 1, runs: 6 }),
      ball({ innings: 2, runs: 1 }),
    ];
    const board = buildScoreboard(balls);
    expect(board.currentInnings).toBe(2);
    expect(board.target).toBe(7);
    expect(board.lastSeq).toBe(balls[1].seq);
  });
});
