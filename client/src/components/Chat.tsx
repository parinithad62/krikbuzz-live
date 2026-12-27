import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, postJson } from '../api';
import type { ChatMessage } from '../api';

interface Props {
  matchId: string;
  token: string | null;
  userId?: string;
  messages: ChatMessage[] | null;
}

export function Chat({ matchId, token, userId, messages }: Props) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setError(null);
    setSending(true);
    try {
      await postJson(`/api/matches/${matchId}/chat`, { text }, token);
      setText('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setError('That message was blocked by moderation. Keep it friendly.');
      else if (err instanceof ApiError && err.status === 429) setError("You're sending too fast. Wait a few seconds.");
      else setError(err instanceof Error ? err.message : 'Message not sent');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="chat">
      <h2 className="panel-title">Fan chat</h2>
      {messages === null ? (
        <p className="empty">Loading messages…</p>
      ) : messages.length === 0 ? (
        <p className="empty">Nobody has said anything yet. Start the conversation.</p>
      ) : (
        <ol className="chat-list" ref={listRef} aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={m.userId === userId ? 'msg mine' : 'msg'}>
              <span className="msg-name">{m.userId === userId ? 'You' : m.name}</span>
              <p>{m.text}</p>
            </li>
          ))}
        </ol>
      )}
      {token ? (
        <form className="composer" onSubmit={send}>
          <label className="sr-only" htmlFor="chat-input">
            Message
          </label>
          <input
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={280}
            placeholder="Say something about the game"
            autoComplete="off"
          />
          <button type="submit" disabled={sending || !text.trim()}>
            Send
          </button>
        </form>
      ) : (
        <p className="panel-note">Log in to join the chat.</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
