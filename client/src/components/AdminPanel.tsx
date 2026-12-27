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
      setStatus(`${res.paused ? 'Paused' : 'Running'}. Last ball #${res.lastSeq}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed');
    }
  };

  return (
    <div className="admin">
      <h2 className="panel-title">Simulator controls</h2>
      <p className="panel-note">Admin only. A pause ends by itself after 5 minutes.</p>
      <div className="admin-actions">
        <button type="button" onClick={() => run('pause')}>Pause</button>
        <button type="button" onClick={() => run('resume')}>Resume</button>
        <button type="button" onClick={() => run('next')}>Next ball</button>
      </div>
      {status && <p className="muted small" role="status">{status}</p>}
    </div>
  );
}
