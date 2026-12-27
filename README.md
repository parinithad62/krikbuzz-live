<h1 align="center">Krikbuzz Live</h1>

<p align="center">
  A real-time cricket match centre: every ball reaches every fan in under a second,<br/>
  with over predictions, a live leaderboard, moderated fan chat and AI that only speaks from the data.
</p>

<p align="center">
  <a href="https://krikbuzz-live-5kxv.onrender.com"><strong>Open the live app</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://krikbuzz-api-j01j.onrender.com/api/health">API health</a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="ARCHITECTURE.md">Architecture</a>
</p>

<p align="center">
  <img alt="NestJS" src="https://img.shields.io/badge/NestJS-11-e0234e?logo=nestjs&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Neon-336791?logo=postgresql&logoColor=white">
  <img alt="WebSockets" src="https://img.shields.io/badge/realtime-WebSockets-13233f">
  <img alt="Groq" src="https://img.shields.io/badge/LLM-Groq-f55036">
</p>

<p align="center">
  <img src="docs/screenshot-desktop.png" alt="Krikbuzz Live on a laptop: score strip, ball-by-ball commentary, predictions, leaderboard and chat" width="72%">
  &nbsp;
  <img src="docs/screenshot-mobile.png" alt="Krikbuzz Live on a phone: score strip with tabs for Live, Predict, Chat and Ask" width="22%">
</p>

---

## Contents

- [Try it](#try-it)
- [What it does](#what-it-does)
- [Feature status](#feature-status)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [API](#api)
- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [AI usage log](#ai-usage-log)

## Try it

The demo match `demo` is always live: a simulator bowls a ball every 2.5 seconds, forever.

| Role | Email | Password |
|---|---|---|
| Fan | `fan@demo.dev` | `fan12345` |
| Admin | `parinithad62@gmail.com` | `123456789` |

Or create your own fan account in the app. Sign-up always creates a fan; the single admin account is created by the server at startup.

## What it does

- **Live scoreboard.** Runs, wickets, overs (legal balls only), run rate, the chase equation, this over's balls, the batters at the crease and the bowler's figures.
- **Ball-by-ball feed in under a second.** Every delivery is pushed over a WebSocket to every connected fan.
- **Never miss a ball.** A fan who loses network reconnects with the last ball number they saw and receives every missed ball, in order, before live ones.
- **Over predictions.** Pick 0–5, 6–10 or 11+ runs for the next over. Picks lock when the over starts, are scored when it ends (10 points for the right range, 3 for the next one) and the leaderboard updates live.
- **Fan chat.** Realtime, limited to 5 messages per 10 seconds, with AI moderation that blocks abuse.
- **AI commentary.** A line for each ball, written from that ball's data only and never holding up the feed.
- **Ask the match.** Questions like "Who is the top scorer?" are answered from the stored balls only; anything the data can't answer is refused.

## Feature status

| | Requirement | Status | Notes |
|---|---|:---:|---|
| M1 | Auth and roles | ✅ | bcrypt hashes, JWT Bearer tokens, `fan` / `admin` enforced by a server-side guard |
| M2 | Live feed | ✅ | Every delivery stored with an increasing `seq`; scoreboard computed from stored balls |
| M3 | Realtime | ✅ | `/ws?matchId=&since=` with ordered, gap-free replay before live balls |
| M4 | Predictions | ✅ | Lock at over start, one per fan per over (database unique key), 10 / 3 / 0 scoring, live leaderboard |
| M5 | Fan chat | ✅ | Realtime, 5 per 10 s (HTTP 429), word list + AI moderation (HTTP 422) |
| M6a | AI commentary | ⚠️ | Async, never blocks the feed. The free LLM plan allows ~100 requests a day per model, so a template line covers balls the AI can't |
| M6b | Ask the match | ✅ | Facts computed in code; any number in an answer that isn't in the facts triggers a refusal |
| M7 | Product quality | ✅ | Mobile-first with tabs, loading / empty / error states, labelled controls, live regions, visible focus, reduced motion |
| G1 | Redis pub/sub across 2 instances | ❌ | Designed in [ARCHITECTURE.md](ARCHITECTURE.md#what-breaks-first-at-100000-fans), not built |
| G2 | AI innings summary | ❌ | |
| Bonus | Push, PWA, voice | ❌ | |

## How it works

```mermaid
flowchart LR
  Fans[Fans' browsers] -- REST --> API[NestJS API]
  Fans <-- WebSocket --> Hub[WebSocket hub]
  Sim[Ball simulator] -- 1 save --> DB[(Postgres)]
  Sim -- 2 publish --> Hub
  Sim -- 3 ball event --> Jobs[Predictions scoring, AI commentary, scoreboard cache]
  Hub -- replay missed balls --> DB
  API --> DB
  Jobs --> LLM[Groq LLM]
```

Three ideas carry the design. The full write-up, data model and trade-offs are in **[ARCHITECTURE.md](ARCHITECTURE.md)**.

1. **Save first, then publish.** A ball is written to Postgres with its `seq` before any fan sees it, so anything a fan has seen can be replayed.
2. **Join the room before replaying.** A reconnecting socket joins the live room first, receives every ball after `since` from the database, then any live balls that arrived meanwhile, skipping duplicates. No gaps, no repeats.
3. **The AI never does the maths.** Scores, top scorers and figures are computed in code into a fact sheet; the model may only quote it, and a final check rejects any number that isn't in it.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, plain CSS |
| Backend | NestJS 11, native `ws` WebSockets, TypeScript |
| Database | PostgreSQL on Neon, Prisma ORM |
| AI | Groq (`openai/gpt-oss-120b` for Ask and moderation, `openai/gpt-oss-20b` for commentary) |
| Auth | bcrypt + JSON Web Tokens |
| Hosting | Render (web service + static site) |
| Tests | Jest, Supertest |

## API

Base URL: `https://krikbuzz-api-j01j.onrender.com`. Protected routes need `Authorization: Bearer <token>`.

| Method | Path | Auth | Body / query | Response |
|---|---|---|---|---|
| `GET` | `/api/health` | | | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | | `{ email, password, name }` | `{ token, user }` |
| `POST` | `/api/auth/login` | | `{ email, password }` | `{ token, user }` |
| `GET` | `/api/auth/me` | fan | | `{ user }` |
| `GET` | `/api/matches` | | | `{ matches }` |
| `GET` | `/api/matches/:id` | | | `{ match, scoreboard }` |
| `GET` | `/api/matches/:id/balls` | | `?since=<seq>` | `{ balls }`, every ball after `seq`, in order |
| `POST` | `/api/matches/:id/predictions` | fan | `{ innings, over, bucket }` | `201`; `409` if locked or already predicted |
| `GET` | `/api/matches/:id/predictions/me` | fan | | `{ predictions }` |
| `GET` | `/api/matches/:id/leaderboard` | | | `{ leaderboard }` |
| `GET` | `/api/matches/:id/chat` | | | `{ messages }` (latest 50) |
| `POST` | `/api/matches/:id/chat` | fan | `{ text }` | `201`; `422` blocked; `429` too fast |
| `POST` | `/api/matches/:id/ask` | | `{ question }` | `{ answer }` |
| `POST` | `/api/matches/:id/simulate` | **admin** | `{ action: "next" \| "pause" \| "resume" }` | simulator status; `403` for fans |

**WebSocket:** `wss://krikbuzz-api-j01j.onrender.com/ws?matchId=demo&since=<seq>`. Message types: `ball` (with `seq`), `commentary`, `chat`, `over_result`, `leaderboard`, and `synced` once replay is complete.

**Conventions:** `bucket` is `0-5`, `6-10` or `11+`. `over` is 0-based as in cricket notation (balls 0.1 to 0.6 are over 0). `innings` keeps increasing as the demo loops: innings 1 and 2 are game 1, 3 and 4 are game 2, and so on.

## Run it locally

Requires Node 22, a Postgres database (a free [Neon](https://neon.tech) project works) and a [Groq](https://console.groq.com) API key.

```bash
git clone https://github.com/parinithad62/krikbuzz-live.git
cd krikbuzz-live

# API on http://localhost:3000
cd server
cp .env.example .env          # fill in the values below
npm install
npx prisma migrate deploy
npm run start:dev

# Web app on http://localhost:5173 (in a second terminal)
cd client
cp .env.example .env          # VITE_API_URL=http://localhost:3000
npm install
npm run dev
```

| Variable (`server/.env`) | Purpose |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Postgres pooled / direct connection strings |
| `JWT_SECRET` | Secret used to sign login tokens |
| `LLM_API_KEY` | Groq API key |
| `LLM_MODEL` / `LLM_COMMENTARY_MODEL` | Models for Ask + moderation / commentary |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Admin account created at startup |
| `SIM_INTERVAL_MS` | Milliseconds between balls (default 2500, max 3000) |
| `OVERS_PER_INNINGS` | Default 5 |
| `RUN_SIMULATOR` | `false` on any extra instance, so only one process bowls |

## Tests

```bash
cd server
npm test           # unit: cricket rules, scoreboard, prediction scoring, rate limit, moderation, AI guardrails, WebSocket replay
npm run test:e2e   # contract tests against a real database: health, auth, roles, matches, balls, predictions, leaderboard, chat, ask
```

## Deployment

| Part | Where | Settings |
|---|---|---|
| API + WebSocket hub | Render web service | root `server`; build `npm ci && npx prisma generate && npx prisma migrate deploy && npm run build`; start `npm run start:prod` |
| Web app | Render static site | root `client`; build `npm ci && npm run build`; publish `dist`; `VITE_API_URL` = API URL |
| Database | Neon Postgres | pooled URL for the app, direct URL for migrations |
| Keep-alive | cron-job.org | `GET /api/health` every 10 minutes so the free instance never sleeps and the match stays live |

## Project structure

```
krikbuzz-live/
├── server/                  NestJS API
│   ├── prisma/              schema and migrations
│   ├── src/
│   │   ├── auth/            signup, login, JWT guard, roles
│   │   ├── simulator/       cricket rules (pure) and the ball timer
│   │   ├── matches/         matches, balls, scoreboard maths and cache
│   │   ├── realtime/        WebSocket hub with replay
│   │   ├── predictions/     locking, scoring, leaderboard
│   │   ├── chat/            rate limiter, moderation
│   │   └── ai/              LLM client, commentary, Ask the match guardrails
│   └── test/                API contract tests
├── client/                  React web app
│   └── src/components/      score strip, commentary, predict, leaderboard, chat, ask
├── ARCHITECTURE.md
└── README.md
```

## Known limitations

- One server instance: WebSocket rooms and rate limits live in memory (Redis would share them across instances).
- AI commentary is limited by the free LLM quota; template lines fill the gaps.
- `GET /balls?since=0` returns the full history; a very long-running match would need paging.

## AI usage log

This project was built with substantial help from an AI assistant, which the challenge rules allow. By day:

- **21 Dec:** I chose the stack (NestJS, React, Postgres), created the repo and scaffolded the server and client, planned the architecture and guided the setup.
- **22 Dec:** Set up the Neon database, the Groq key and the `.env`, and ran the first migration. An AI assistant designed the Prisma data model (users, matches, balls).
- **23 Dec:** An AI assistant wrote the health e2e test, then generated the backend for auth, the ball simulator, the matches/balls API and the WebSocket hub with replay, plus unit and contract tests. I ran it locally and checked the simulator and the tests.
- **24 Dec:** An AI assistant generated predictions and the leaderboard, fan chat with rate limiting and moderation, AI commentary and Ask the match, with tests. I ran the migration and the tests.
- **25 Dec:** Did the React app: live scoreboard, ball feed with auto-reconnect, login, predictions, leaderboard, chat, Ask and admin panels, ran it against the local API.
- **27 Dec:** I tested every feature by hand, found the LLM 404 and daily-limit errors and the shutdown hang from the logs, deployed the API and web app on Render, set up the keep-alive job, created the demo accounts, and asked for a broadcast-style redesign of the UI. An AI assistant fixed those issues, added the scoreboard cache. Redesigned the UI, and wrote this README and ARCHITECTURE.md.
