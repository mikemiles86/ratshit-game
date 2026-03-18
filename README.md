# Rat Shit / 10k / Farkle (Web)

Production-style web implementation of Rat Shit with:

- **Single-player**: 1 human + up to 4 NPCs
- **Multiplayer**: real-time rooms across devices via Socket.IO
- **Server-authoritative gameplay** for multiplayer

## Canonical rules source

Rules fidelity follows:

- https://www.mike-miles.com/rat-shit/rules.html

Implemented scoring only includes listed rules:

- Single 1 = 100
- Single 5 = 50
- Straight 1-6 = 1000
- 3x1 = 1000
- 3x2 = 200
- 3x3 = 300
- 3x4 = 400
- 3x5 = 500
- 3x6 = 600
- Additional die beyond three-of-a-kind adds the same base value

No extra combos (three pairs, two triplets, etc.) are awarded by default.

## Features

- Landing page with mode selection + in-app rules modal
- Single-player setup with configurable NPC count and strategy profiles:
	- Conservative
	- Balanced
	- Aggressive
- Multiplayer:
	- Create/join room by code
	- Lobby with ready states
	- Host controls start + optional NPC seats
	- Live synchronized game state
	- Disconnect/reconnect support via session token
- Main game table:
	- Manual dice selection
	- Scoring-dice visual hints after each roll
	- Roll / Keep / Clear / Bank controls
	- Turn subtotal, banked totals, score tally
	- Activity log, final-round messaging, winner summary
	- Optional sound cues with mute toggle

## Architecture

See `docs/ARCHITECTURE.md`.

High-level modules:

- `src/lib/game/scoring.ts` — scoring + valid subset analysis
- `src/lib/game/engine.ts` — turn state transitions, 750 opening rule, hot dice, final round
- `src/lib/game/npc.ts` — NPC decision heuristics
- `src/server/multiplayer/service.ts` — room orchestration + anti-race sequencing
- `server.ts` — custom Next + Socket.IO server

## Ambiguity assumptions (documented)

1. Opening roll-off tie: tied players reroll until tie breaks.
2. Manual subset scoring: player chooses risk/reward subset; server validates legality.
3. Selecting >=3-of-a-kind uses extended-of-a-kind scoring (e.g., 4x1 = 2000).
4. Unlisted bonus patterns are disabled.

## Setup

### Prerequisites

- Node.js 20+
- npm 10+

### Install

- `npm install`

### Environment

Copy `.env.example` to `.env` if needed.

Available vars:

- `PORT` (default `3000`)
- `ROOM_STATE_FILE` (default `.data/rooms-state.json`)

### Run (dev)

- `npm run dev`

Open `http://localhost:3000`.

### Run tests

- `npm run test`

### Lint

- `npm run lint`

### E2E smoke test (Playwright)

- `npm run test:e2e`

## Testing coverage

Implemented tests include:

- **Unit** (`src/lib/game/scoring.test.ts`)
	- Canonical scoring cases
	- Extended-of-kind scoring
	- Invalid selection rejection
	- Manual subset validation
- **Flow integration** (`src/lib/game/engine.test.ts`)
	- Opening 750 rule
	- Hot dice
	- Final round completion + winner state
- **Multiplayer integration** (`src/server/multiplayer/service.test.ts`)
	- Room create/join/start/action sequencing
	- Stale action rejection
	- Reconnect by token

## Deployment notes

This app uses a custom Node server for Socket.IO (`server.ts`).

Deploy to platforms supporting long-lived WebSocket Node processes (e.g., Fly.io, Railway, Render, self-hosted VM/container).

Typical production flow:

1. `npm ci`
2. `npm run build`
3. `npm run start`

For horizontal scaling, use:

- Shared state store (Redis/Postgres) instead of file persistence
- Socket.IO adapter (Redis adapter)

## Accessibility and UX highlights

- Semantic controls and focus outlines
- Keyboard/touch-friendly button sizes
- Non-color-only state indicators (text labels for ready/on-board states)
- Clear distinction between turn subtotal and banked score
- Explicit messaging for 750 opening threshold and busts
- `aria-live` and `role="alert"` status/error announcements
- `prefers-reduced-motion` handling for animation accessibility
