import { useState } from 'react';
import type { FormEvent } from 'react';
import { postJson } from '../api';

const SUGGESTIONS = ['Who is the top scorer?', 'Who has taken the most wickets?', 'How many sixes so far?'];

export function AskBox({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setBusy(true);
    setAsked(q);
    setAnswer(null);
    try {
      const res = await postJson<{ answer: string }>(`/api/matches/${matchId}/ask`, { question: q });
      setAnswer(res.answer);
    } catch (err) {
      setAnswer(err instanceof Error ? err.message : 'No answer right now. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  return (
    <div className="ask">
      <h2 className="panel-title">Ask the match</h2>
      <p className="panel-note">Answers come only from this game's ball-by-ball data.</p>
      <form className="composer" onSubmit={submit}>
        <label className="sr-only" htmlFor="ask-input">
          Your question
        </label>
        <input
          id="ask-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about this game"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
      <div className="suggestions">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="suggestion" disabled={busy} onClick={() => { setQuestion(s); void ask(s); }}>
            {s}
          </button>
        ))}
      </div>
      {asked && (
        <div className="answer" aria-live="polite">
          <p className="answer-q">{asked}</p>
          <p>{busy ? 'Checking the scorecard…' : answer}</p>
        </div>
      )}
    </div>
  );
}
