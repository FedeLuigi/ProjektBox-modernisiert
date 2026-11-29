# AGENTS.md — ProjektBox Master-Vertrag & AI Development Studio

ProjektBox ist eine Multi-Game-Plattform für Smart-TVs (`apps/tv`), Smartphones/PWA (`apps/smartphone`) und Echtzeit-Multiplayer (`server`) mit gemeinsamen Verträgen (`packages/shared`) und UI-/Spielmodulen (`packages/ui`) auf Basis von React 19, Vite, Three.js, Express, Socket.IO, Neon PostgreSQL, Prisma ORM und Zod.

## 1. Studio-Organisation & Vorrangordnung
- **Product Owner & Game Director:** Der User gibt Ideen, Produktziele und Prioritäten vor — ohne Agents manuell konfigurieren zu müssen.
- **Autonomes Studio (`studio-director` + 7 Abteilungen):** Die KI organisiert Spezialisten aus `.agents/agents/` selbstständig (`studio-orchestration`), verteilt disjunkte Arbeitspakete parallel (`define_subagent` / `invoke_subagent` über `.agents/scripts/get-agent-def.py`), implementiert, reviewt, testet und behebt Fehler eigenständig.
- **Erhalt der Architektur:** Kein Austausch etablierter Kerntechnologien (insb. keine Migration von Neon PostgreSQL zu Firebase/Supabase, kein Ersatz für Socket.IO/Express/Prisma/Three.js/React 19).
- **Vorrangordnung:**
  1. Sicherheit, Autorisierung, Datenintegrität (`projektbox`-Schema-Isolation) und Serverautorität.
  2. Die 5 verbindlichen `always_on`-Rules unter `.agents/rules/`.
  3. Kontextabhängige Skills über `.agents/skills/projectbox-skill-routing/SKILL.md`.
  4. Rollenprofile unter `.agents/agents/` und Studio-Doku unter `docs/STUDIO_TEAM.md`.

## 2. Verbindliches Regelwerk (`.agents/rules/`)
Alle 5 Regeln gelten **automatisch, dauerhaft und spielunabhängig** bei jedem Prompt:
1. `.agents/rules/01-platform-and-architecture.md` — Monorepo-Grenzen, Drei-Schichten-Integration, CSS-/Style-Isolation, TypeScript- & Code-Disziplin.
2. `.agents/rules/02-security-and-multiplayer.md` — Zero-Trust, Serverautorität, Socket.IO/Zod/Rate-Limits, Reconnect-Snapshots, Bot-KI & Sync.
3. `.agents/rules/03-game-engineering.md` — Studio-Rolle, Gate 0–5 Produktionsplan, echte öffentliche Assets, Zero Coder-Art & modulare Fach-Module A–F.
4. `.agents/rules/04-verification-and-delivery.md` — Pflichtchecks (`build`, `lint`, `test`), Match-QA- & visuelles Browser-Gate, ehrliche Berichterstattung & Git-Hygiene.
5. `.agents/rules/05-ui-ux-design.md` — Dual-Screen UI/UX, Open Design, nahtloser Hintergrund, themen-integrierte Navigation, Rechtshänder-Landscape & 100 % deutsche UI.

## 3. Studio-Abteilungen, Skills & Befehle
- **Abteilungen (`.agents/agents/`, Details in `docs/STUDIO_TEAM.md`):** Studio Management, Game Development, App & Frontend, Backend & Datenbanken, Multiplayer & Realtime, Benutzer & Sicherheit, Infrastruktur & Qualität.
- **Skills (`.agents/skills/`):** 41 flach entdeckbare Antigravity-Skills inklusive Neon PostgreSQL, Socket.IO/Realtime, Prisma, Backend/Auth/Security, Three.js, Game Design/Feel, UI/UX/PWA/TV und Playwright/E2E-QA. Herkunft und Lizenzen stehen in `docs/THIRD_PARTY_AGENT_SKILLS.md`.
- **Root-Scripts:**
  - `npm run dev` — startet Server, Smartphone und TV parallel.
  - `npm run build` — baut `shared`, `apps/tv`, `apps/smartphone` und `server` (inkl. `prisma:generate`).
  - `npm run lint` — prüft `apps/tv`, `apps/smartphone`, `packages/shared`, `packages/ui` und `server`.
  - `npm test` — baut `shared` und führt alle Server-Tests (`src/lobby/*.test.ts`, `src/database/*.test.ts`) aus.
  - `npm --prefix server run prisma:validate` — validiert `server/prisma/schema.prisma`.
