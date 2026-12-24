import {
  applyBall,
  BallData,
  generateBall,
  isInningsComplete,
  newInnings,
  OVERS_PER_INNINGS,
} from './cricket';

function legal(runs: number, extra: Partial<BallData> = {}): BallData {
  return {
    innings: 1,
    over: 0,
    ballInOver: 1,
    batter: 'x',
    bowler: 'y',
    runs,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    ...extra,
  };
}

describe('cricket state', () => {
  it('counts runs and legal balls, but not wides as balls', () => {
    let s = newInnings(1, null);
    s = applyBall(s, legal(4));
    s = applyBall(
      s,
      legal(0, { runs: 0, extras: 1, extraType: 'wide', isLegal: false }),
    );
    expect(s.runs).toBe(5);
    expect(s.legalBalls).toBe(1);
  });

  it('swaps strike on a single and at the end of an over', () => {
    let s = newInnings(1, null);
    s = applyBall(s, legal(1));
    expect(s.striker).toBe(1);
    for (let i = 0; i < 5; i++) s = applyBall(s, legal(0));
    // 6 legal balls: over ends, batters swap ends again
    expect(s.striker).toBe(0);
  });

  it('brings in the next batter after a wicket', () => {
    let s = newInnings(1, null);
    s = applyBall(s, legal(0, { isWicket: true, wicketType: 'bowled' }));
    expect(s.wickets).toBe(1);
    expect(s.striker).toBe(2);
    expect(s.nextBatter).toBe(3);
  });

  it('ends the innings after the last over or when the target is reached', () => {
    let s = newInnings(1, null);
    for (let i = 0; i < OVERS_PER_INNINGS * 6; i++) s = applyBall(s, legal(0));
    expect(isInningsComplete(s)).toBe(true);

    let chase = newInnings(2, 5);
    chase = applyBall(chase, legal(4));
    expect(isInningsComplete(chase)).toBe(false);
    chase = applyBall(chase, legal(1));
    expect(isInningsComplete(chase)).toBe(true);
  });

  it('generates a legal ball numbered within the over', () => {
    const s = newInnings(1, null);
    const ball = generateBall(s, () => 0.5); // 0.5 -> legal, 1 run
    expect(ball.isLegal).toBe(true);
    expect(ball.over).toBe(0);
    expect(ball.ballInOver).toBe(1);
  });
});
