import type { Ball, MatchInfo, Scoreboard } from '../api';
import { teamCode, teamColor } from '../cricket';
import type { ConnectionState } from '../useMatchFeed';
import { BallMark } from './BallMark';

interface Props {
  match: MatchInfo | null;
  scoreboard: Scoreboard | null;
  balls: Ball[];
  connection: ConnectionState;
}

// The TV-style score strip: who's batting, the score, the chase, this over,
// and who is at the crease. Everything comes from the server's scoreboard.
export function Scorebug({ match, scoreboard, balls, connection }: Props) {
  const current = scoreboard?.innings[scoreboard.innings.length - 1];
  const previous = scoreboard && scoreboard.innings.length > 1 ? scoreboard.innings[0] : null;

  if (!scoreboard || !current) {
    return (
      <section className="scorebug scorebug-empty" aria-label="Score">
        <p>{scoreboard ? 'The next game is about to start.' : 'Loading the score…'}</p>
      </section>
    );
  }

  const latest = balls[0];
  const thisOver = latest
    ? balls.filter((b) => b.innings === latest.innings && b.over === latest.over).reverse()
    : [];
  const ballsLeft = scoreboard.oversPerInnings * 6 - current.legalBalls;
  const need = scoreboard.target !== null ? scoreboard.target - current.runs : null;
  const atCrease = current.batters.filter((b) => !b.out).slice(-2);
  const bowler = latest ? current.bowlers.find((b) => b.name === latest.bowler) : undefined;
  const game = Math.ceil(scoreboard.currentInnings / 2);

  let equation = `${previous ? '' : 'First innings. '}Run rate ${current.runRate.toFixed(2)}`;
  if (need !== null && need > 0) {
    const rrr = ballsLeft > 0 ? ((need / ballsLeft) * 6).toFixed(2) : '–';
    equation = `${teamCode(current.battingTeam)} need ${need} off ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}. Required rate ${rrr}`;
  } else if (need !== null && need <= 0) {
    equation = `${current.battingTeam} have won it. Next game starts shortly.`;
  }

  return (
    <section className="scorebug" aria-label="Score" style={{ ['--team' as string]: teamColor(current.battingTeam) }}>
      <div className="bug-main">
        <div className="bug-team">
          <span className="bug-code">{teamCode(current.battingTeam)}</span>
          <span className="bug-name">{current.battingTeam}</span>
        </div>
        <p className="bug-score" aria-live="polite">
          {current.runs}
          <span className="bug-wkts">/{current.wickets}</span>
        </p>
        <p className="bug-overs">
          {current.overs}
          <span> ov</span>
        </p>
        <span className={`bug-live ${connection}`} role="status">
          {connection === 'live' ? 'Live' : connection === 'reconnecting' ? 'Reconnecting' : 'Connecting'}
        </span>
      </div>

      <div className="bug-sub">
        <p className="bug-equation">{equation}</p>
        {previous && (
          <p className="bug-prev">
            {previous.battingTeam} {previous.runs}/{previous.wickets} ({previous.overs})
          </p>
        )}
      </div>

      <div className="bug-detail">
        <div className="bug-over" aria-label="This over">
          <span className="bug-label">This over</span>
          <div className="bug-over-balls">
            {thisOver.length === 0 ? <span className="muted">Waiting for the first ball</span> : thisOver.map((b) => <BallMark key={b.seq} ball={b} size="sm" />)}
          </div>
        </div>
        <div className="bug-crease" aria-label="At the crease">
          {atCrease.map((b) => (
            <p key={b.name}>
              <span className="who">
                {b.name}
                {latest?.batter === b.name && <span className="striker" aria-label="on strike">*</span>}
              </span>
              <span className="fig">
                {b.runs} <small>({b.balls})</small>
              </span>
            </p>
          ))}
          {bowler && (
            <p className="bowler">
              <span className="who">{bowler.name}</span>
              <span className="fig">
                {bowler.wickets}-{bowler.runs} <small>({bowler.overs})</small>
              </span>
            </p>
          )}
        </div>
      </div>
      {match && (
        <p className="bug-match">
          {match.title}, game {game}, {scoreboard.oversPerInnings} overs a side
        </p>
      )}
    </section>
  );
}
