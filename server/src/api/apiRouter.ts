import { Router, type Request, type Response } from 'express';
import os from 'node:os';
import { GAMES_CATALOG_META } from '@projektbox/shared/utils';
import { UserProfileSchema } from '@projektbox/shared/validation';
import { lobbyManager, sanitizeLobbyForClient } from '../lobby/lobbyManager.js';
import {
  attachSessionCredentials,
  clearSessionCookie,
  resolveRequestSession,
} from '../auth/httpSession.js';
import {
  getPersistentPlayerProfile,
  upsertPersistentPlayerProfile,
} from '../database/playerRepository.js';
import { isDatabaseConfigured, isDatabaseConnected } from '../database/prismaClient.js';
import { getDashboardData, isDashboardAuthorized } from '../routes/dashboard.js';

export const apiRouter = Router();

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
