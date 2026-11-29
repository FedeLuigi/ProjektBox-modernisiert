---
name: studio-orchestration
description: >-
  Autonomous studio orchestration for ProjektBox: maps user goals (Game Director & Product Owner) into parallel specialist tasks across 7 departments via define_subagent and invoke_subagent while preserving Neon, Socket.IO, Express, Prisma, React 19, and Three.js boundaries. Adapted from Antigravity-Game-Studios (MIT).
---

# ProjektBox Studio Orchestration

Use this workflow whenever executing non-trivial features, new games, refactors, multi-layer bug fixes, or platform upgrades in ProjektBox. The user is the **Game Director & Product Owner**; the AI acts autonomously across all technical & creative studio roles without interrupting for routine technical choices.

## Studio Command Hierarchy

```text
Game Director & Product Owner (User — Goals, Vision, Priorities)
 └─ studio-director (Lead Coordinator & Autonomous Execution)
     ├─ Management: technical-director, project-manager, game-director, architect
     ├─ Game Dev: game-developer, gameplay-engineer, threejs-engineer, game-designer, level-designer, animation-engineer, game-qa-engineer
     ├─ App & Frontend: frontend-specialist, smartphone-pwa-developer, tv-app-developer, ux-accessibility-designer
     ├─ Backend & DB: backend-specialist, neon-database-engineer, prisma-engineer
     ├─ Multiplayer & Realtime: network-programmer, lobby-session-engineer, multiplayer-qa-engineer
     ├─ Users & Security: auth-privacy-engineer, security-engineer
     └─ Infra & QA: devops-engineer, performance-analyst, qa-lead, playwright-qa-engineer, qa-security-reviewer
```

## Autonomous 10-Step Production Flow

1. **Anforderung analysieren:** Parse goal, target apps (`apps/tv`, `apps/smartphone`, `packages/ui`, `packages/shared`, `server`), constraints, and Definition of Done.
2. **Bestehenden Code prüfen:** Read relevant files, schemas (`server/prisma/schema.prisma`, `packages/shared/src/`), registries (`registry.ts`), and tests before designing changes.
3. **Spezialisten & Skills auswählen:** Map tasks using `projectbox-skill-routing` and load only needed specialist briefs from `.agents/agents/<role>.md`.
4. **Aufgaben verteilen & Konflikte verhindern:** Assign strict per-agent file/directory ownership (e.g., `packages/shared` contracts first, then parallel `server/` vs `packages/ui/` owners — never let two parallel subagents edit the same file).
5. **Abhängigkeiten bestimmen:** Enforce monorepo build order: `packages/shared` -> `server` & `packages/ui` -> `apps/tv` & `apps/smartphone`.
6. **Subagents dynamisch starten (falls parallel sinnvoll):**
   ```bash
   python3 .agents/scripts/get-agent-def.py <agent-name>
   ```
   Call `define_subagent` with the returned definition and `invoke_subagent` with tight, self-contained prompts.
7. **Implementierung durchführen:** Follow `.agents/rules/01`–`05` strictly; keep Tech Stack intact (Neon PostgreSQL + Prisma + Express + Socket.IO + Zod + React 19 + Vite + Three.js).
8. **Unabhängiges Code- & Security-Review:** Run `qa-security-reviewer` / `security-engineer` perspective over the final diff.
9. **Tests & Verifikation ausführen:** Always run `npm run build`, `npm run lint`, and `npm test` (plus Playwright/Browser checks when UI/runtime behavior changes). Fix failures autonomously and re-run.
10. **Ehrlich dokumentieren:** Update docs if contracts/architecture changed, report exact command results, and explicitly note any untested runtime/browser areas.

## Escalation Boundaries (When to Ask the User)

Never ask for technical micro-decisions. Escalate ONLY for:
- Major product/game-direction trade-offs or conflicting requirements
- Destructive or irreversible DB operations or production deployments
- Missing credentials, external service access, or paid resource choices
