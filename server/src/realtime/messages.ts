import { Ball } from '@prisma/client';

// The JSON sent to clients for every delivery. `type` and `seq` are required by the contract.
export function toBallMessage(ball: Ball) {
  return {
    type: 'ball' as const,
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    commentary: ball.commentary,
    createdAt: ball.createdAt,
  };
}

export type BallMessage = ReturnType<typeof toBallMessage>;
