# Krikbuzz Live

A real-time cricket match centre: a live scoreboard and ball-by-ball feed that updates for every fan in under a second, over predictions with a live leaderboard, moderated fan chat, AI commentary and "Ask the match".

- **Live app:** https://krikbuzz-live-5kxv.onrender.com
- **API:** https://krikbuzz-api-j01j.onrender.com (health check: `https://krikbuzz-api-j01j.onrender.com/api/health`)
- **Architecture, data model and trade-offs:** [ARCHITECTURE.md](ARCHITECTURE.md)

## Test logins

| Role | Email | Password |
|---|---|---|
| Fan | `fan@demo.dev` | `fan12345` |
| Admin | `parinithad62@gmail.com` | `123456789` |

You can also sign up for a new fan account on the live app. Signup always creates a **fan**; the only admin is created on startup from server settings.

## Feature status

| Requirement | Status | Notes |
|---|---|---|
| M1 Auth and roles | ✅ Working | bcrypt password hashes, JWT Bearer tokens (7 days), `fan` / `admin` checked on the server by a guard |
| M2 Live feed | ✅ Working | Simulator bowls a ball every 2.5 s for match `demo`, forever (5-over innings, games loop). Every delivery is stored with an increasing `seq`. Scoreboard counts legal balls only for overs |
| M3 Realtime | ✅ Working | WebSocket hub at `/ws?matchId=&since=`; each ball is JSON with `"type":"ball"` and `seq`. Reconnecting clients get every missed ball in order, then live ones |
| M4 Predictions | ✅ Working | Locked once the over's first ball is bowled; one per fan per over (database unique constraint); scored when the over ends (10 / 3 / 0); leaderboard pushed live |
| M5 Fan chat | ✅ Working | Realtime; 5 messages per 10 s per fan (HTTP 429); word list + AI moderation, blocked messages get HTTP 422 |
| M6a AI commentary | ⚠️ Partial | Generated in the background after each ball is sent (never blocks the feed). The free LLM plan allows ~100 requests/day per model, so the AI writes a line when quota allows and a built-in line covers the rest. See ARCHITECTURE.md |
| M6b Ask the match | ✅ Working | Facts are computed from the database in code; the LLM may only use them; any answer containing a number not in the facts is replaced by a refusal |
| M7 Product quality | ✅ Working | Mobile-first single page; loading, empty and error states; labelled inputs, live regions, focus styles, 44 px tap targets |
| G1 Redis pub/sub across 2 instances | ❌ Not done | Design described in ARCHITECTURE.md |
| G2 AI innings summary | ❌ Not done | |
| Bonus | ❌ Not done | |

## API

All routes are under `/api`. Protected routes need `Authorization: Bearer <token>`.

| Method | Path | Auth | Body / query | Response |
|---|---|---|---|---|
| GET | `/api/health` | – | | `{ "status": "ok" }` |
| POST | `/api/auth/signup` | – | `{ email, password, name }` | `{ token, user }` (201) |
| POST | `/api/auth/login` | – | `{ email, password }` | `{ token, user }` |
| GET | `/api/auth/me` | fan/admin | | `{ user }` |
| GET | `/api/matches` | – | | `{ matches: [...] }` (each with its scoreboard) |
| GET | `/api/matches/:id` | – | | `{ match, scoreboard }` |
| GET | `/api/matches/:id/balls` | – | `?since=<seq>` | `{ balls: [...] }` every ball with `seq > since`, in order |
| POST | `/api/matches/:id/predictions` | fan/admin | `{ innings, over, bucket }`, bucket `0-5` / `6-10` / `11+` | 201; 409 if locked or already predicted |
| GET | `/api/matches/:id/predictions/me` | fan/admin | | `{ predictions }` |
| GET | `/api/matches/:id/leaderboard` | – | | `{ leaderboard: [{ rank, name, points, ... }] }` |
| GET | `/api/matches/:id/chat` | – | | `{ messages }` (last 50) |
| POST | `/api/matches/:id/chat` | fan/admin | `{ text }` | 201; 422 blocked; 429 rate limited |
| POST | `/api/matches/:id/ask` | – | `{ question }` | `{ answer }` |
| POST | `/api/matches/:id/simulate` | **admin** | `{ action: "next" \| "pause" \| "resume" }` | simulator status; 403 for fans |

`over` is 0-based, as in cricket notation (balls `0.1`–`0.6` are over 0). `innings` keeps increasing as games loop (innings 1–2 = game 1, 3–4 = game 2, ...).

WebSocket messages: `ball` (every delivery), `commentary` (`{ seq, text }`), `chat`, `over_result`, `leaderboard`, and `synced` (sent once replay is finished).

## Run it locally

Requirements: Node 22, a Postgres database (e.g. a free Neon project), a Groq API key.

```bash
git clone https://github.com/parinithad62/krikbuzz-live.git
cd krikbuzz-live

# Backend
cd server
cp .env.example .env        # then fill in the values
npm install
npx prisma migrate deploy
npm run start:dev           # http://localhost:3000

# Frontend (second terminal)
cd client
cp .env.example .env        # VITE_API_URL=http://localhost:3000
npm install
npm run dev                 # http://localhost:5173
```

Only one server may run the simulator against a database at a time (set `RUN_SIMULATOR=false` on any other).

### Environment variables (`server/.env`)

| Name | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection (pooled) |
| `DIRECT_URL` | Postgres direct connection, for migrations |
| `JWT_SECRET` | Secret for signing login tokens |
| `LLM_API_KEY` | Groq API key |
| `LLM_MODEL` | Model for Ask + moderation (default `openai/gpt-oss-120b`) |
| `LLM_COMMENTARY_MODEL` | Model for commentary (default `openai/gpt-oss-20b`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created on startup |
| `SIM_INTERVAL_MS` | Time between balls (default 2500, max 3000) |
| `OVERS_PER_INNINGS` | Default 5 |
| `RUN_SIMULATOR` | `false` to serve fans without bowling balls |

## Tests

```bash
cd server
npm test            # unit tests: cricket rules, scoreboard, scoring, rate limit, moderation, AI guardrails, WebSocket replay
npm run test:e2e    # contract tests against a real database: health, auth, roles, matches, balls, predictions, leaderboard, chat, ask
```

## Deployment

- Backend: Render web service (root `server`, build `npm ci && npx prisma generate && npx prisma migrate deploy && npm run build`, start `npm run start:prod`).
- Frontend: Render static site (root `client`, build `npm ci && npm run build`, publish `dist`, `VITE_API_URL` set to the backend URL).
- Database: Neon Postgres.
- A scheduled request to `/api/health` every 10 minutes keeps the free backend instance from sleeping, so the demo match stays live.

## AI usage log

This project was built with heavy help from an AI assistant (allowed by the challenge rules). What it did, by day:

- 21 Dec: Planned the architecture and to guide the project setup (NestJS, React, Neon, Groq).
- 22 Dec: An AI assistant designed the Prisma data model (users, matches, balls).
- 23 Dec: Wrote the health endpoint e2e test, then generated the backend code for auth, the ball simulator, the matches/balls API and the WebSocket hub with replay, plus unit and contract tests.
- 24 Dec: Made predictions/leaderboard, fan chat with rate limiting and moderation, AI commentary and Ask the match, with unit and contract tests.
- 25 Dec: Made the React live scoreboard and ball-by-ball feed with auto-reconnect, and the login, predictions, leaderboard, chat, Ask and admin panels.
- 27 Dec: Fixed the LLM model and quota handling, a shutdown hang, added the scoreboard cache and wrote README.md and ARCHITECTURE.md. Deployment on Render was done step by step with its guidance. Redesigned the frontend UI (broadcast-style score strip, over-grouped commentary, mobile tabs).
