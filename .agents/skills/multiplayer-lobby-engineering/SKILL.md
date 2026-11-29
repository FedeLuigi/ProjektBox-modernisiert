---
name: multiplayer-lobby-engineering
description: ProjektBox-specific engineering guide for Lobby lifecycle (create, join, leave, public/private rooms, room codes, invites, host migration, TV host lock, ready status, matchmaking), authoritative Game Sessions, reconnect snapshots, bot simulation, and persistent results/leaderboards over Socket.IO, Express, and Prisma.
---

# Multiplayer & Lobby Engineering (ProjektBox)

Use this skill alongside `realtime-engineer`, `game-networking`, and `.agents/rules/02-security-and-multiplayer.md` for any lobby, matchmaking, session recovery, or multiplayer feature.

## Core Architecture in ProjektBox

- **Shared Contracts (`packages/shared/src/`):** `SOCKET_EVENTS`, `Lobby` / `Player` types, and Zod schemas in `validation/socketSchemas.ts`.
- **Server Orchestration (`server/src/lobby/`):** `lobbyManager.ts` (authoritative lobby/game state), `socketHandlers.ts` (Zod validation + `rateLimiter.ts` + authorization), `simulationBotRunner.ts`, `stateStore.ts`.
- **Phase Timers (`server/src/games/phaseScheduler.ts`):** Server-authoritative timeouts even if clients stall or disconnect.
- **Persistence (`server/src/database/`):** `HybridPersistenceStore` writes lobbies, participants, sessions, `GameResult`, and `PlayerStats` to Neon PostgreSQL (`projektbox` schema) with Redis/JSON fallback.

## Mandatory Domain Checklist

### 1. Lobby Lifecycle & Access Control
- Validate room creation/join payloads with Zod (`socketSchemas.ts`); enforce room code normalization, capacity (`minPlayers`..`maxPlayers`), and public/private visibility.
- Guard every privileged action (game switch, settings change, start match, kick/host actions) with server-side `isHost` / `isTvMode` checks (in TV mode, smartphone controllers must remain locked from TV-lobby admin actions).
- Support invite links / QR codes cleanly (`apps/tv` displays code + QR; `apps/smartphone` supports manual code or `jsqr` scan).

### 2. Matchmaking, Ready State & Bots
- Enforce ready status transitions and minimum active human/bot player rules cleanly.
- Support instant solo/bot simulation modes (`simulationBotRunner.ts`) with clean lobby teardown on exit so no orphan bot lobbies leak memory or DB rows.

### 3. Authoritative Game Sessions & Secret Isolation
- Control game start, phases, turns, bets, scores, eliminations, rematch votes, and end-of-match transitions solely on the server.
- Strip per-recipient secrets (hole cards, secret words, private answers, TV redactions) inside `sanitizeLobbyForClient` before any HTTP or Socket emission.
- Protect state mutations against duplicate/out-of-order deliveries with `actionId` / `processedActionIds` / `stateVersion`.

### 4. Disconnect, Reconnect & Host Migration
- Distinguish transient disconnects (preserve slot during reconnect window), explicit leaves, refresh-before-old-disconnect socket handovers, and 60s expiry -> `offline`.
- Reconcile reconnecting clients from full authoritative server snapshots (`lobby` + sanitized `gameState` + active timers), never relying solely on Socket.IO connection state recovery.
- Rotate/validate host migration deterministically with explicit grace windows (`hostDisconnectDeadline`).

### 5. Results, Leaderboards & Stats
- Commit `GameResult` and `PlayerStats` transactionally via `prisma.$transaction` with idempotency keys (`@@unique([gameId, startedAt, finishedAt])`).
- Back every change with integration tests in `server/src/lobby/*.test.ts`.
