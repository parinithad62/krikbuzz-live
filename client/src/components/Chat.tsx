import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, postJson } from '../api';
import type { ChatMessage } from '../api';

interface Props {
  matchId: string;
  token: string | null;
  messages: ChatMessage[] | null;
}

export function Chat({ matchId, token, messages }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setError(null);
    try {
      await postJson(`/api/matches/${matchId}/chat`, { text }, token);
      setText('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setError('That message was blocked by moderation.');
      else if (err instanceof ApiError && err.status === 429) setError('Slow down: max 5 messages in 10 seconds.');
      else setError(err instanceof Error ? err.message : 'Could not send');
    }
  };

  return (
    <section className="card" aria-label="Fan chat">
      <h2>Fan chat</h2>
      {messages === null ? (
        <p className="muted">Loading chat…</p>
      ) : messages.length === 0 ? (
        <p className="muted">No messages yet. Say hi!</p>
      ) : (
        <ol className="chat" ref={listRef} aria-live="polite">
          {messages.map((m) => (
            <li key={m.id}>
              <strong>{m.name}</strong> {m.text}
            </li>
          ))}
        </ol>
      )}
      {token ? (
        <form className="row" onSubmit={send}>
          <label className="sr-only" htmlFor="chat-input">
            Chat message
          </label>
          <input
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={280}
            placeholder="Say something…"
          />
          <button type="submit">Send</button>
        </form>
      ) : (
        <p className="muted small">Log in to chat.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
