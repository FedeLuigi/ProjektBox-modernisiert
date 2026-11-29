---
name: auth-and-accounts
description: ProjektBox authentication, session, account management, authorization, and privacy engineering. Covers existing HttpOnly/Bearer/reconnect sessions in server/src/auth/sessionManager.ts as well as user registration, login, password hashing, email verification, password reset, profiles, RBAC, account deletion, and GDPR compliance on Express + Prisma + Neon PostgreSQL.
---

# Authentication, Accounts & Privacy (ProjektBox)

Combine this skill with `auth-specialist`, `api-security-best-practices`, and `broken-authentication` when working on sessions, accounts, login/registration, authorization, or user data privacy.

## Existing Architecture (Preserve First!)

- Inspect `server/src/auth/sessionManager.ts`, `server/src/api/apiRouter.ts`, and `server/prisma/schema.prisma` (`Player`, `Session`, `LobbyParticipant`) before adding any route or table.
- ProjektBox already enforces SHA-256 hashed session & reconnect tokens (`hashSecretToken`), `revokedReconnectTokenHashes`, `HttpOnly` cookies (`SameSite=Lax` or `SameSite=None; Secure` for cross-origin), `X-Session-Token` / `Authorization: Bearer` headers, and role-scoped cookie names (`tv` vs `smartphone`). Preserve cross-origin TV/Smartphone/Render compatibility!

## Account & Identity Standards

1. **Registration, Login & Logout:**
   - Validate email, username, avatar, and password inputs cleanly in `packages/shared` Zod schemas.
   - Return uniform, non-enumerating auth errors (never reveal whether an email/account exists on login or password-reset requests).
   - Revoke session records server-side and clear cookies on logout / password change / deletion.
2. **Password Hashing & Secrets:**
   - **Never** store, log, or compare plaintext passwords or raw tokens.
   - Use modern memory-hard hashing (`node:crypto` `scrypt` with random per-user salt + `timingSafeEqual`, or `argon2` Argon2id if approved). Never use plain SHA-256/MD5 for passwords.
3. **Email Verification & Password Reset:**
   - Issue single-use, short-lived, cryptographically random tokens (`crypto.randomBytes(32)`), storing **only** their cryptographic hash and `expiresAt` / `usedAt` in Neon PostgreSQL.
   - Apply strict per-IP and per-account rate limits (`rateLimiter.ts`) to login, verification, and reset endpoints.
4. **Profiles, Avatars, Roles & Authorization:**
   - Enforce server-side ownership & RBAC checks (`playerId` / `registeredPlayerId` / `role`) on every profile, stats, friend, invite, and lobby mutation — prevent IDOR!
   - Validate avatar configs and URLs strictly against XSS/SSRF vectors.
5. **Account Deletion & Privacy (DSGVO):**
   - Provide transactional account deletion/anonymization (`prisma.$transaction`) that revokes active `Session` rows, scrubs PII from `Player`, and preserves aggregate non-identifying integrity or cascades as legally configured.
   - Never expose email addresses, token hashes, or internal session metadata in public lobby broadcasts (`sanitizeLobbyForClient`) or logs.
