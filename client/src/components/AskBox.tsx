import { useState } from 'react';
import type { FormEvent } from 'react';
import { postJson } from '../api';

export function AskBox({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setAnswer(null);
    try {
      const res = await postJson<{ answer: string }>(`/api/matches/${matchId}/ask`, { question });
      setAnswer(res.answer);
    } catch (err) {
      setAnswer(err instanceof Error ? err.message : 'Could not get an answer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label="Ask the match">
      <h2>Ask the match</h2>
      <form className="row" onSubmit={ask}>
        <label className="sr-only" htmlFor="ask-input">
          Question about the match
        </label>
        <input
          id="ask-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Who is the top scorer?"
        />
        <button type="submit" disabled={busy}>
          {busy ? '…' : 'Ask'}
        </button>
      </form>
      {answer && (
        <p className="answer" aria-live="polite">
          {answer}
        </p>
      )}
    </section>
  );
}
