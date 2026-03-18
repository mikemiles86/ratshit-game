# Architecture Notes

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS
- Custom Node server (`server.ts`) hosting Next and Socket.IO
- Pure domain game engine (`src/lib/game/*`)
- File-based persistence (`.data/rooms-state.json`) for room metadata, players, current match state, and reconnect token continuity

## Layering

1. **Domain Rules Engine** (`src/lib/game`)
   - Deterministic scoring and turn transitions
   - No UI/network dependencies
   - Tested with Vitest
2. **Multiplayer Service** (`src/server/multiplayer/service.ts`)
   - Room/lobby orchestration
   - Idempotent action sequencing (`seq` per player)
   - Disconnect/reconnect lifecycle
   - NPC auto-turns in multiplayer when present
3. **Transport Layer** (`server.ts`)
   - Socket.IO events for room and gameplay actions
   - Broadcasts canonical room snapshots
4. **UI Layer** (`src/app/*`)
   - Landing, single-player, multiplayer, and rules modal
   - Manual dice selection with validation feedback

## Persistence Strategy

Current persistence is JSON-file based for local/dev simplicity.

Swappability path to Postgres:
- Replace `saveToDisk` / `loadFromDisk` with repository methods (same service API)
- Keep socket and domain layers unchanged

## Integrity Model

- Server generates multiplayer dice rolls
- Server validates selected scoring subsets
- Server enforces turn order
- Stale/replayed actions rejected via per-player monotonic sequence numbers

## UX & Accessibility (WCAG 2.1 alignment)

- Live status updates use `aria-live` and actionable errors use `role=\"alert\"`
- Dialogs include semantic attributes (`role=\"dialog\"`, `aria-modal`, labels)
- Keyboard support for dismissing modals (Escape)
- Visible focus indicators for interactive controls (`:focus-visible` styling)
- Non-color-only game affordances:
   - Active player rows include text labels (`• active`)
   - Scoring dice are highlighted and accompanied by explanatory text
- Reduced-motion support (`prefers-reduced-motion`) for animation-sensitive users

## NPC pacing model

- Single-player NPC actions are intentionally delayed for readability.
- Multiplayer NPC actions are server-scheduled with per-room delay timers, with broadcasts between actions so users can follow each NPC decision step-by-step.

## Ambiguity Decisions

- Opening roll-off ties reroll among tied players
- Manual scoring selection is default (no forced auto-scoring)
- For selected sets of >=3 of a kind, scoring uses the canonical extended-of-a-kind rule
- Unlisted house-rule combinations are disabled by default
