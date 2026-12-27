import { useState } from 'react';
import { postJson } from '../api';

// Only shown to admins; the server also checks the role on every call.
export function AdminPanel({ matchId, token }: { matchId: string; token: string }) {
  const [status, setStatus] = useState<string | null>(null);

  const run = async (action: 'next' | 'pause' | 'resume') => {
    try {
      const res = await postJson<{ paused: boolean; lastSeq: number }>(
        `/api/matches/${matchId}/simulate`,
        { action },
        token,
      );
      setStatus(`${res.paused ? 'Paused' : 'Running'} · last ball #${res.lastSeq}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed');
    }
  };

  return (
    <section className="card" aria-label="Admin controls">
      <h2>Admin: simulator</h2>
      <div className="buckets">
        <button type="button" onClick={() => run('pause')}>Pause</button>
        <button type="button" onClick={() => run('resume')}>Resume</button>
        <button type="button" onClick={() => run('next')}>Next ball</button>
      </div>
      {status && <p className="muted small" role="status">{status}</p>}
    </section>
  );
}
