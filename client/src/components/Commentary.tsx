import type { Ball } from '../api';
import { ballKind } from '../cricket';
import { BallMark } from './BallMark';

interface OverGroup {
  key: string;
  over: number;
  innings: number;
  bowler: string;
  balls: Ball[];
}

// Newest first, grouped by over like a commentary page.
function groupByOver(balls: Ball[]): OverGroup[] {
  const groups: OverGroup[] = [];
  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.balls.push(b);
    else groups.push({ key, over: b.over, innings: b.innings, bowler: b.bowler, balls: [b] });
  }
  return groups;
}

export function Commentary({ balls }: { balls: Ball[] }) {
  if (balls.length === 0) {
    return <p className="empty">The next ball will appear here as soon as it's bowled.</p>;
  }
  return (
    <div className="commentary">
      {groupByOver(balls).map((g) => {
        const complete = g.balls.some((b) => b.ballInOver === 1 && b.isLegal) && g.balls.some((b) => b.ballInOver === 6);
        const runs = g.balls.reduce((s, b) => s + b.runs + b.extras, 0);
        return (
          <section key={g.key} className="over-group" aria-label={`Over ${g.over + 1}`}>
            <header className="over-head">
              <h3>
                Over {g.over + 1}
                <span>{g.bowler}</span>
              </h3>
              {complete && <span className="over-runs">{runs} runs</span>}
            </header>
            <ol>
              {g.balls.map((b) => (
                <li key={b.seq} className={`line line-${ballKind(b)}`}>
                  <span className="line-no">
                    {b.over}.{b.ballInOver}
                  </span>
                  <BallMark ball={b} />
                  <p>
                    <span className="line-who">
                      {b.bowler} to {b.batter}
                    </span>
                    {b.commentary ?? <span className="muted">Commentary coming up…</span>}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
