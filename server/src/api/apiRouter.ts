import { Router, type Request, type Response } from 'express';
import os from 'node:os';
import type { LeaderboardEntryDto } from '@projektbox/shared/types';
import { GAMES_CATALOG_META } from '@projektbox/shared/utils';
import { UserProfileSchema } from '@projektbox/shared/validation';
import { lobbyManager, sanitizeLobbyForClient } from '../lobby/lobbyManager.js';
import {
  attachSessionCredentials,
  clearSessionCookie,
  resolveRequestSession,
} from '../auth/httpSession.js';
import {
  getGameLeaderboard,
  getPersistentPlayerProfile,
  upsertPersistentPlayerProfile,
} from '../database/playerRepository.js';
import { isDatabaseConfigured, isDatabaseConnected } from '../database/prismaClient.js';
import { getDashboardData, isDashboardAuthorized } from '../routes/dashboard.js';
import type { GameResultRecord } from '../types/multiplayer.js';
import { accountRouter, authRouter, loadAccountStats } from './authRouter.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/account', accountRouter);

function buildFallbackLeaderboardFromResults(
  results: GameResultRecord[],
  gameId: string | undefined,
  limit: number
): LeaderboardEntryDto[] {
  const normalizedGameId =
    gameId && gameId.trim() !== '' && gameId.trim() !== 'all' ? gameId.trim() : undefined;

  const filtered = normalizedGameId
    ? results.filter((r) => r.gameId === normalizedGameId)
    : results;

  const aggregated = new Map<string, LeaderboardEntryDto>();

  for (const result of filtered) {
    const normalizedStatus = result.status ?? (result.winnerId ? 'won' : 'draw');
    for (const playerEntry of result.players || []) {
      if (
        !playerEntry.id ||
        playerEntry.id.startsWith('bot_') ||
        playerEntry.id.startsWith('tv_')
      ) {
        continue;
      }

      const playerScore = Math.round(
        playerEntry.score ?? result.scores?.[playerEntry.id] ?? 0
      );
      const isWinner = normalizedStatus === 'won' && result.winnerId === playerEntry.id;
      const isDraw = normalizedStatus === 'draw';

      const existing = aggregated.get(playerEntry.id);
      if (existing) {
        existing.name = playerEntry.name || existing.name;
        existing.gamesPlayed += 1;
        existing.wins += isWinner ? 1 : 0;
        existing.draws += isDraw ? 1 : 0;
        existing.totalScore += playerScore;
        existing.bestScore = Math.max(existing.bestScore, playerScore);
      } else {
        aggregated.set(playerEntry.id, {
          playerId: playerEntry.id,
          name: playerEntry.name || 'Spieler',
          avatar: {},
          gameId: normalizedGameId || 'all',
          gamesPlayed: 1,
          wins: isWinner ? 1 : 0,
          draws: isDraw ? 1 : 0,
          totalScore: playerScore,
          bestScore: playerScore,
          winRate: 0,
          isRegistered: false,
        });
      }
    }
  }

  const entries = Array.from(aggregated.values()).map((entry) => ({
    ...entry,
    winRate: entry.gamesPlayed > 0 ? Math.round((entry.wins / entry.gamesPlayed) * 100) : 0,
  }));

  entries.sort(
    (a, b) =>
      b.wins - a.wins ||
      b.bestScore - a.bestScore ||
      b.totalScore - a.totalScore
  );

  return entries.slice(0, limit);
}

function handleSessionEnsure(req: Request, res: Response, createIfMissing: boolean) {
  const resolved = resolveRequestSession(req);

  if (resolved.valid && resolved.session) {
    const sess = resolved.session;
    const activeLobby = lobbyManager.getLobbyByPlayerId(sess.playerId);
    const activePlayer = activeLobby?.players.find((p) => p.id === sess.playerId);
    const canRestoreLobby =
      Boolean(activeLobby && activePlayer) &&
      activeLobby?.status !== 'expired' &&
      activePlayer?.connectionState !== 'offline' &&
      !activePlayer?.eliminated;

    if (resolved.rawToken) {
      attachSessionCredentials(req, res, resolved.rawToken, {
        clientRole: resolved.clientRole,
      });
    }

    return res.json({
      authenticated: true,
      sessionId: sess.sessionId,
      playerId: sess.playerId,
      expiresAt: sess.expiresAt,
      activeLobby:
        canRestoreLobby && activeLobby ? sanitizeLobbyForClient(activeLobby, sess.playerId) : null,
    });
  }

  if (!createIfMissing) {
    if (resolved.reason === 'expired' || resolved.reason === 'revoked') {
      clearSessionCookie(req, res, resolved.clientRole);
    }
    return res.status(401).json({
      authenticated: false,
      reason: resolved.reason || 'missing',
    });
  }

  const preferredId =
    typeof req.body?.playerId === 'string' ? req.body.playerId.trim() : undefined;
  const safePreferredId =
    preferredId &&
    !lobbyManager.isPlayerIdClaimedByAnotherSession(preferredId) &&
    !lobbyManager.sessionManager.hasActiveSessionForPlayer(preferredId)
      ? preferredId
      : undefined;

  const { session, rawSessionToken } = lobbyManager.sessionManager.createSession(safePreferredId);

  attachSessionCredentials(req, res, rawSessionToken, {
    clientRole: resolved.clientRole,
  });

  return res.json({
    authenticated: true,
    created: true,
    sessionId: session.sessionId,
    playerId: session.playerId,
    expiresAt: session.expiresAt,
    activeLobby: null,
  });
}

apiRouter.get('/session', (req: Request, res: Response) => {
  handleSessionEnsure(req, res, true);
});

apiRouter.post('/session', (req: Request, res: Response) => {
  handleSessionEnsure(req, res, true);
});

apiRouter.post('/session/logout', (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (resolved.valid && resolved.session) {
    lobbyManager.sessionManager.revokeSession(resolved.session.sessionId, 'logout');
  }
  clearSessionCookie(req, res, resolved.clientRole);
  res.json({ ok: true });
});

apiRouter.get('/games', (_req: Request, res: Response) => {
  res.json({ games: GAMES_CATALOG_META });
});

apiRouter.get('/players/me/stats', async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    return res.status(401).json({ error: 'Nicht authentifiziert.' });
  }
  const stats = await loadAccountStats(resolved.session.playerId);
  return res.json({
    playerId: resolved.session.playerId,
    stats,
  });
});

apiRouter.put('/players/me', async (req: Request, res: Response) => {
  const resolved = resolveRequestSession(req);
  if (!resolved.valid || !resolved.session) {
    return res.status(401).json({ error: 'Nicht authentifiziert.' });
  }

  const parsed = UserProfileSchema.safeParse({
    ...req.body,
    id: resolved.session.playerId,
  });
  if (!parsed.success) {
    return res.status(400).json({ error: 'Ungültige Profildaten.' });
  }

  const saved = await upsertPersistentPlayerProfile({
    id: resolved.session.playerId,
    name: parsed.data.name,
    avatar: parsed.data.avatar,
  });

  lobbyManager.syncPlayerProfileByPlayerId(resolved.session.playerId, {
    name: parsed.data.name,
    avatar: parsed.data.avatar,
  });

  return res.json({
    ok: true,
    persistedToDatabase: saved,
    playerId: resolved.session.playerId,
  });
});

apiRouter.get('/players/:playerId', async (req: Request, res: Response) => {
  const playerId = String(req.params.playerId || '').trim();
  if (!playerId || playerId.length > 80) {
    return res.status(400).json({ error: 'Ungültige Spieler-ID.' });
  }
  const profile = await getPersistentPlayerProfile(playerId);
  if (!profile) {
    return res.status(404).json({ error: 'Spielerprofil nicht gefunden.' });
  }
  return res.json({ player: profile });
});

apiRouter.get('/leaderboard', async (req: Request, res: Response) => {
  const rawGameId = typeof req.query.gameId === 'string' ? req.query.gameId.trim() : undefined;
  const normalizedGameId = rawGameId && rawGameId !== 'all' ? rawGameId : undefined;
  const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(50, limitRaw)) : 20;

  const dbEntries = await getGameLeaderboard(normalizedGameId, limit);
  const allCompletedResults = lobbyManager.stateStore.getCompletedResults();
  const entries =
    dbEntries.length > 0
      ? dbEntries
      : buildFallbackLeaderboardFromResults(allCompletedResults, normalizedGameId, limit);

  const recentResults = allCompletedResults
    .filter((r) => !normalizedGameId || r.gameId === normalizedGameId)
    .slice(-limit)
    .reverse();

  return res.json({
    leaderboard: entries,
    recentResults,
  });
});

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    service: 'ProjektBox Server',
    database: {
      configured: isDatabaseConfigured(),
      connected: isDatabaseConnected(),
    },
  });
});

apiRouter.get('/dashboard', (req: Request, res: Response) => {
  if (!isDashboardAuthorized(req)) {
    return res.status(403).json({ error: 'Admin-Autorisierung erforderlich (ADMIN_TOKEN).' });
  }
  return res.json(getDashboardData());
});

apiRouter.get('/server-info', (req: Request, res: Response) => {
  const interfaces = os.networkInterfaces();
  const localIps: string[] = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIps.push(iface.address);
      }
    }
  }

  const isRender = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL);
  const renderUrl = process.env.RENDER_EXTERNAL_URL || null;

  res.json({
    status: 'ok',
    host: req.get('host') || null,
    proto: req.protocol || 'http',
    localIps,
    isRender,
    renderUrl,
    smartphoneUrl: process.env.SMARTPHONE_ORIGIN || process.env.SMARTPHONE_URL || null,
    tvUrl: process.env.TV_ORIGIN || process.env.TV_URL || null,
    databaseConfigured: isDatabaseConfigured(),
    databaseConnected: isDatabaseConnected(),
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: Date.now(),
  });
});
