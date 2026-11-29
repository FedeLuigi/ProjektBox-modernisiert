---
name: database-migration
description: Plant und prüft sichere Prisma-/PostgreSQL-Schema- und Datenbankmigrationen auf ProjektBox's Neon PostgreSQL Instanz (Schema-Isolation projektbox, Pooled DATABASE_URL vs Direct DIRECT_URL, Backups und Zero-Downtime).
---

# Database Migration (ProjektBox + Neon PostgreSQL)

Kombiniere diesen Skill mit `neon-postgres` und `prisma-expert` für jede Änderung an `server/prisma/schema.prisma` oder Datenbankabfragen in `server/src/database/`.

## ProjektBox-Datenbank-Regeln (Unverrückbar)

1. **Neon PostgreSQL bleibt zentrale Datenbank:** Niemals auf Supabase/Firebase migrieren. `HybridPersistenceStore` nutzt Neon über Prisma + Redis/JSON-Fallback.
2. **Strikte Schema-Isolation (`projektbox`):** Alle ProjektBox-Tabellen liegen unter `schemas = ["projektbox"]`. Bestehende fremde Schemas (`wohnbau`, `public`, `neon_auth`) in derselben Neon-Instanz dürfen **niemals** verändert, abgefragt oder zurückgesetzt werden.
3. **Verbindungs-Trennung (`DATABASE_URL` vs `DIRECT_URL`):**
   - Laufzeit (`prismaClient.ts`): Pooled `DATABASE_URL` (`-pooler`).
   - Migrationen (`npm --prefix server run prisma:migrate:deploy`) und `pg_dump`-Backups: immer `DIRECT_URL` (ohne `-pooler`).
4. **Verbotene Befehle:** Führe auf bestehenden Neon-Datenbanken **niemals** `prisma migrate reset`, `--force-reset` oder destruktive `DROP SCHEMA/TABLE` ohne expliziten Backup- und Freigabeprozess aus.
5. **Secrets-Schutz:** Connection Strings, Passwörter oder Tokens niemals committen, in Agent-Dateien einbetten oder unbereinigt loggen (`sanitizeDatabaseError` nutzen).

## Migrations-Checkliste

1. Bestehendes Schema, Indizes (`@@index`), Constraints (`@@unique`) und `persistenceStore.ts` / `playerRepository.ts` lesen.
2. Schema-Änderungen additiv & rückwärtskompatibel entwerfen (erst nullable/default hinzufügen, Code ausrollen, Backfill idempotent ausführen, danach erst strikte Constraints verschärfen).
3. Transaktionale Integrität (`prisma.$transaction`) für gekoppelte Updates (z. B. `GameResult` + `PlayerStats`) und Kaskaden (`onDelete: Cascade` / `SetNull`) prüfen.
4. Validieren & generieren:
   ```bash
   npm --prefix server run prisma:validate
   npm --prefix server run prisma:generate
   ```
5. Bei produktiver Neon-Migration: vorab `pg_dump "$DIRECT_URL"` oder Neon-Branch-Snapshot prüfen, `prisma migrate status` checken, dann `npm --prefix server run prisma:migrate:deploy`.
6. Tests (`npm test`) gegen `persistenceAndAuth.test.ts` und Build (`npm run build`) ausführen und Rollback-Strategie dokumentieren.
