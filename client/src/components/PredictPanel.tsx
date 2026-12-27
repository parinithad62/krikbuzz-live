import { useState } from 'react';
import { postJson } from '../api';
import type { Scoreboard } from '../api';

const BUCKETS = ['0-5', '6-10', '11+'] as const;

// Which over can still be predicted: the next one that has not started.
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
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!scoreboard) return null;
  const target = nextOver(scoreboard);

  const predict = async (bucket: string) => {
    setBusy(true);
    try {
      await postJson(`/api/matches/${matchId}/predictions`, { ...target, bucket }, token);
      setMessage({ text: `Locked in ${bucket} runs for over ${target.over + 1} (innings ${target.innings}).`, ok: true });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Could not save prediction', ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label="Predict the next over">
      <h2>
        Predict over {target.over + 1}
        <span className="muted small-inline"> · innings {target.innings}</span>
      </h2>
      <p className="muted small">How many runs will it go for? Closes when its first ball is bowled.</p>
      <div className="buckets">
        {BUCKETS.map((b) => (
          <button key={b} type="button" disabled={busy} onClick={() => predict(b)}>
            {b}
          </button>
        ))}
      </div>
      {message && (
        <p className={message.ok ? 'ok' : 'error'} role="status">
          {message.text}
        </p>
      )}
      {lastResult && <p className="muted small" aria-live="polite">{lastResult}</p>}
    </section>
  );
}
