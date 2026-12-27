import { useCallback, useEffect, useState } from "react";
import { getJson } from "./api";
import type { ChatMessage, LeaderboardRow } from "./api";
import { AdminPanel } from "./components/AdminPanel";
import { AskBox } from "./components/AskBox";
import { AuthPanel } from "./components/AuthPanel";
import { Chat } from "./components/Chat";
import { Commentary } from "./components/Commentary";
import { Leaderboard } from "./components/Leaderboard";
import { PredictPanel } from "./components/PredictPanel";
import { Scorebug } from "./components/Scorebug";
import { useAuth } from "./useAuth";
import { useMatchFeed } from "./useMatchFeed";
import type { FeedEvent } from "./useMatchFeed";
import "./App.css";

const MATCH_ID = "demo";

// On phones the page is split into tabs under the pinned score strip.
// On wide screens all panels are visible and the tabs are hidden.
const TABS = [
  { id: "live", label: "Live" },
  { id: "predict", label: "Predict" },
  { id: "chat", label: "Chat" },
  { id: "ask", label: "Ask" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const auth = useAuth();
  const [tab, setTab] = useState<TabId>("live");
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[] | null>(null);
  const [chat, setChat] = useState<ChatMessage[] | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);

  // Live non-ball messages from the WebSocket.
  const onEvent = useCallback((e: FeedEvent) => {
    if (e.type === "chat") {
      const msg = e as unknown as ChatMessage;
      setChat((prev) =>
        prev?.some((m) => m.id === msg.id)
          ? prev
          : [...(prev ?? []), msg].slice(-100),
      );
    } else if (e.type === "leaderboard") {
      setLeaderboard(
        (e as unknown as { leaderboard: LeaderboardRow[] }).leaderboard,
      );
    } else if (e.type === "over_result") {
      setLastResult(
        `Over ${Number(e.over) + 1} went for ${String(e.runs)} runs, so ${String(e.bucket)} was the right pick.`,
      );
    }
  }, []);

  const { match, scoreboard, balls, error, connection } = useMatchFeed(
    MATCH_ID,
    onEvent,
  );

  useEffect(() => {
    getJson<{ leaderboard: LeaderboardRow[] }>(
      `/api/matches/${MATCH_ID}/leaderboard`,
    )
      .then((r) => setLeaderboard(r.leaderboard))
      .catch(() => setLeaderboard([]));
    getJson<{ messages: ChatMessage[] }>(`/api/matches/${MATCH_ID}/chat`)
      .then((r) => setChat(r.messages))
      .catch(() => setChat([]));
  }, []);

  const signIn = <AuthPanel onLogin={auth.login} onSignup={auth.signup} />;

  return (
    <div className="page" data-tab={tab}>
      <header className="masthead">
        <p className="wordmark">
          Krikbuzz<span>live</span>
        </p>
        {auth.user ? (
          <div className="account">
            <span>
              {auth.user.name}
              {auth.user.role === "admin" && <small> admin</small>}
            </span>
            <button type="button" className="link" onClick={auth.logout}>
              Log out
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="link"
            onClick={() => setTab("predict")}
          >
            Log in
          </button>
        )}
      </header>

      <div className="pinned">
        <Scorebug
          match={match}
          scoreboard={scoreboard}
          balls={balls}
          connection={connection}
        />
      </div>

      <nav className="tabs" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "tab active" : "tab"}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {error && (
        <p className="error banner" role="alert">
          {error}
        </p>
      )}

      <main className="grid">
        <section
          className="col-feed panel"
          data-panel="live"
          aria-label="Ball by ball"
        >
          <h2 className="panel-title">Ball by ball</h2>
          <Commentary balls={balls} />
        </section>

        <aside className="col-side">
          <section
            className="panel"
            data-panel="predict"
            aria-label="Predict the next over"
          >
            {auth.token ? (
              <PredictPanel
                matchId={MATCH_ID}
                token={auth.token}
                scoreboard={scoreboard}
                lastResult={lastResult}
              />
            ) : (
              signIn
            )}
          </section>
          <section
            className="panel"
            data-panel="predict"
            aria-label="Leaderboard"
          >
            <Leaderboard rows={leaderboard} userId={auth.user?.id} />
          </section>
          {auth.token && auth.user?.role === "admin" && (
            <section
              className="panel"
              data-panel="predict"
              aria-label="Simulator controls"
            >
              <AdminPanel matchId={MATCH_ID} token={auth.token} />
            </section>
          )}
          <section className="panel" data-panel="chat" aria-label="Fan chat">
            <Chat
              matchId={MATCH_ID}
              token={auth.token}
              userId={auth.user?.id}
              messages={chat}
            />
            {!auth.token && <div className="chat-signin">{signIn}</div>}
          </section>
          <section
            className="panel"
            data-panel="ask"
            aria-label="Ask the match"
          >
            <AskBox matchId={MATCH_ID} />
          </section>
        </aside>
      </main>
    </div>
  );
}
