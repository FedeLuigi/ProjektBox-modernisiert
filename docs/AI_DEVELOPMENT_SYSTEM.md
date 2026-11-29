# ProjektBox — Antigravity AI Development System & Autonomous Studio

Dieses Dokument beschreibt die technische Einrichtung des autonomen KI-Entwicklungsstudios im Repository (`AGENTS.md`, `.agents/`, `docs/`). Die vollständige Team- und Rollenübersicht liegt in `docs/STUDIO_TEAM.md`.

## Dateien & Antigravity-Discovery
- `AGENTS.md`: Master-Vertrag, Prioritäten, Tech-Stack-Schutz und Root-Befehle (durch Antigravity `always_on` geladen).
- `.agents/rules/01..05-*.md`: 5 dauerhafte `always_on`-Leitlinien (Architektur, Security/Multiplayer, Game Engineering, Verifikation, Dual-Screen UI/UX).
- `.agents/skills/<skill>/SKILL.md`: 41 direkt auf oberster Ebene platzierte Skills (Antigravity scannt `.agents/skills/` genau 1 Ebene tief).
- `.agents/agents/<role>.md`: 29 spezialisierte Rollenprofile über alle 7 Studio-Abteilungen.
- `.agents/scripts/get-agent-def.py`: Extrahiert jedes Rollenprofil als JSON für Antigravitys `define_subagent` + `invoke_subagent` (`--list`, `--validate-all`, `<agent-name>`).

> **Wichtiger Discovery-Hinweis:** Alle Skills liegen absichtlich direkt unter `.agents/skills/<name>/SKILL.md` (ohne verschachtelte Kategorien-Ordner), da Antigravitys Workspace-Skill-Discovery Unterordner nur 1 Ebene tief einliest.

## Autonomes Studio-Profil
- **User-Rolle:** Ausschließlich Game Director & Product Owner (Ideen, Ziele, Prioritäten, Freigaben bei kritischen Produkt-/Kosten-/Produktionsentscheidungen).
- **Studio-Autonomie (`full`):** `studio-director` analysiert Anforderungen, prüft realen Code, wählt Spezialisten aus `.agents/agents/` & Skills via `projectbox-skill-routing`, startet unabhängige Subagents parallel ohne Dateikonflikte, implementiert, reviewt (`qa-security-reviewer`), testet (`build`, `lint`, `test`, Browser/Playwright) und dokumentiert ehrlich.
- **Tech-Stack-Garantie:** React 19, Vite, VitePWA, Three.js, Express, Socket.IO, Neon PostgreSQL (Schema `projektbox`), Prisma ORM und Zod bleiben erhalten. Keine ungefragte Migration zu Supabase, Firebase oder alternativen Game Engines.

## Studio-Rollen & Fachabteilungen (Kurzüberblick)
1. **Studio Management:** `studio-director`, `technical-director`, `project-manager`, `game-director`, `architect`
2. **Game Development:** `game-developer`, `gameplay-engineer`, `threejs-engineer`, `game-designer`, `level-designer`, `animation-engineer`, `game-qa-engineer`
3. **App & Frontend:** `frontend-specialist`, `smartphone-pwa-developer`, `tv-app-developer`, `ux-accessibility-designer`
4. **Backend & Datenbanken:** `backend-specialist`, `neon-database-engineer`, `prisma-engineer`
5. **Multiplayer & Realtime:** `network-programmer`, `lobby-session-engineer`, `multiplayer-qa-engineer`
6. **Benutzer & Sicherheit:** `security-engineer`, `auth-privacy-engineer`
7. **Infrastruktur & Qualität:** `devops-engineer`, `performance-analyst`, `qa-lead`, `playwright-qa-engineer`, `qa-security-reviewer`

## ProjektBox-Hinweise & Qualitätsregeln
- `npm run build` baut `@projektbox/shared`, `apps/tv`, `apps/smartphone` und `server` (inkl. Prisma Client).
- `npm run lint` prüft `apps/tv`, `apps/smartphone`, `packages/shared`, `packages/ui` und `server`.
- `npm test` baut `@projektbox/shared` und führt `server/src/lobby/*.test.ts` + `server/src/database/*.test.ts` aus.
- `registerType: 'autoUpdate'` in `apps/smartphone` garantiert keine atomare Client-Versionsgleichheit — Socket- und API-Verträge daher rückwärtskompatibel halten.
- Statusberichte unterscheiden strikt zwischen tatsächlich ausgeführten Checks (Terminal/Browser/Playwright) und nicht geprüften Bereichen.
