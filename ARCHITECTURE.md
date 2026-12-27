# Krikbuzz Live: architecture

## Diagram

```mermaid
flowchart LR
  subgraph Browser["Fan's browser (React, mobile-first)"]
    UI[Scoreboard · Ball feed · Predict · Leaderboard · Chat · Ask]
  end

  subgraph Server["NestJS server (one process)"]
    API[REST API /api/*<br/>auth guard + roles]
    HUB[WebSocket hub /ws<br/>rooms per match, replay]
    SIM[Ball simulator<br/>1 ball / 2.5 s, match 'demo']
    PRED[Predictions<br/>lock + score per over]
    CHAT[Chat<br/>rate limit + moderation]
    AI[AI: commentary, Ask the match]
    CACHE[(Scoreboard cache<br/>in memory)]
  end

  DB[(Postgres - Neon<br/>users, matches, balls,<br/>predictions, chat)]
  LLM[Groq LLM API]

  UI -- HTTPS JSON --> API
  UI <-- WebSocket --> HUB
  SIM -- save ball first --> DB
  SIM -- then publish --> HUB
  SIM -- ball event --> PRED & AI & CACHE
  PRED --> DB
  CHAT --> DB
  CHAT -- moderation --> LLM
  AI -- commentary / Ask --> LLM
  AI -- facts --> DB
  HUB -- replay missed balls --> DB
  API --> DB
```

## Data model

| Table | Key columns | Notes |
|---|---|---|
| `User` | `id` (uuid), `email` (unique), `passwordHash`, `name`, `role` (`FAN` / `ADMIN`) | Passwords hashed with bcrypt. Signup can only create `FAN`; the admin is upserted from env vars at startup |
| `Match` | `id` (e.g. `demo`), `title`, `teamA`, `teamB`, `status` | |
| `Ball` | `matchId`, `seq`, `innings`, `over`, `ballInOver`, `batter`, `bowler`, `runs`, `extras`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `commentary` | **Unique (`matchId`, `seq`)**: one ball per sequence number per match. `seq` is the backbone of replay |
| `Prediction` | `matchId`, `userId`, `innings`, `over`, `bucket`, `points` (null until scored), `createdAt` | **Unique (`matchId`, `userId`, `innings`, `over`)**: the database itself enforces one prediction per fan per over |
| `ChatMessage` | `matchId`, `userId`, `text`, `createdAt` | Index on (`matchId`, `createdAt`) |

The scoreboard is never stored: it is computed from the balls (`server/src/matches/scoreboard.ts`), so it can't drift from the feed.

## Key flows

### A ball, end to end
1. The simulator (`simulator/cricket.ts` for the pure rules, `simulator.service.ts` for timing) picks an outcome.
2. It **saves the ball first** with `seq = last + 1`, then publishes it to the WebSocket hub. Saving first guarantees that any ball a fan has seen can be replayed later.
3. The hub sends one pre-built JSON string to every socket in the match's room.
4. Listeners react: predictions are scored if the over ended, the scoreboard cache is cleared, and commentary is generated in the background.
5. After a restart, the simulator rebuilds the innings state by replaying the stored balls through the same `applyBall` function.

### How a reconnecting fan gets missed balls (M3)
The client remembers the highest `seq` it has seen and reconnects to `/ws?matchId=demo&since=<seq>` (with backoff of 1, 2, 4... up to 10 s).
On the server (`realtime/ws-hub.service.ts`):
1. The socket is **added to the room first**, in "replaying" mode, so no live ball can slip past while we read the database.
2. Every ball with `seq > since` is read from Postgres in pages of 500, in `seq` order, and sent.
3. Live balls that arrived during the replay were queued; they're sent next, **skipping any `seq` already sent**.
4. A `synced` message says the client is up to date.
Result: every missed ball, in order, no gaps, no duplicates. This exact race (a live ball arriving mid-replay, including one duplicate) is covered by `realtime/ws-hub.spec.ts`.

### Predictions (M4)
- **Locking:** a prediction is accepted only if no ball of that over exists yet. Because a prediction could race with the over's first ball, scoring also ignores any prediction created after that first ball's timestamp.
- **One per fan per over:** enforced by the database unique constraint (HTTP 409 on a duplicate).
- **Scoring:** when a ball completes an over (6th legal ball, or the innings ends), all predictions for that over are scored in one transaction: 10 for the right bucket, 3 for the bucket next to it, 0 otherwise. Then `over_result` and the new `leaderboard` are pushed to every fan.

### Fan chat (M5)
Order of checks: validate text → **rate limit** (sliding window, 5 per 10 s per fan, HTTP 429) → **moderation** (fast local word list first, then the LLM: `BLOCK` gives HTTP 422) → save → broadcast. If the LLM is down, the local list still applies.

### How the AI is stopped from inventing stats (M6)
- **Commentary** gets only the single ball's facts (over, bowler, batter, outcome), and the prompt forbids scores, totals and other numbers. It runs after the ball is already published, so it can never delay the feed; if the LLM is slow, rate-limited or down, a template line is used.
- **Ask the match** (`ai/match-facts.ts`, `ai/ask.service.ts`):
  1. All numbers (scores, top scorer, best bowler, sixes, run rates) are **computed in code** from the stored balls into a plain-text fact sheet. The LLM never does arithmetic.
  2. The prompt allows only those facts and gives an exact refusal sentence for anything else (other matches, real players, predictions).
  3. **Guardrail after the LLM:** every number in the answer must appear in the fact sheet. If one doesn't, the answer is thrown away and the refusal is returned. Tested in `ai/ai-guardrails.spec.ts`.

## Trade-offs

| Decision | Why | Cost |
|---|---|---|
| Native `ws` instead of Socket.IO | The contract needs plain JSON messages with `type` and `seq`; `ws` is small and easy to reason about | No built-in rooms or fallbacks: rooms are a simple `Map` |
| Scoreboard computed from balls, cached per ball | One source of truth; cache makes it cheap | Cache is per process |
| Looping demo match with ever-increasing `innings` | "Always live, forever" without resetting `seq` or data | Innings numbers grow large over weeks |
| Free Groq plan (~100 requests/day per model) | No cost | AI commentary can't cover every ball 24/7: Ask and moderation get their own model so commentary never starves them; commentary uses the AI at most every 10 s and a template otherwise |
| Rate limits and room membership in memory | Simple, fast, enough for one instance | Doesn't work across instances (see below) |
| Render free instance + keep-alive ping | No cost | 512 MB RAM, one instance, may restart (the simulator recovers from the database) |
| Admin "pause" auto-resumes after 5 minutes | The demo match must always be live, even if a tester pauses it | Admin can't pause indefinitely |

## What breaks first at 100,000 fans

In the order I expect things to fail:

1. **The single server's WebSocket fan-out.** One Node process would hold 100k sockets: memory (tens of KB each) and the send loop for every ball (100k `send` calls every 2.5 s) on one CPU core. A free 512 MB instance gives out long before 100k. **Fix:** several hub instances behind the load balancer, connected with **Redis pub/sub** (the simulator publishes each ball once to Redis; every instance forwards it to its own sockets). This is G1, designed but not built.
2. **Reconnect storms hitting the database.** After a deploy or a network blip, 100k clients reconnect at once and each replay is a database query. **Fix:** keep the last few hundred balls in memory (or Redis) and serve replays from there; only very old `since` values touch Postgres; add jitter to client reconnect.
3. **Scoreboard refreshes.** Each client fetches the scoreboard after every ball. The in-memory cache means that's one DB query per ball, but it's still ~40k HTTP requests per second. **Fix:** include the scoreboard snapshot in the `ball` message itself, so no refetch is needed.
4. **Chat volume and moderation cost.** 100k fans can send far more than a free LLM plan allows. **Fix:** shared Redis rate limits, a local classifier first, LLM only for borderline messages, and sampling chat to fans (show a subset) at very high volume.
5. **The LLM quota** for commentary and Ask: paid tier, caching Ask answers per (question, last seq), and one commentary per ball shared by all fans (already the case).

Postgres writes stay small (one ball every 2.5 s), so the database is not the first bottleneck: the read paths above are.

## Known limitations
- G1 (Redis, 2 instances), G2 (innings summary) and bonus features are not implemented.
- In-memory rate limits reset on restart.
- `GET /api/matches/:id/balls?since=0` returns the whole history; fine for the demo, but would need paging for very long-running matches.
