import { Ball } from '@prisma/client';
import { templateCommentary } from './commentary';
import { buildMatchFacts, numbersAreGrounded } from './match-facts';

function ball(seq: number, extra: Partial<Ball> = {}): Ball {
  return {
    id: seq,
    matchId: 'demo',
    seq,
    innings: 1,
    over: 0,
    ballInOver: seq,
    batter: 'Arjun Rao',
    bowler: 'Bala Murugan',
    runs: 4,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    commentary: null,
    createdAt: new Date(),
    ...extra,
  };
}

describe('Ask the match guardrails', () => {
  const facts = buildMatchFacts('A vs B', [ball(1), ball(2, { runs: 6 })]);

  it('computes the top scorer in code', () => {
    expect(facts).toContain(
      'Top scorer this game: Arjun Rao (Bengaluru Blazers) with 10 runs.',
    );
  });

  it('accepts answers whose numbers all come from the facts', () => {
    expect(
      numbersAreGrounded('Arjun Rao is the top scorer with 10 runs.', facts),
    ).toBe(true);
  });

  it('rejects answers with an invented number', () => {
    expect(numbersAreGrounded('Arjun Rao has 57 runs.', facts)).toBe(false);
  });
});

describe('template commentary', () => {
  it('describes a six and a wicket', () => {
    expect(templateCommentary(ball(1, { runs: 6 }))).toContain('SIX');
    expect(
      templateCommentary(
        ball(1, { runs: 0, isWicket: true, wicketType: 'bowled' }),
      ),
    ).toContain('OUT');
  });
});
