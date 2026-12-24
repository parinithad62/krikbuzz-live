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
- [ ] Predictions
- [ ] Fan chat
- [ ] AI commentary and Ask the match

## AI usage log
- 21 Dec: Planned the architecture.
- 22 Dec: Designed the Prisma data model (users, matches, balls).
- 23 Dec: Written the health endpoint e2e test.
- 23 Dec: An AI assistant generated the backend code for auth, the ball simulator, the matches/balls API and the WebSocket hub with replay, plus unit and contract tests.
