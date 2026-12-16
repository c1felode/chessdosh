# Chessdosh API handoff

Continue the Tier 1 backend in `api/`. Read [the product plan](chess-platform-plan%281%29.md), especially sections 3, 4, 7, 8, 13, and 15. The user reviews each checkpoint before authorizing the next one. Start with **automatic opening and gambit detection**. Implement and verify that checkpoint, report the changes and test results, then wait for the user. Keep work in `api/` until the user asks to start the client.

## Current implementation

- NestJS 11, TypeScript, Prisma 7.6, PostgreSQL, `chess.js` 1.4, and Socket.IO 4.8. `npm run build` generates Prisma types before compiling. The default port is `3001`.
- `GET /health` checks the server. `GET /health/database` checks the database connection.
- `POST /auth/register`, `POST /auth/login`, and `GET /me` support student and teacher accounts, bcrypt, JWTs, and rate limits. Roles live in the database. New accounts start at 800 in bullet, blitz, and rapid.
- `POST /classes`, `POST /classes/join`, `GET /classes`, `GET /classes/:id`, and `GET /classes/:id/members` support teacher-owned classes and student invite codes. The class owner sees the code. Class members can see the roster’s nicknames and ratings.
- `POST /games`, `GET /games/:id`, `GET /games/:id/pgn`, and `GET /ratings/me` cover rooms, completed games, PGN, and ratings. The gateway covers authenticated joins, moves, resignations, draw offers, matchmaking, and rematches. Socket.IO accepts the JWT in `auth.token`. HTTP uses `Authorization: Bearer <token>`. Time-control payloads use `{ base, inc }` in seconds.
- Live rooms, queues, and rematch offers are in memory. The server validates moves and tracks both clocks. Finished results and Elo changes are saved in one transaction keyed by game ID. A lost save acknowledgement was tested to confirm Elo is applied once. Classical games are unrated.

The build and representative HTTP and WebSocket flows passed against isolated PostgreSQL test databases. See `api/src/auth/`, `api/src/classes/`, `api/src/games/`, and `api/prisma/schema.prisma` for the actual contracts. Reuse the current modules and data model.

## Local database checkpoint

The local PostgreSQL 18 database `chessdosh` exists in pgAdmin. The scoped `chessdosh_api` login was verified to connect. At handoff, `MIGRATION_DATABASE_URL` was pending and the accounts/classes and game-results migrations had not been applied locally.

Use `api/.env.example` for variable names. `DATABASE_URL` is for the runtime role, and `MIGRATION_DATABASE_URL` is for an existing authorized migration connection. When it is available, run `npm run db:status` and `npm run db:migrate` from `api/`, then verify the runtime role’s access to the application tables on `chessdosh`. Keep credentials in the local ignored `.env` file and use the existing authorized connection for any SQL grants. If migration access is pending, verify the work against an isolated database and report the local blocker. Preserve migration history and existing data.

## Remaining checkpoints

### 1. Opening and gambit detection

- Import the Lichess opening data described in M3 and record the upstream revision and license. Build the lookup with the installed `chess.js` version. Use the first four FEN fields as the position key so transposed move orders can match.
- Look up openings after legal moves, remember the deepest matching opening and gambit, and use the gambit for the title when one was found. Expose the result in live game snapshots and archived games. Keep archived games created before this feature readable.
- Add a gambit catalog with `GET /gambits` and `GET /gambits/:slug`. Return named lines and SAN moves or position data the client can use for a preview. Cover the plan’s catalog search and only offer filters supported by the data.
- Verify `1. e4 e5 2. f4` produces **King’s Gambit**, a transposed move order finds the same position, and the title survives game completion and archive reload.

### 2. Coach API

- Build `POST /coach/explain` for authorized game participants. Use the game history and `chess.js` to verify the position, played move, and legal suggested move. Validate the engine facts and language received from the client. Client-side Stockfish analysis is a separate client task.
- Support Uzbek and Russian, with English as outlined in the plan. Cache explanations, cap requests at three explanations per player per game, and add rate limits. Use the provider chain in section 15 and make the chess-based fallback work with no provider keys. Include the explanation source in the response.
- Send only validated chess facts, language, and an approximate rating when needed. Keep provider credentials server-side and keep student names, nicknames, class and school data, and arbitrary user text out of provider requests.
- Verify access, invalid input, both required languages, cache reuse, request limits, and provider failure with a mock or fallback. Report which providers were actually tested.

### 3. Live teacher dashboard API

- Add `class:watch` with ownership checks and publish the initial live class games via `class:games`. Publish updates via `class:move` using the existing game events and server clock snapshots. Return only games associated with the requested class. Define the association explicitly where students share multiple classes.
- Verify a teacher can view their class’s live boards, moves, clocks, and openings. Verify other teachers and students cannot subscribe to that dashboard.

### 4. Round-robin tournaments

- Implement the tournament routes in section 8 for class-scoped creation, registration, start, round advancement, and standings. Restrict management to the owning teacher and entry to eligible students.
- Generate pairings for even and odd entrant counts, including byes and reasonable color balance. Reuse the game service for moves and clocks. Record a game’s tournament result once and update standings using win/draw/loss points and Buchholz.
- Verify that each pair meets once, repeat requests cannot duplicate registrations or results, and the standings update when a game finishes.

### 5. Final API verification

- Audit the Tier 1 checklist against the actual behavior. In particular, verify clock expiry and reconnect behavior and check the plan’s 30-second abandonment rule before claiming it is implemented.
- From `api/`, run `npm ci` for a fresh checkout, `npm run build`, and `npm run start:dev`. Verify the full flow with multiple accounts and WebSocket clients. Apply and verify migrations on an authorized database, or report the remaining local setup blocker.
- For every checkpoint, report what changed, which commands and flows passed, and what remains unverified. Stop for the user’s review before moving on.
