import { useCallback, useEffect, useState } from 'react';
import { getJson } from './api';
import type { Ball, ChatMessage, LeaderboardRow } from './api';
import { AdminPanel } from './components/AdminPanel';
import { AskBox } from './components/AskBox';
import { AuthPanel } from './components/AuthPanel';
import { Chat } from './components/Chat';
import { Leaderboard } from './components/Leaderboard';
import { PredictPanel } from './components/PredictPanel';
import { useAuth } from './useAuth';
import { useMatchFeed } from './useMatchFeed';
import type { FeedEvent } from './useMatchFeed';
import './App.css';

const MATCH_ID = 'demo';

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
  const auth = useAuth();
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[] | null>(null);
  const [chat, setChat] = useState<ChatMessage[] | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);

  // Live non-ball messages from the WebSocket.
  const onEvent = useCallback((e: FeedEvent) => {
    if (e.type === 'chat') {
      const msg = e as unknown as ChatMessage;
      setChat((prev) => (prev?.some((m) => m.id === msg.id) ? prev : [...(prev ?? []), msg].slice(-100)));
    } else if (e.type === 'leaderboard') {
      setLeaderboard((e as unknown as { leaderboard: LeaderboardRow[] }).leaderboard);
    } else if (e.type === 'over_result') {
      setLastResult(`Over ${Number(e.over) + 1} (innings ${String(e.innings)}) went for ${String(e.runs)} runs: bucket ${String(e.bucket)}.`);
    }
  }, []);

  const { match, scoreboard, balls, error, connection } = useMatchFeed(MATCH_ID, onEvent);

  useEffect(() => {
    getJson<{ leaderboard: LeaderboardRow[] }>(`/api/matches/${MATCH_ID}/leaderboard`)
      .then((r) => setLeaderboard(r.leaderboard))
      .catch(() => setLeaderboard([]));
    getJson<{ messages: ChatMessage[] }>(`/api/matches/${MATCH_ID}/chat`)
      .then((r) => setChat(r.messages))
      .catch(() => setChat([]));
  }, []);
  const current = scoreboard?.innings[scoreboard.innings.length - 1];
  const first = scoreboard && scoreboard.innings.length > 1 ? scoreboard.innings[0] : null;

  return (
    <main className="app">
      <header className="topbar">
        <h1>Krikbuzz Live</h1>
        <div className="topbar-right">
          <span className={`status ${connection}`} role="status" aria-live="polite">
            {connection === 'live' ? '● Live' : connection === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}
          </span>
          {auth.user && (
            <button type="button" className="link" onClick={auth.logout}>
              Log out {auth.user.name}
            </button>
          )}
        </div>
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

      {auth.token ? (
        <PredictPanel matchId={MATCH_ID} token={auth.token} scoreboard={scoreboard} lastResult={lastResult} />
      ) : (
        <AuthPanel onLogin={auth.login} onSignup={auth.signup} />
      )}

      {auth.token && auth.user?.role === 'admin' && <AdminPanel matchId={MATCH_ID} token={auth.token} />}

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

      <Leaderboard rows={leaderboard} userId={auth.user?.id} />
      <Chat matchId={MATCH_ID} token={auth.token} messages={chat} />
      <AskBox matchId={MATCH_ID} />
    </main>
  );
}
