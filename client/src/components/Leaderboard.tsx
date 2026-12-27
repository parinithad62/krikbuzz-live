import type { LeaderboardRow } from '../api';

export function Leaderboard({ rows, userId }: { rows: LeaderboardRow[] | null; userId?: string }) {
  return (
    <section className="card" aria-label="Leaderboard">
      <h2>Leaderboard</h2>
      {rows === null ? (
        <p className="muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="muted">No scored predictions yet. Be the first!</p>
      ) : (
        <ol className="leaderboard">
          {rows.map((r) => (
            <li key={r.userId} className={r.userId === userId ? 'me' : undefined}>
              <span>
                {r.rank}. {r.name}
              </span>
              <strong>{r.points} pts</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
