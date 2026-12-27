import { useState } from 'react';
import { postJson } from '../api';
import type { Scoreboard } from '../api';

const BUCKETS = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Par' },
  { value: '11+', label: '11+', hint: 'Big over' },
] as const;

// The next over that hasn't started yet: that's the one fans can still predict.
function nextOver(board: Scoreboard): { innings: number; over: number } {
  const current = board.innings[board.innings.length - 1];
  if (!current) return { innings: 1, over: 0 };
  const done = current.legalBalls % 6 === 0 ? current.legalBalls / 6 : Math.floor(current.legalBalls / 6) + 1;
  if (done >= board.oversPerInnings || current.wickets >= 10) return { innings: board.currentInnings + 1, over: 0 };
  return { innings: board.currentInnings, over: done };
}

interface Props {
  matchId: string;
  token: string;
  scoreboard: Scoreboard | null;
  lastResult: string | null;
}

export function PredictPanel({ matchId, token, scoreboard, lastResult }: Props) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!scoreboard) return <p className="empty">Loading the next over…</p>;
  const target = nextOver(scoreboard);
  const key = `${target.innings}-${target.over}`;
  const mine = picked[key];

  const predict = async (bucket: string) => {
    setBusy(true);
    setError(null);
    try {
      await postJson(`/api/matches/${matchId}/predictions`, { ...target, bucket }, token);
      setPicked((p) => ({ ...p, [key]: bucket }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your prediction');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="predict">
      <h2 className="panel-title">
        Over {target.over + 1}: how many runs?
      </h2>
      <p className="panel-note">
        Picks close when the first ball of the over is bowled. 10 points for the right range, 3 for the one next to it.
      </p>
      <div className="buckets" role="group" aria-label={`Runs in over ${target.over + 1}`}>
        {BUCKETS.map((b) => (
          <button
            key={b.value}
            type="button"
            className={mine === b.value ? 'bucket chosen' : 'bucket'}
            aria-pressed={mine === b.value}
            disabled={busy || Boolean(mine)}
            onClick={() => predict(b.value)}
          >
            <strong>{b.label}</strong>
            <span>{b.hint}</span>
          </button>
        ))}
      </div>
      {mine && <p className="ok" role="status">You picked {mine} for over {target.over + 1}. Good luck.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {lastResult && <p className="result" aria-live="polite">{lastResult}</p>}
    </div>
  );
}
