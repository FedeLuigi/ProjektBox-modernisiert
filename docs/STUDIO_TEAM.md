# ProjektBox Autonomous AI Development Studio — Team & Architektur

Dieses Dokument beschreibt die vollständige Teamstruktur, Abteilungen, Verantwortlichkeiten und den autonomen Arbeitsablauf des ProjektBox AI Development Studios in Google Antigravity.

---

## 1. Rollenverständnis & Tech-Stack-Garantie

- **Game Director & Product Owner:** **Du (User)** — gibst Ziele, Ideen, Prioritäten und Änderungswünsche vor (z. B. *„Entwickle ein neues Game“*, *„Optimiere die Datenbank“*, *„Erweitere das Multiplayer-System“*).
- **Autonomes Studio:** Das KI-Studio plant selbstständig, verteilt disjunkte Arbeitspakete parallel an Spezialisten, implementiert Änderungen sauber über alle Schichten, prüft Qualität & Sicherheit, testet Änderungen und behebt Fehler eigenständig.
- **Unveränderter Tech-Stack:**
  - Frontend: **React 19**, **Vite**, **VitePWA**, **Three.js**, **Tailwind CSS** (`apps/tv`, `apps/smartphone`, `packages/ui`)
  - Verträge & Validierung: **TypeScript**, **Zod** (`packages/shared`)
  - Backend & Realtime: **Express**, **Socket.IO**, optionaler Redis-Adapter (`server`)
  - Datenbank & Persistenz: **Neon PostgreSQL** (Schema `projektbox`, Runtime `DATABASE_URL` pooled + Migrations/Dump `DIRECT_URL`), **Prisma ORM**, Hybrid-Fallback (`HybridPersistenceStore`)

---

## 2. Studio-Hierarchie (7 Abteilungen, 29 fokussierte Agenten)

Doppelte oder widersprüchliche Rollen wurden bewusst konsolidiert. Alle angeforderten Fachrollen sind eindeutig einem Spezialisten in `.agents/agents/<slug>.md` zugeordnet:

### A. Studio Management
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `studio-director` | **Studio Director** | Gesamtkoordination, Aufgabenverteilung an Abteilungen, Konfliktfreie Parallelisierung (`studio-orchestration`, `projectbox-skill-routing`) |
| `technical-director` | **Technical Director** | Tech-Stack-Schutz, Performance-/Security-Budgets, Cross-System-Entscheidungen (`architecture-and-design`, `performance-audit`) |
| `project-manager` | **Project Manager / Producer** | Arbeitspakete, Abhängigkeiten (`shared -> server/ui -> apps`), Scope-Kontrolle (`feature-development`, `release-check`) |
| `game-director` | **Game Director** | Kreative Vision, Genre-Identität, Gate 0–5, Art Direction, Dual-Screen-Parität (`new-game`, `game-ui-ux`, `create-game-assets`) |
| `architect` | **Software Architect** | Monorepo-Grenzen, Shared-Verträge, Game-/UI-Registries, API-/Socket-Design (`architecture-and-design`, `component-api-design`) |

### B. Game Development
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `game-developer` | **Senior Game Developer** | Drei-Schichten-Spielintegration (`shared` + `server` + `ui`), modulare Dateiaufteilung (`new-game`, `game-ui-ux`, `game-feel`) |
| `gameplay-engineer` | **Gameplay Engineer** | Kernmechaniken, Vertical Slices, 60-FPS-Ref-Loops, Input-Buffering, Drag & Drop (`new-game`, `game-feel`, `performance-optimization`) |
| `threejs-engineer` | **Three.js Engineer** | 3D-Szenen, GLTF/GLB, PBR-Beleuchtung, Shader, Instancing/Pooling, `dispose()` (`threejs-scene-setup`, `threejs-gltf-loading`, `threejs-materials-lighting`, `threejs-3d-graphics`) |
| `game-designer` | **Game Designer** | MDA, Kern-Loops, Balance- & Upgrade-Kurven in `packages/shared`, Anti-Exploit-Regeln (`new-game`, `game-ui-ux`) |
| `level-designer` | **Level Designer** | Arenen, Bretter, Wellen-/Runden-Pacing, 2–3 m TV-Übersicht (`new-game`, `game-ui-ux`) |
| `animation-engineer` | **Animation Engineer (+ Game Feel & Audio/Haptik)** | Sprite-Sheets, `AnimationMixer`, Squash & Stretch, Partikel, Web-Audio & Haptik (`game-feel`, `create-game-assets`) |
| `game-qa-engineer` | **Game QA Engineer** | End-to-End-Match-Abnahme (Start → Midgame → Upgrades → Ende → Revanche → Reconnect) (`testing-and-qa`, `test-quality`) |

### C. App und Frontend
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `frontend-specialist` | **Senior React Developer & Frontend Engineer** | React 19, Vite, `packages/ui`, strikte `<game>-*`-CSS-Isolation, `React.lazy` (`react`, `styling-and-design-tokens`) |
| `smartphone-pwa-developer` | **PWA Engineer & Smartphone App Developer** | `apps/smartphone`, `VitePWA`/Workbox-SW, Manifest, Offline-UX, Touch `>=48px`, Safe Areas, Rechtshänder-Landscape, QR-Scanner (`pwa-tv-platform`, `web-performance`) |
| `tv-app-developer` | **TV App Developer** | `apps/tv`, D-Pad-/Fernbedienungs-Fokus ohne `.fixed`/`.absolute`-Bruch, Couch-Lesbarkeit, QR-Kopplung (`pwa-tv-platform`, `accessibility`) |
| `ux-accessibility-designer` | **UI/UX Designer & Accessibility Engineer** | Open Design (keine Kästen in Kästen), randlose Hintergründe, Drag & Drop, Kontrast/Farbenblindheit, 100 % Deutsch (`game-ui-ux`, `accessibility`) |

### D. Backend und Datenbanken
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `backend-specialist` | **Senior Backend Engineer, Express.js Engineer & API Architect** | Express-Layer, REST-APIs, CORS, Cross-Origin-Transport, serverseitige Regeln (`backend-dev-guidelines`, `api-security-best-practices`) |
| `neon-database-engineer` | **Neon Database Engineer, PostgreSQL Engineer & Data Engineer** | Neon PostgreSQL, Schema-Isolation `projektbox`, Pooled vs Direct URL, Egress-Optimierung, Branching, Retries & `HybridPersistenceStore` (`neon-postgres`, `database-migration`) |
| `prisma-engineer` | **Prisma Engineer** | `server/prisma/schema.prisma`, additive Migrationen, Indizes, Transaktionen, Backfills (`prisma-expert`, `database-migration`) |

### E. Multiplayer und Realtime
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `network-programmer` | **Senior Socket.IO Engineer, Multiplayer Architect & Realtime Synchronization Engineer** | Socket.IO, 10–15 Hz Sync, Interpolation, Reconnect-Backoff + Jitter, Redis-Adapter (`realtime-engineer`, `game-networking`) |
| `lobby-session-engineer` | **Lobby System Engineer, Matchmaking Engineer & Game Session Engineer** | Öffentliche/private Lobbys, Raumcodes, Einladungen, Host-Migration, TV-Sperre, Ready-Status, Bot-Simulation, `sanitizeLobbyForClient`, Ergebnisse (`multiplayer-lobby-engineering`) |
| `multiplayer-qa-engineer` | **Multiplayer QA Engineer** | Cross-Client-Tests (TV + Smartphones), Disconnect-Fristen, doppelte `actionId`s, Privatsphäre-Leaks (`multiplayer-lobby-engineering`, `testing-and-qa`) |

### F. Benutzer und Sicherheit
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `security-engineer` | **Security Engineer & Authorization Engineer** | Zero-Trust, Zod, Rate-Limits, RBAC/IDOR-Schutz, Anti-Cheat, CORS, Secrets-Hygiene (`security-audit`, `api-security-best-practices`) |
| `auth-privacy-engineer` | **Authentication Engineer, Account Management Engineer & Privacy Engineer** | `sessionManager.ts`, Registrierung, Login/Logout, `scrypt`/Argon2id-Hashing, E-Mail-Verifizierung, Passwort-Reset, Profile/Avatare, Konto-Löschung, DSGVO (`auth-and-accounts`, `auth-specialist`, `broken-authentication`) |

### G. Infrastruktur und Qualität
| Agent-Datei (`slug`) | Abgedeckte Studio-Rollen | Hauptfokus & Skills |
|---|---|---|
| `devops-engineer` | **DevOps Engineer, Deployment Engineer & Monitoring Engineer** | Build-Pipelines, Render-Deployments, Healthchecks, Redis-Adapter, redacted Logging (`release-check`, `backend-dev-guidelines`) |
| `performance-analyst` | **Performance Engineer** | Bundle-/FPS-/WebGL-Budgets, `dispose()`-Audits, SQL/Neon-Egress-Optimierung (`performance-audit`, `web-performance`, `performance-optimization`) |
| `qa-lead` | **Automated Testing Engineer (+ QA Lead)** | `npm run build`, `npm run lint`, `npm test` (`tsx --test`), Testabdeckung (`testing-and-qa`, `test-quality`) |
| `playwright-qa-engineer` | **Playwright QA Engineer** | Browser-/PWA-/TV-/Smartphone-E2E-Prüfungen über Playwright oder Antigravity `browser`-Subagent (`e2e-testing`, `webapp-testing`, `pwa-tv-platform`) |
| `qa-security-reviewer` | **Code Review Engineer** | Unabhängige Diff-Prüfung auf Sicherheit, Architektur, Cleanup und ehrliche Test-Nachweise (`frontend-code-review`, `security-audit`) |

---

## 3. Antigravity Discovery & Dynamische Subagent-Steuerung

- **Rules (`.agents/rules/`):** Alle 5 Dateien (`01` bis `05`) nutzen `trigger: always_on` und werden automatisch bei jedem Turn geladen (zusammen mit `AGENTS.md` ca. 22 KB — deutlich unter dem 24 KB Einzellimit und 20.000-Token-Gesamtbudget).
- **Skills (`.agents/skills/`):** Alle **41 Skills** liegen direkt 1 Ebene tief unter `.agents/skills/<name>/SKILL.md` und werden automatisch vom Antigravity Language Server erkannt (`GetAllSkills`).
- **Subagents (`.agents/agents/`):** Antigravity unterstützt Subagenten nativ über `define_subagent` und `invoke_subagent`. Über:
  ```bash
  python3 .agents/scripts/get-agent-def.py <agent-slug>
  ```
  kann der `studio-director` jederzeit jeden Spezialisten exakt aus seinem `.agents/agents/<slug>.md`-Profil als Subagent registrieren und parallel arbeiten lassen.

---

## 4. Offizielle Antigravity Marketplace Plugins vs. Workspace-Integration

- **Im Repository integriert (sofort aktiv, versioniert unter `.agents/`):** 29 Studio-Agenten, 41 Antigravity-Skills, 5 `always_on`-Regeln und `.agents/scripts/get-agent-def.py`.
- **Bereits global in Antigravity installiert (Maschinen-Config):** `swarm` (aktiv) und `unity` (global durch Nutzer installiert; für ProjektBox nicht benötigt).
- **Offizielle Marketplace-Plugins (optional per 1-Klick-Karte durch den User installierbar, keine automatische Hintergrundinstallation möglich):**
  - `antigravity-plugins-official/plugin/chrome-devtools-plugin` (Chrome DevTools & Puppeteer Debugging)
  - `antigravity-plugins-official/plugin/modern-web-guidance-plugin` (Modern Web Guidance)
  - *Hinweis:* Für Neon PostgreSQL, Prisma, Socket.IO, Express, React 19 und Playwright existieren keine separaten offiziellen Antigravity-Marketplace-Plugins — deren vollständiges Fachwissen ist stattdessen direkt über die integrierten Skills in `.agents/skills/` im Repository verankert.
