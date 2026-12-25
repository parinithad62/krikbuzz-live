# Krikbuzz Live

Real-time cricket match centre with AI commentary, predictions and fan chat.

## Stack
NestJS (API + WebSocket), React (Vite), Postgres

## Setup
Coming soon.

## Feature status
- [x] Health endpoint
- [x] Auth and roles (signup, login, JWT Bearer tokens, fan/admin enforced on the server)
- [x] Live feed (ball simulator for match `demo`, balls stored with `seq`, scoreboard)
- [x] Realtime WebSocket (`/ws?matchId=&since=`, reconnect replay)
- [x] Predictions + live leaderboard (locked when the over starts, one per fan per over, 10/3 points)
- [x] Fan chat (realtime, 5 messages per 10 s, AI moderation returns HTTP 422)
- [x] AI commentary for every ball (async, never blocks the feed, template fallback)
- [x] Ask the match (answers only from stored data, numbers checked against the facts)
- [~] Frontend (React): live scoreboard and ball feed done; login, predictions, chat and Ask in progress
- [ ] Deployment

## AI usage log
- 21 Dec: Planned the architecture.
- 22 Dec: Designed the Prisma data model (users, matches, balls).
- 23 Dec: Written the health endpoint e2e test.
- 23 Dec: An AI assistant generated the backend code for auth, the ball simulator, the matches/balls API and the WebSocket hub with replay, plus unit and contract tests.
- 24 Dec: An AI assistant generated predictions/leaderboard, fan chat with rate limiting and moderation, AI commentary and Ask the match, with unit and contract tests.
- 25 Dec: An AI assistant generated the React live scoreboard and ball-by-ball feed with auto-reconnect.
