# Integrierte Agent-Teams & Skills – Quellen und Lizenzen

Ausgewählte Open-Source-Skills und Studio-Rollen wurden geprüft, mit dem ProjektBox-Tech-Stack (React 19, Vite, Three.js, Express, Socket.IO, Neon PostgreSQL, Prisma ORM, Zod) abgeglichen und direkt unter `.agents/skills/` (1 Ebene tief für sichere Antigravity-Discovery) sowie `.agents/agents/` integriert.

Inkompatible Inhalte (z. B. Unity-/Unreal-/Godot-Engine-Spezialisten, Supabase-/Firebase-Datenbank-Empfehlungen, veraltete Collaboration-Lock-Prompts) wurden bewusst herausgefiltert.

## 1. Game Development & Studio-Hierarchie
- **Quelle A:** https://github.com/gamedev-skills/awesome-gamedev-agent-skills
  - **Integriert:** `game-ui-ux`, `game-feel`, `performance-optimization`, `create-game-assets`, `threejs-scene-setup`, `threejs-materials-lighting`, `threejs-gltf-loading`
  - **Lizenz:** Apache License 2.0 (`docs/licenses/awesome-gamedev-agent-skills-LICENSE`, `awesome-gamedev-agent-skills-NOTICE`)
- **Quelle B:** https://github.com/furyfish/Antigravity-Game-Studios
  - **Integriert & an ProjektBox angepasst:** Studio-Hierarchie, Subagent-Extraktor (`.agents/scripts/get-agent-def.py`), Team-Orchestrierung (`studio-orchestration`) sowie angepasste Rollenprofile (`technical-director`, `project-manager`, `game-director`, `gameplay-engineer`, `game-designer`, `level-designer`, `animation-engineer`, `game-qa-engineer`, `ux-accessibility-designer`, `network-programmer`, `security-engineer`, `devops-engineer`, `performance-analyst`, `qa-lead`)
  - **Lizenz:** MIT License (`docs/licenses/Antigravity-Game-Studios-LICENSE`)

## 2. Neon PostgreSQL Database Engineering
- **Quelle:** https://github.com/neondatabase/agent-skills
  - **Integriert:** `neon-postgres` (inkl. `references/branching.md`, `egress-optimization.md`, `full-text-search.md`, `hybrid-search.md`, `vector-search.md`)
  - **Hinweis:** ProjektBox nutzt weiterhin Prisma ORM über das isolierte Schema `projektbox` (`DATABASE_URL` pooled + `DIRECT_URL` direct). Drizzle-spezifische Referenzdateien (`lakebase-search-drizzle.md`) sowie Skills für Neon Auth/Cloud-Functions wurden nicht übernommen, um die bestehende Express-/Prisma-Architektur unverändert zu erhalten.
  - **Lizenz:** Apache License 2.0 (`docs/licenses/neondatabase-agent-skills-LICENSE`)

## 3. Realtime, Multiplayer, Auth & 3D WebGL
- **Quelle:** https://github.com/omer-metin/skills-for-antigravity
  - **Integriert:** `realtime-engineer`, `game-networking`, `auth-specialist`, `threejs-3d-graphics` (jeweils inklusive `references/patterns.md`, `sharp_edges.md`, `validations.md`)
  - **Lizenz:** Apache License 2.0 (`docs/licenses/omer-metin-skills-LICENSE`)

## 4. Prisma, Backend, API Security & Webapp Testing
- **Quelle A:** https://github.com/lmottta/antigravity-skills
  - **Integriert:** `prisma-expert`, `backend-dev-guidelines`, `api-security-best-practices`, `broken-authentication` (`name`-Frontmatter normalisiert), `webapp-testing` (inkl. `scripts/with_server.py`)
  - **Lizenz:** MIT License (`docs/licenses/lmottta-skills-LICENSE`)
- **Quelle B:** https://github.com/danielteles/awesome-agent-skills
  - **Integriert:** `core-typescript`, `architecture-and-design`, `react`, `accessibility`, `styling-and-design-tokens`, `web-performance`, `test-quality`, `e2e-testing`, `component-api-design`, `frontend-code-review`
  - **Lizenz:** CC BY 4.0 (`docs/licenses/awesome-agent-skills-LICENSE`)

## 5. ProjektBox Studio-eigene Skills
- `multiplayer-lobby-engineering`, `auth-and-accounts`, `pwa-tv-platform`, `projectbox-skill-routing`, `database-migration`, `new-game`, `feature-development`, `bug-fixing`, `security-audit`, `performance-audit`, `project-analysis`, `release-check`, `testing-and-qa` (`studio-orchestration` siehe Abschnitt 1 Quelle B).

## Wartung
- Antigravity-Workspace-Skills müssen direkt unter `.agents/skills/<skill-name>/SKILL.md` liegen (1 Verzeichnisebene tief).
- Vor Upstream-Updates Lizenzen, Tech-Stack-Kompatibilität (insb. kein Supabase/Firebase/Godot/Unity-Drift) und Discovery mittels Antigravity prüfen.
