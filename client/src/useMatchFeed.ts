import { useEffect, useRef, useState } from 'react';
import { getJson, WS_URL } from './api';
import type { Ball, MatchInfo, Scoreboard } from './api';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting';

const MAX_BALLS_SHOWN = 60;

// Keeps a live connection to one match.
// - Remembers the last ball seq it has seen.
// - On disconnect it reconnects with ?since=<lastSeq>, so the server replays
//   every missed ball in order before sending live ones.
// Any WebSocket message that is not a ball (chat, leaderboard, over_result...).
export type FeedEvent = { type: string; [key: string]: unknown };

export function useMatchFeed(matchId: string, onEvent?: (event: FeedEvent) => void) {
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const lastSeq = useRef(0);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    let scoreTimer: number | undefined;
    let stopped = false;
    let attempt = 0;

    // The scoreboard is computed on the server; refresh it shortly after new balls.
    const refreshScore = () => {
      window.clearTimeout(scoreTimer);
      scoreTimer = window.setTimeout(() => {
        getJson<{ scoreboard: Scoreboard }>(`/api/matches/${matchId}`)
          .then((r) => setScoreboard(r.scoreboard))
          .catch(() => undefined);
      }, 150);
    };

    const connect = async () => {
      if (lastSeq.current === 0) {
        // First load: get match info + current scoreboard, then replay only the last few balls.
        try {
          const r = await getJson<{ match: MatchInfo; scoreboard: Scoreboard }>(`/api/matches/${matchId}`);
          if (stopped) return;
          setMatch(r.match);
          setScoreboard(r.scoreboard);
          lastSeq.current = Math.max(0, r.scoreboard.lastSeq - 12);
          setError(null);
        } catch {
          setError('Could not load the match. Retrying…');
          retryTimer = window.setTimeout(connect, 3000);
          return;
        }
      }

      socket = new WebSocket(`${WS_URL}/ws?matchId=${matchId}&since=${lastSeq.current}`);
      socket.onopen = () => {
        attempt = 0;
        setConnection('live');
      };
      socket.onmessage = (event) => {
        const msg = JSON.parse(event.data as string);
        if (msg.type === 'ball' && msg.seq > lastSeq.current) {
          lastSeq.current = msg.seq;
          setBalls((prev) => [msg as Ball, ...prev].slice(0, MAX_BALLS_SHOWN));
          refreshScore();
        } else if (msg.type === 'commentary') {
          setBalls((prev) => prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.text } : b)));
        } else {
          onEventRef.current?.(msg as FeedEvent);
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnection('reconnecting');
        // Back off: 1 s, 2 s, 4 s ... up to 10 s.
        attempt += 1;
        retryTimer = window.setTimeout(connect, Math.min(1000 * 2 ** (attempt - 1), 10_000));
      };
    };

    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      window.clearTimeout(scoreTimer);
      socket?.close();
    };
  }, [matchId]);

  return { match, scoreboard, balls, error, connection };
}
