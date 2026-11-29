---
name: projectbox-skill-routing
description: >-
  ProjectBox-specific dispatcher for choosing engineering, game-development,
  Neon PostgreSQL, Socket.IO multiplayer, auth/security, and PWA/TV skills across all 7 studio departments.
  Use at the start of substantial feature, game, lobby, DB, auth, UI, performance, or review work.
---

# ProjectBox Skill Routing

Load only the smallest relevant set of installed skills. Read each selected `SKILL.md` (and only the `references/` files you actually need for that task). Do not bypass ProjektBox's fixed tech stack (React 19, Vite, Three.js, Express, Socket.IO, Neon PostgreSQL `projektbox` schema, Prisma ORM, Zod).

## Studio Autonomous Orchestration

- For multi-layer tasks or high-level Game Director requests (*„Entwickle ein neues Game“*, *„Erstelle ein neues Lobby-System“*, *„Verbessere die Smartphone-App“*, *„Optimiere die Datenbank“*, *„Behebe alle Fehler“*):
  load `studio-orchestration` first and dispatch specialists from `.agents/agents/` (using `python3 .agents/scripts/get-agent-def.py <slug>` + `define_subagent` / `invoke_subagent` when running parallel tracks).

## Routing Table

| Task / Domain | Skills to Load | Primary Studio Agents |
|---|---|---|
| Autonomous multi-agent studio execution | `studio-orchestration` + `project-analysis` | `studio-director`, `project-manager` |
| TypeScript & Monorepo architecture | `architecture-and-design` + `core-typescript` | `technical-director`, `architect` |
| Express API, Routes, Validation, Zod | `backend-dev-guidelines` + `api-security-best-practices` + `core-typescript` | `backend-specialist` |
| Neon PostgreSQL, Pooling, Egress, Branching | `neon-postgres` + `database-migration` | `neon-database-engineer` |
| Prisma Schema, Relations, Additive Migrations | `prisma-expert` + `database-migration` + `neon-postgres` | `prisma-engineer`, `neon-database-engineer` |
| Socket.IO, Presence, Sync, Reconnects, Netcode | `realtime-engineer` + `game-networking` + `multiplayer-lobby-engineering` | `network-programmer`, `lobby-session-engineer` |
| Lobby System, Public/Private Rooms, Matchmaking, Bots | `multiplayer-lobby-engineering` + `realtime-engineer` | `lobby-session-engineer`, `multiplayer-qa-engineer` |
| Accounts, Login, Registration, Password Hashing, Privacy | `auth-and-accounts` + `auth-specialist` + `broken-authentication` + `api-security-best-practices` | `auth-privacy-engineer`, `security-engineer` |
| React Components, Hooks, State, Shared UI API | `react` + `component-api-design` + `core-typescript` | `frontend-specialist` |
| Smartphone App, VitePWA, Manifest, Service Worker | `pwa-tv-platform` + `react` + `accessibility` | `smartphone-pwa-developer`, `ux-accessibility-designer` |
| Smart-TV App, D-Pad Focus, Couch Legibility, QR Join | `pwa-tv-platform` + `accessibility` + `game-ui-ux` | `tv-app-developer`, `ux-accessibility-designer` |
| UI/UX Open Design, Styles, Tokens, Contrast | `styling-and-design-tokens` + `accessibility` + `game-ui-ux` | `ux-accessibility-designer` |
| New Game or Full Game Rebuild (Gate 0–5) | `new-game` + `studio-orchestration` + `game-ui-ux` + `game-feel` + `performance-optimization` + `multiplayer-lobby-engineering` | `game-director`, `game-developer`, `game-designer`, `gameplay-engineer` |
| Game Mechanics, Feel, Assets, Level/Balance | `game-ui-ux` + `game-feel` + `create-game-assets` + `performance-optimization` | `gameplay-engineer`, `animation-engineer`, `game-designer`, `level-designer` |
| Three.js 3D Scenes, GLTF/GLB, Lighting, Shaders | `threejs-scene-setup` + `threejs-gltf-loading` + `threejs-materials-lighting` + `threejs-3d-graphics` | `threejs-engineer` |
| Performance Profiling & Optimization | `performance-audit` + `web-performance` + `performance-optimization` | `performance-analyst` |
| Unit / Server / Multiplayer Integration Tests | `testing-and-qa` + `test-quality` | `qa-lead`, `game-qa-engineer`, `multiplayer-qa-engineer` |
| Browser E2E & Playwright Verification | `e2e-testing` + `webapp-testing` + `pwa-tv-platform` | `playwright-qa-engineer` |
| Security Audit & Diff Code Review | `security-audit` + `frontend-code-review` + `api-security-best-practices` | `qa-security-reviewer`, `security-engineer` |
| Bug Fixing & Release Readiness | `bug-fixing` / `release-check` + `testing-and-qa` | `qa-lead`, `devops-engineer` |

## Tech-Stack Non-Negotiables

- **Keep existing architecture:** React 19, Vite, VitePWA, Three.js, Express, Socket.IO, Neon PostgreSQL (`schemas = ["projektbox"]`), Prisma ORM, Zod.
- **Ignore incompatible upstream snippets:** Never switch from Neon to Firebase/Supabase, never replace Prisma with Drizzle unless explicitly requested, and never adopt Godot/Unity/Unreal C#/GDScript runtime examples from multi-engine reference docs.
