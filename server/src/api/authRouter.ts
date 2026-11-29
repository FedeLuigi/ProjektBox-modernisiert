import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import type {
  AuthAccountSummary,
  AuthMeResponse,
  AuthSessionResponse,
  PlayerStatsSummary,
} from '@projektbox/shared/types';
import {
  ChangePasswordSchema,
  ConfirmPasswordResetSchema,
  DeleteAccountSchema,
  LoginAccountSchema,
  RegisterAccountSchema,
  RequestPasswordResetSchema,
  UpdateAccountProfileSchema,
  VerifyEmailSchema,
} from '@projektbox/shared/validation';
import {
  dispatchPasswordResetEmail,
  dispatchVerificationEmail,
} from '../auth/accountMailer.js';
import {
  attachSessionCredentials,
  clearSessionCookie,
  resolveRequestSession,
} from '../auth/httpSession.js';
import {
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from '../auth/passwordHash.js';
import { generateSecureToken, hashSecretToken } from '../auth/sessionManager.js';
import {
  getPlayerStatsSummary,
  upsertPersistentPlayerProfile,
} from '../database/playerRepository.js';
import {
  getPrismaClient,
  isDatabaseConnected,
  sanitizeDatabaseError,
} from '../database/prismaClient.js';
import { lobbyManager } from '../lobby/lobbyManager.js';
import { HttpIpRateLimiter } from '../utils/rateLimiter.js';

const ACCOUNT_TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCKOUT_MS = 5 * 60 * 1000;
const GENERIC_RESET_MESSAGE =
  'Falls ein Konto existiert, wurde ein Code zum Zurücksetzen versendet.';

const authRateLimiter = new HttpIpRateLimiter({
  maxRequests: 20,
  windowMs: 60_000,
});

export function resetAuthRateLimiter(): void {
  authRateLimiter.reset();
}

export function createEmptyPlayerStats(): PlayerStatsSummary {
  return {
    gamesPlayed: 0,
    wins: 0,
    draws: 0,
    totalScore: 0,
    bestScore: 0,
    winRate: 0,
    byGame: [],
  };
}

export async function loadAccountStats(playerId: string): Promise<PlayerStatsSummary> {
  const summary = await getPlayerStatsSummary(playerId);
  if (!summary) return createEmptyPlayerStats();
  return {
    gamesPlayed: summary.gamesPlayed,
    wins: summary.wins,
    draws: summary.draws,
    totalScore: summary.totalScore,
    bestScore: summary.bestScore,
    winRate: summary.winRate,
    byGame: summary.byGame.map((entry) => ({
      gameId: entry.gameId,
      gamesPlayed: entry.gamesPlayed,
      wins: entry.wins,
      draws: entry.draws,
      totalScore: entry.totalScore,
      bestScore: entry.bestScore,
    })),
  };
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function authRateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const result = authRateLimiter.consume(getClientIp(req));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({ error: 'Zu viele Anfragen.' });
    return;
  }
  next();
}

function getConnectedPrisma() {
  const prisma = getPrismaClient();
  if (!prisma || !isDatabaseConnected()) {
    return null;
  }
  return prisma;
}

function getFirstZodError(
  issues: Array<{ message?: string }>,
  fallback: string
): string {
  return issues[0]?.message || fallback;
}

function buildRegisteredUserSummary(account: {
  id: string;
  playerId: string;
  email: string;
  emailVerified: boolean;
  role: string;
  createdAt: Date;
  lastLoginAt: Date | null;
  player: {
    name: string;
    avatar: unknown;
  };
}): AuthAccountSummary {
  return {
    accountId: account.id,
    playerId: account.playerId,
    name: account.player.name,
    avatar: (account.player.avatar as Record<string, any>) ?? {},
    email: account.email,
    emailVerified: account.emailVerified,
    role: account.role,
    isGuest: false,
    createdAt: account.createdAt.getTime(),
    ...(account.lastLoginAt ? { lastLoginAt: account.lastLoginAt.getTime() } : {}),
  };
}

class HttpRouteError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const authRouter = Router();
export const accountRouter = Router();

/**
 * GET /api/auth/me
 * Liefert aktiven Session-Kontext (Konto oder Gast inkl. Statistik).
 */
authRouter.get('/me', async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    if (resolved.reason === 'expired' || resolved.reason === 'revoked') {
      clearSessionCookie(req, res, resolved.clientRole);
    }
    return res.status(401).json({
      authenticated: false,
      reason: resolved.reason || 'missing',
    });
  }

  const sess = resolved.session;
  const prisma = getConnectedPrisma();
  const activeLobby = lobbyManager.getLobbyByPlayerId(sess.playerId);
  const lobbyPlayer = activeLobby?.players.find((p) => p.id === sess.playerId);

  let accountRecord: {
    id: string;
    playerId: string;
    email: string;
    emailVerified: boolean;
    role: string;
    createdAt: Date;
    lastLoginAt: Date | null;
    player: { name: string; avatar: unknown };
  } | null = null;
  let guestPlayerRow: { name: string; avatar: unknown; createdAt: Date } | null = null;

  if (prisma) {
    try {
      accountRecord = await prisma.userAccount.findUnique({
        where: { playerId: sess.playerId },
        include: { player: { select: { name: true, avatar: true } } },
      });
      if (!accountRecord) {
        guestPlayerRow = await prisma.player.findUnique({
          where: { id: sess.playerId },
          select: { name: true, avatar: true, createdAt: true },
        });
      }
    } catch (err) {
      console.warn('[Auth] /me Datenbankabruf fehlgeschlagen:', sanitizeDatabaseError(err));
    }
  }

  const stats = await loadAccountStats(sess.playerId);
  const user: AuthAccountSummary = accountRecord
    ? buildRegisteredUserSummary(accountRecord)
    : {
        playerId: sess.playerId,
        name: guestPlayerRow?.name ?? lobbyPlayer?.name ?? 'Gast',
        avatar:
          ((guestPlayerRow?.avatar ?? lobbyPlayer?.avatar ?? {}) as Record<string, any>),
        emailVerified: false,
        role: 'player',
        isGuest: true,
        createdAt: guestPlayerRow?.createdAt.getTime() ?? sess.createdAt,
      };

  const payload: AuthMeResponse = {
    authenticated: true,
    isGuest: !accountRecord,
    sessionId: sess.sessionId,
    user,
    stats,
  };
  return res.json(payload);
});

/**
 * POST /api/auth/register
 * Registriert ein neues Benutzerkonto (optional mit nahtloser Übernahme einer bestehenden Gast-playerId).
 */
authRouter.post('/register', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const parsed = RegisterAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Ungültige Registrierungsdaten.'),
    });
  }

  const prisma = getConnectedPrisma();
  if (!prisma) {
    return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
  }

  const existingSession = resolveRequestSession(req);
  const guestCandidatePlayerId =
    existingSession.valid &&
    existingSession.session &&
    !existingSession.session.playerId.startsWith('bot_') &&
    !existingSession.session.playerId.startsWith('tv_')
      ? existingSession.session.playerId
      : undefined;

  const { email, password, name, avatar } = parsed.data;

  try {
    const existingByEmail = await prisma.userAccount.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existingByEmail) {
      return res.status(409).json({
        error: 'Ein Konto mit dieser E-Mail-Adresse existiert bereits.',
      });
    }

    const passwordHash = await hashPassword(password);
    const rawVerifyToken = generateSecureToken(24);
    const tokenHash = hashSecretToken(rawVerifyToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ACCOUNT_TOKEN_TTL_MS);

    const created = await prisma.$transaction(async (tx) => {
      const duplicateInTx = await tx.userAccount.findUnique({
        where: { email },
        select: { id: true },
      });
      if (duplicateInTx) {
        throw new HttpRouteError(
          409,
          'Ein Konto mit dieser E-Mail-Adresse existiert bereits.'
        );
      }

      let targetPlayerId: string | undefined;
      if (guestCandidatePlayerId) {
        const existingOwner = await tx.userAccount.findUnique({
          where: { playerId: guestCandidatePlayerId },
          select: { id: true },
        });
        if (!existingOwner) {
          targetPlayerId = guestCandidatePlayerId;
        }
      }
      if (!targetPlayerId) {
        targetPlayerId = `usr_${crypto.randomBytes(12).toString('hex')}`;
      }

      const player = await tx.player.upsert({
        where: { id: targetPlayerId },
        create: {
          id: targetPlayerId,
          name,
          avatar: avatar as Prisma.InputJsonValue,
          lastSeenAt: now,
        },
        update: {
          name,
          avatar: avatar as Prisma.InputJsonValue,
          lastSeenAt: now,
        },
      });

      const account = await tx.userAccount.create({
        data: {
          playerId: targetPlayerId,
          email,
          passwordHash,
          emailVerified: false,
          role: 'player',
          privacyAcceptedAt: now,
          lastLoginAt: now,
        },
      });

      await tx.accountToken.create({
        data: {
          accountId: account.id,
          purpose: 'verify_email',
          tokenHash,
          expiresAt,
        },
      });

      return { account, player };
    });

    if (existingSession.valid && existingSession.session) {
      lobbyManager.sessionManager.revokeSession(
        existingSession.session.sessionId,
        'account_register_rotation'
      );
      await prisma.session
        .updateMany({
          where: { sessionId: existingSession.session.sessionId, revoked: false },
          data: { revoked: true, revokedReason: 'account_register_rotation' },
        })
        .catch(() => undefined);
    }

    const { session: freshSession, rawSessionToken } =
      lobbyManager.sessionManager.createSession(created.player.id);

    if (
      existingSession.valid &&
      existingSession.session &&
      created.player.id === existingSession.session.playerId
    ) {
      lobbyManager.transferSessionToNewSession(
        existingSession.session.sessionId,
        freshSession.sessionId,
        created.player.id,
        { name: created.player.name, avatar: avatar as Record<string, any> }
      );
    } else {
      lobbyManager.saveSessionsSnapshot();
    }

    attachSessionCredentials(req, res, rawSessionToken, {
      clientRole: parsed.data.clientRole ?? existingSession.clientRole,
      alwaysIncludeHeader: true,
    });

    await dispatchVerificationEmail({
      email: created.account.email,
      name: created.player.name,
      token: rawVerifyToken,
    });

    const stats = await loadAccountStats(created.player.id);
    const response: AuthSessionResponse = {
      ok: true,
      message: 'Konto erfolgreich erstellt. Bitte bestätige deine E-Mail-Adresse.',
      verificationEmailSent: true,
      user: buildRegisteredUserSummary({
        ...created.account,
        player: { name: created.player.name, avatar: created.player.avatar },
      }),
      stats,
    };

    return res.status(201).json(response);
  } catch (err: any) {
    if (err instanceof HttpRouteError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err?.code === 'P2002') {
      return res.status(409).json({
        error: 'Ein Konto mit dieser E-Mail-Adresse existiert bereits.',
      });
    }
    console.warn('[Auth] Registrierung fehlgeschlagen:', sanitizeDatabaseError(err));
    return res.status(500).json({ error: 'Registrierung fehlgeschlagen.' });
  }
});

/**
 * POST /api/auth/login
 * Authentifiziert per E-Mail & Passwort mit Lockout, Dummy-scrypt-Schutz und Session-Rotation.
 */
authRouter.post('/login', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const parsed = LoginAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Ungültige Anmeldedaten.'),
    });
  }

  const prisma = getConnectedPrisma();
  if (!prisma) {
    return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
  }

  const { email, password } = parsed.data;
  const now = new Date();

  try {
    const account = await prisma.userAccount.findUnique({
      where: { email },
      include: { player: { select: { name: true, avatar: true } } },
    });

    if (!account) {
      await verifyDummyPassword(password);
      return res.status(401).json({ error: 'E-Mail oder Passwort ungültig.' });
    }

    if (
      account.failedLoginCount >= MAX_FAILED_LOGIN_ATTEMPTS &&
      account.lockedUntil &&
      account.lockedUntil > now
    ) {
      return res.status(429).json({
        error: 'Konto vorübergehend gesperrt. Bitte kurz warten.',
      });
    }

    const passwordValid = await verifyPassword(password, account.passwordHash);
    if (!passwordValid) {
      const baseFailures =
        account.lockedUntil && account.lockedUntil <= now ? 0 : account.failedLoginCount;
      const nextFailures = baseFailures + 1;
      const lockedUntil =
        nextFailures >= MAX_FAILED_LOGIN_ATTEMPTS
          ? new Date(now.getTime() + ACCOUNT_LOCKOUT_MS)
          : null;

      await prisma.userAccount.update({
        where: { id: account.id },
        data: {
          failedLoginCount: nextFailures,
          lockedUntil,
        },
      });

      return res.status(401).json({ error: 'E-Mail oder Passwort ungültig.' });
    }

    const updatedAccount = await prisma.$transaction(async (tx) => {
      await tx.player.update({
        where: { id: account.playerId },
        data: { lastSeenAt: now },
      });
      return tx.userAccount.update({
        where: { id: account.id },
        data: {
          failedLoginCount: 0,
          lockedUntil: null,
          lastLoginAt: now,
        },
        include: { player: { select: { name: true, avatar: true } } },
      });
    });

    const previousSession = resolveRequestSession(req);
    if (previousSession.valid && previousSession.session) {
      lobbyManager.sessionManager.revokeSession(
        previousSession.session.sessionId,
        'login_rotation'
      );
      await prisma.session
        .updateMany({
          where: { sessionId: previousSession.session.sessionId, revoked: false },
          data: { revoked: true, revokedReason: 'login_rotation' },
        })
        .catch(() => undefined);
    }

    const { rawSessionToken } = lobbyManager.sessionManager.createSession(
      updatedAccount.playerId
    );
    lobbyManager.saveSessionsSnapshot();

    attachSessionCredentials(req, res, rawSessionToken, {
      clientRole: parsed.data.clientRole ?? previousSession.clientRole,
      alwaysIncludeHeader: true,
    });

    const stats = await loadAccountStats(updatedAccount.playerId);
    const response: AuthSessionResponse = {
      ok: true,
      message: 'Erfolgreich angemeldet.',
      user: buildRegisteredUserSummary(updatedAccount),
      stats,
    };

    return res.json(response);
  } catch (err) {
    console.warn('[Auth] Login fehlgeschlagen:', sanitizeDatabaseError(err));
    return res.status(500).json({ error: 'Anmeldung fehlgeschlagen.' });
  }
});

/**
 * POST /api/auth/logout
 * Widerruft die aktuelle Session und löscht das Session-Cookie.
 */
authRouter.post('/logout', async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (resolved.valid && resolved.session) {
    lobbyManager.sessionManager.revokeSession(resolved.session.sessionId, 'logout');
    lobbyManager.saveSessionsSnapshot();

    const prisma = getConnectedPrisma();
    if (prisma) {
      await prisma.session
        .updateMany({
          where: { sessionId: resolved.session.sessionId, revoked: false },
          data: { revoked: true, revokedReason: 'logout' },
        })
        .catch(() => undefined);
    }
  }
  clearSessionCookie(req, res, resolved.clientRole);
  return res.json({ ok: true });
});

/**
 * POST /api/auth/verify-email
 * Verifiziert die E-Mail-Adresse über ein einmaliges SHA-256-gehashtes Token.
 */
authRouter.post('/verify-email', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const parsed = VerifyEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Ungültiger Bestätigungscode.'),
    });
  }

  const prisma = getConnectedPrisma();
  if (!prisma) {
    return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
  }

  const tokenHash = hashSecretToken(parsed.data.token);
  const now = new Date();

  try {
    const verified = await prisma.$transaction(async (tx) => {
      const tokenRow = await tx.accountToken.findUnique({
        where: { tokenHash },
      });
      if (
        !tokenRow ||
        tokenRow.purpose !== 'verify_email' ||
        tokenRow.consumedAt !== null ||
        tokenRow.expiresAt <= now
      ) {
        return false;
      }

      const consumed = await tx.accountToken.updateMany({
        where: {
          id: tokenRow.id,
          purpose: 'verify_email',
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count !== 1) {
        return false;
      }

      await tx.userAccount.update({
        where: { id: tokenRow.accountId },
        data: {
          emailVerified: true,
          emailVerifiedAt: now,
        },
      });
      return true;
    });

    if (!verified) {
      return res.status(400).json({
        error: 'Bestätigungscode ist ungültig oder abgelaufen.',
      });
    }

    return res.json({
      ok: true,
      message: 'E-Mail-Adresse erfolgreich bestätigt.',
    });
  } catch (err) {
    console.warn('[Auth] E-Mail-Verifizierung fehlgeschlagen:', sanitizeDatabaseError(err));
    return res.status(500).json({ error: 'Bestätigung fehlgeschlagen.' });
  }
});

/**
 * POST /api/auth/resend-verification
 * Invalidiert alte Verifizierungs-Tokens und erstellt einen neuen Code.
 */
authRouter.post(
  '/resend-verification',
  authRateLimitMiddleware,
  async (req: Request, res: Response) => {
    const resolved = resolveRequestSession(req);
    if (!resolved.valid || !resolved.session) {
      return res.status(401).json({ error: 'Nicht authentifiziert.' });
    }

    const prisma = getConnectedPrisma();
    if (!prisma) {
      return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
    }

    try {
      const account = await prisma.userAccount.findUnique({
        where: { playerId: resolved.session.playerId },
        include: { player: { select: { name: true } } },
      });
      if (!account) {
        return res.status(403).json({
          error: 'Für Gast-Profile ist kein registriertes Konto vorhanden.',
        });
      }
      if (account.emailVerified) {
        return res.json({
          ok: true,
          alreadyVerified: true,
          message: 'E-Mail-Adresse ist bereits bestätigt.',
        });
      }

      const rawToken = generateSecureToken(24);
      const tokenHash = hashSecretToken(rawToken);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ACCOUNT_TOKEN_TTL_MS);

      await prisma.$transaction(async (tx) => {
        await tx.accountToken.updateMany({
          where: {
            accountId: account.id,
            purpose: 'verify_email',
            consumedAt: null,
          },
          data: { consumedAt: now },
        });
        await tx.accountToken.create({
          data: {
            accountId: account.id,
            purpose: 'verify_email',
            tokenHash,
            expiresAt,
          },
        });
      });

      await dispatchVerificationEmail({
        email: account.email,
        name: account.player.name,
        token: rawToken,
      });

      return res.json({
        ok: true,
        message: 'Ein neuer Bestätigungscode wurde vorbereitet.',
      });
    } catch (err) {
      console.warn('[Auth] Erneuter Versand fehlgeschlagen:', sanitizeDatabaseError(err));
      return res.status(500).json({ error: 'Bestätigungscode konnte nicht erstellt werden.' });
    }
  }
);

/**
 * POST /api/auth/request-reset
 * Antwortet IMMER identisch mit HTTP 200 (strikter Schutz gegen Account-Enumeration).
 */
authRouter.post(
  '/request-reset',
  authRateLimitMiddleware,
  async (req: Request, res: Response) => {
    const parsed = RequestPasswordResetSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: getFirstZodError(parsed.error.issues, 'Bitte gib eine gültige E-Mail-Adresse ein.'),
      });
    }

    const prisma = getConnectedPrisma();
    if (!prisma) {
      return res.json({ ok: true, message: GENERIC_RESET_MESSAGE });
    }

    try {
      const account = await prisma.userAccount.findUnique({
        where: { email: parsed.data.email },
        include: { player: { select: { name: true } } },
      });

      if (account) {
        const rawResetToken = generateSecureToken(24);
        const tokenHash = hashSecretToken(rawResetToken);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + ACCOUNT_TOKEN_TTL_MS);

        await prisma.$transaction(async (tx) => {
          await tx.accountToken.updateMany({
            where: {
              accountId: account.id,
              purpose: 'reset_password',
              consumedAt: null,
            },
            data: { consumedAt: now },
          });

          await tx.accountToken.create({
            data: {
              accountId: account.id,
              purpose: 'reset_password',
              tokenHash,
              expiresAt,
            },
          });
        });

        await dispatchPasswordResetEmail({
          email: account.email,
          name: account.player.name,
          token: rawResetToken,
        });
      }
    } catch (err) {
      console.warn('[Auth] Passwort-Reset-Anfrage Fehler:', sanitizeDatabaseError(err));
    }

    return res.json({
      ok: true,
      message: GENERIC_RESET_MESSAGE,
    });
  }
);

/**
 * POST /api/auth/reset-password
 * Verbraucht das Reset-Token atomar, setzt das neue Passwort und widerruft ALLE Sessions des Kontos.
 */
authRouter.post(
  '/reset-password',
  authRateLimitMiddleware,
  async (req: Request, res: Response) => {
    const parsed = ConfirmPasswordResetSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: getFirstZodError(parsed.error.issues, 'Ungültiger Code oder ungültiges Passwort.'),
      });
    }

    const prisma = getConnectedPrisma();
    if (!prisma) {
      return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
    }

    try {
      const newPasswordHash = await hashPassword(parsed.data.newPassword);
      const tokenHash = hashSecretToken(parsed.data.token);
      const now = new Date();

      const targetPlayerId = await prisma.$transaction(async (tx) => {
        const tokenRow = await tx.accountToken.findUnique({
          where: { tokenHash },
          include: { account: { select: { id: true, playerId: true } } },
        });
        if (
          !tokenRow ||
          tokenRow.purpose !== 'reset_password' ||
          tokenRow.consumedAt !== null ||
          tokenRow.expiresAt <= now
        ) {
          return null;
        }

        const consumed = await tx.accountToken.updateMany({
          where: {
            id: tokenRow.id,
            purpose: 'reset_password',
            consumedAt: null,
            expiresAt: { gt: now },
          },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) {
          return null;
        }

        await tx.accountToken.updateMany({
          where: {
            accountId: tokenRow.accountId,
            purpose: 'reset_password',
            consumedAt: null,
          },
          data: { consumedAt: now },
        });

        await tx.userAccount.update({
          where: { id: tokenRow.accountId },
          data: {
            passwordHash: newPasswordHash,
            failedLoginCount: 0,
            lockedUntil: null,
          },
        });

        await tx.session.updateMany({
          where: {
            playerId: tokenRow.account.playerId,
            revoked: false,
          },
          data: {
            revoked: true,
            revokedReason: 'password_reset',
          },
        });

        return tokenRow.account.playerId;
      });

      if (!targetPlayerId) {
        return res.status(400).json({
          error: 'Reset-Code ist ungültig oder abgelaufen.',
        });
      }

      lobbyManager.revokeSessionsForPlayer(targetPlayerId, 'password_reset');
      lobbyManager.saveSessionsSnapshot();
      clearSessionCookie(req, res, resolveRequestSession(req).clientRole);

      return res.json({
        ok: true,
        message: 'Passwort wurde erfolgreich zurückgesetzt. Bitte melde dich neu an.',
      });
    } catch (err) {
      console.warn('[Auth] Passwort-Reset fehlgeschlagen:', sanitizeDatabaseError(err));
      return res.status(500).json({ error: 'Passwort konnte nicht zurückgesetzt werden.' });
    }
  }
);

/**
 * PUT /api/account/profile
 * Aktualisiert Name & Avatar ausschließlich für die eigene Session (IDOR-Schutz) inkl. Lobby-Sync.
 */
accountRouter.put('/profile', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    return res.status(401).json({ error: 'Nicht authentifiziert.' });
  }

  const parsed = UpdateAccountProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Ungültige Profildaten.'),
    });
  }

  const playerId = resolved.session.playerId;
  const saved = await upsertPersistentPlayerProfile({
    id: playerId,
    name: parsed.data.name,
    avatar: parsed.data.avatar,
  });

  lobbyManager.syncPlayerProfileByPlayerId(playerId, {
    name: parsed.data.name,
    avatar: parsed.data.avatar,
  });

  return res.json({
    ok: true,
    persistedToDatabase: saved,
    playerId,
    name: parsed.data.name,
    avatar: parsed.data.avatar,
  });
});

/**
 * POST /api/account/password
 * Ändert das Passwort des angemeldeten Kontos, rotiert die aktuelle Session und widerruft alle anderen Sessions.
 */
accountRouter.post('/password', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    return res.status(401).json({ error: 'Nicht authentifiziert.' });
  }

  const parsed = ChangePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Ungültige Passwortdaten.'),
    });
  }

  const prisma = getConnectedPrisma();
  if (!prisma) {
    return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
  }

  const currentSession = resolved.session;

  try {
    const account = await prisma.userAccount.findUnique({
      where: { playerId: currentSession.playerId },
    });
    if (!account) {
      return res.status(403).json({ error: 'Gäste besitzen kein Passwort-Konto.' });
    }

    const currentValid = await verifyPassword(
      parsed.data.currentPassword,
      account.passwordHash
    );
    if (!currentValid) {
      return res.status(401).json({ error: 'Aktuelles Passwort ist nicht korrekt.' });
    }

    const newPasswordHash = await hashPassword(parsed.data.newPassword);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.userAccount.update({
        where: { id: account.id },
        data: {
          passwordHash: newPasswordHash,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      await tx.accountToken.updateMany({
        where: {
          accountId: account.id,
          purpose: 'reset_password',
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      await tx.session.updateMany({
        where: {
          playerId: account.playerId,
          revoked: false,
        },
        data: {
          revoked: true,
          revokedReason: 'password_changed',
        },
      });
    });

    const { session: nextSession, rawSessionToken } =
      lobbyManager.sessionManager.createSession(account.playerId);

    lobbyManager.revokeSessionsForPlayer(
      account.playerId,
      'password_changed',
      nextSession.sessionId
    );
    lobbyManager.transferSessionToNewSession(
      currentSession.sessionId,
      nextSession.sessionId,
      account.playerId
    );

    attachSessionCredentials(req, res, rawSessionToken, {
      clientRole: resolved.clientRole,
      alwaysIncludeHeader: true,
    });

    return res.json({
      ok: true,
      message: 'Passwort wurde erfolgreich geändert.',
    });
  } catch (err) {
    console.warn('[Auth] Passwortänderung fehlgeschlagen:', sanitizeDatabaseError(err));
    return res.status(500).json({ error: 'Passwort konnte nicht geändert werden.' });
  }
});

/**
 * DELETE /api/account
 * Transaktionale Konto- & Profillöschung (DSGVO) nach Passwortprüfung inkl. Session-Widerruf.
 */
accountRouter.delete('/', authRateLimitMiddleware, async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    return res.status(401).json({ error: 'Nicht authentifiziert.' });
  }

  const parsed = DeleteAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: getFirstZodError(parsed.error.issues, 'Bitte Passwort zur Bestätigung eingeben.'),
    });
  }

  const prisma = getConnectedPrisma();
  if (!prisma) {
    return res.status(503).json({ error: 'Konto-System erfordert Datenbankverbindung.' });
  }

  const playerId = resolved.session.playerId;

  try {
    const account = await prisma.userAccount.findUnique({
      where: { playerId },
    });
    if (!account) {
      return res.status(403).json({ error: 'Kein registriertes Konto vorhanden.' });
    }

    const validPassword = await verifyPassword(parsed.data.password, account.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Passwort ist nicht korrekt.' });
    }

    // Laufende Persistenz-Schreibvorgänge abschließen und gelöschte ID vorab sperren (kein Zombie-Restore)
    lobbyManager.stateStore.markPlayerDeleted?.(playerId);
    await lobbyManager.stateStore.flush();

    await prisma.$transaction(async (tx) => {
      await tx.userAccount.delete({
        where: { id: account.id },
      });
      await tx.session.deleteMany({
        where: { playerId },
      });
      await tx.player.delete({
        where: { id: playerId },
      });
    });

    lobbyManager.purgeDeletedPlayer(playerId);
    await lobbyManager.stateStore.flush();
    clearSessionCookie(req, res, resolved.clientRole);

    return res.json({
      ok: true,
      message: 'Konto und Profildaten wurden vollständig gelöscht.',
    });
  } catch (err) {
    console.warn('[Auth] Kontolöschung fehlgeschlagen:', sanitizeDatabaseError(err));
    return res.status(500).json({ error: 'Konto konnte nicht gelöscht werden.' });
  }
});
