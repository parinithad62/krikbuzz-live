import type { LeaderboardRow } from '../api';

export function Leaderboard({ rows, userId }: { rows: LeaderboardRow[] | null; userId?: string }) {
  return (
    <div className="leaderboard">
      <h2 className="panel-title">Leaderboard</h2>
      {rows === null ? (
        <p className="empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="empty">No points scored yet. Predict the next over to get on the board.</p>
      ) : (
        <ol>
          {rows.map((r) => (
            <li key={r.userId} className={r.userId === userId ? 'me' : undefined}>
              <span className="rank">{r.rank}</span>
              <span className="name">
                {r.name}
                {r.userId === userId && <small> (you)</small>}
              </span>
              <span className="pts">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
