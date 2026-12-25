import { useMatchFeed } from './useMatchFeed';
import type { Ball } from './api';
import './App.css';

function ballLabel(b: Ball): string {
  if (b.isWicket) return 'W';
  if (b.extraType === 'wide') return 'Wd';
  if (b.extraType === 'noball') return `Nb${b.runs ? `+${b.runs}` : ''}`;
  return String(b.runs);
}

function ballClass(b: Ball): string {
  if (b.isWicket) return 'chip wicket';
  if (b.runs === 6) return 'chip six';
  if (b.runs === 4) return 'chip four';
  if (b.extraType) return 'chip extra';
  return 'chip';
}

export default function App() {
  const { match, scoreboard, balls, error, connection } = useMatchFeed('demo');
  const current = scoreboard?.innings[scoreboard.innings.length - 1];
  const first = scoreboard && scoreboard.innings.length > 1 ? scoreboard.innings[0] : null;

  return (
    <main className="app">
      <header className="topbar">
        <h1>Krikbuzz Live</h1>
        <span className={`status ${connection}`} role="status" aria-live="polite">
          {connection === 'live' ? '● Live' : connection === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}
        </span>
      </header>

      {error && <p className="error" role="alert">{error}</p>}

      <section className="card score" aria-label="Scoreboard">
        {!scoreboard ? (
          <p className="muted">Loading scoreboard…</p>
        ) : !current ? (
          <p className="muted">The match is about to start.</p>
        ) : (
          <>
            <p className="match-title">{match?.title}</p>
            <p className="batting">{current.battingTeam}</p>
            <p className="big" aria-live="polite">
              {current.runs}/{current.wickets} <span className="overs">({current.overs} ov)</span>
            </p>
            <p className="muted">
              Run rate {current.runRate.toFixed(2)}
              {scoreboard.target !== null && ` · Target ${scoreboard.target}`}
            </p>
            {first && (
              <p className="muted small">
                {first.battingTeam}: {first.runs}/{first.wickets} ({first.overs} ov)
              </p>
            )}
          </>
        )}
      </section>

      <section className="card" aria-label="Ball by ball">
        <h2>Ball by ball</h2>
        {balls.length === 0 ? (
          <p className="muted">Waiting for the next ball…</p>
        ) : (
          <ol className="feed">
            {balls.map((b) => (
              <li key={b.seq}>
                <span className={ballClass(b)} aria-label={`Result ${ballLabel(b)}`}>
                  {ballLabel(b)}
                </span>
                <div>
                  <p className="meta">
                    {b.over}.{b.ballInOver} · {b.bowler} to {b.batter}
                  </p>
                  <p>{b.commentary ?? '…'}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
