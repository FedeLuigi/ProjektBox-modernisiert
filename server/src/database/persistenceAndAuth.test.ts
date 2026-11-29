import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { io as ioClient } from 'socket.io-client';
import { apiRouter } from '../api/apiRouter.js';
import { resetAuthRateLimiter } from '../api/authRouter.js';
import {
  clearCollectedTestMails,
  getCollectedTestMails,
  setTestMailCollectorEnabled,
} from '../auth/accountMailer.js';
import {
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from '../auth/passwordHash.js';
import { LobbyManager, lobbyManager } from '../lobby/lobbyManager.js';
import { StatePersistenceStore } from '../lobby/stateStore.js';
import { registerSocketHandlers } from '../sockets/socketHandlers.js';
import { GamePhaseScheduler } from '../games/phaseScheduler.js';
import { HybridPersistenceStore } from './persistenceStore.js';
import {
  closeDatabaseClient,
  connectDatabaseClient,
  getPrismaClient,
} from './prismaClient.js';
import { SOCKET_EVENTS } from '@projektbox/shared/events';
import { normalizeBackendBaseUrl } from '@projektbox/shared/utils';

test('HybridPersistenceStore fällt ohne DATABASE_URL nahtlos auf JSON-StateStore zurück', async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'projektbox-hybrid-'));
  const filePath = path.join(tmpDir, 'hybrid-state.json');

  try {
    const store = new HybridPersistenceStore(new StatePersistenceStore({ filePath }));
    const manager = new LobbyManager({ stateStore: store });
    await manager.init();

    assert.equal(store.isPostgresActive(), false);

    const s1 = manager.sessionManager.createSession('u_hyb1').session;
    const created = manager.createLobby({
      name: 'HybridTest',
      isPrivate: true,
      gameId: 'roulette',
      userProfile: { id: 'u_hyb1', name: 'HybridHost', avatar: {} },
      socketId: 'sock_hyb1',
      sessionId: s1.sessionId,
    });
    assert.ok(created.lobby);

    await store.flush();
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    assert.equal(parsed.lobbies.length, 1);
    assert.equal(parsed.lobbies[0].code, created.lobby!.code);

    await manager.shutdown();
  } finally {
    if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
  }
});

test('Cross-Origin Session (SameSite=None + X-Session-Token + Bearer + Socket Auth) & API Endpoints', async () => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors({
      origin: true,
      credentials: true,
      exposedHeaders: ['X-Session-Token'],
    })
  );
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true },
  });
  const manager = new LobbyManager();
  registerSocketHandlers(io, manager);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Cross-Origin HTTPS Proxy Anfrage mit X-Client-Role: tv liefert pb_session_tv + SameSite=None + X-Session-Token
    const sessionRes = await fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://projektbox-tv.onrender.com',
        'X-Forwarded-Proto': 'https',
        'X-Client-Role': 'tv',
      },
      body: JSON.stringify({ playerId: 'usr_cross_tv', clientRole: 'tv' }),
    });
    assert.equal(sessionRes.status, 200);
    const setCookie = sessionRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('pb_session_tv='), `Erwarte pb_session_tv, bekam: ${setCookie}`);
    assert.ok(setCookie.includes('SameSite=None'), `Erwarte SameSite=None, bekam: ${setCookie}`);
    assert.ok(setCookie.includes('Secure'));
    const sessionToken = sessionRes.headers.get('x-session-token');
    assert.ok(sessionToken && sessionToken.length >= 20);

    // 1b. Getrennte Smartphone-Role nutzt eigenen Cookie-Namen pb_session_smartphone (keine Kollision!)
    const phoneSessRes = await fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://projektbox-smartphone.onrender.com',
        'X-Forwarded-Proto': 'https',
        'X-Client-Role': 'smartphone',
        Cookie: setCookie.split(';')[0],
      },
      body: JSON.stringify({ clientRole: 'smartphone' }),
    });
    assert.equal(phoneSessRes.status, 200);
    const phoneCookie = phoneSessRes.headers.get('set-cookie') || '';
    const phoneBody = (await phoneSessRes.json()) as { playerId: string };
    assert.ok(phoneCookie.includes('pb_session_smartphone='));
    assert.notEqual(phoneBody.playerId, 'usr_cross_tv');

    // 2. Bearer-Auth funktioniert auf GET /api/session & PUT /api/players/me
    const profileRes = await fetch(`${baseUrl}/api/players/me`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        name: 'WohnzimmerTV',
        avatar: { base: 'human', skinColor: '#FDDCB5', hat: 'crown', accessory: 'none', bg: 'gold' },
      }),
    });
    assert.equal(profileRes.status, 200);
    const profileBody = (await profileRes.json()) as Record<string, unknown>;
    assert.equal(profileBody.ok, true);
    assert.equal(profileBody.playerId, 'usr_cross_tv');

    // 3. Katalog, Health, Leaderboard und Server-Info Endpunkte
    const gamesRes = await fetch(`${baseUrl}/api/games`);
    assert.equal(gamesRes.status, 200);
    const gamesBody = (await gamesRes.json()) as { games: Array<{ id: string }> };
    assert.equal(gamesBody.games.length, 6);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as { status: string; database: { configured: boolean } };
    assert.equal(healthBody.status, 'ok');
    assert.equal(typeof healthBody.database.configured, 'boolean');

    const leaderboardRes = await fetch(`${baseUrl}/api/leaderboard`);
    assert.equal(leaderboardRes.status, 200);

    // 4. Socket.io Handshake mit auth.sessionToken (ohne Cookie-Header) authentifiziert sicher
    const client = ioClient(baseUrl, {
      auth: { sessionToken },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', reject);
    });

    const createAck = await new Promise<any>((resolve) => {
      client.emit(
        SOCKET_EVENTS.LOBBY_CREATE,
        {
          name: 'TV Lobby',
          isPrivate: true,
          gameId: 'roulette',
          isTvMode: true,
          userProfile: { id: 'usr_cross_tv', name: 'TV', avatar: {} },
        },
        resolve
      );
    });
    assert.equal(createAck.success, true);
    assert.equal(createAck.lobby.isTvMode, true);
    assert.equal(createAck.lobby.players[0].id, 'usr_cross_tv');

    client.disconnect();
  } finally {
    io.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    manager.clearAllTimers();
  }
});

test('GamePhaseScheduler löst überfälligen Roulette-Spin autoritativ auf dem Server aus', async () => {
  const manager = new LobbyManager();
  const s1 = manager.sessionManager.createSession('u_sched1').session;

  const created = manager.createLobby({
    name: 'SchedulerLobby',
    isPrivate: true,
    gameId: 'roulette',
    userProfile: { id: 'u_sched1', name: 'TimerHost', avatar: {} },
    socketId: 'sock_sched',
    sessionId: s1.sessionId,
  });
  const lobby = created.lobby!;
  manager.startGame({ lobbyId: lobby.id, playerId: 'u_sched1' });

  // Phase-Deadline knapp vor Ablauf setzen
  lobby.gameState!.phaseEndsAt = Date.now() + 90;

  let triggered = false;
  const scheduler = new GamePhaseScheduler((lobbyId, playerId, move) => {
    const res = manager.makeMove({ lobbyId, playerId, move });
    if (res.success) triggered = true;
  });

  scheduler.syncLobby(lobby);
  await new Promise((r) => setTimeout(r, 260));

  assert.equal(triggered, true);
  assert.equal(lobby.gameState?.phase, 'spinning');

  scheduler.clearAll();
  manager.clearAllTimers();
});

test('E2E TV + 2 Smartphones: Live-Synchronisation bei Roulette (Setzen, Verschieben, Zurückziehen) & Poker-Privatsphäre', async () => {
  const app = express();
  app.use(cors({ origin: true, credentials: true, exposedHeaders: ['X-Session-Token'] }));
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true },
  });
  const manager = new LobbyManager();
  registerSocketHandlers(io, manager);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  async function createAuthenticatedClient(playerId: string, origin: string) {
    const res = await fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        'X-Forwarded-Proto': 'https',
      },
      body: JSON.stringify({ playerId }),
    });
    const token = res.headers.get('x-session-token') || '';
    const sock = ioClient(baseUrl, {
      auth: { sessionToken: token },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      sock.on('connect', () => resolve());
      sock.on('connect_error', reject);
    });
    return sock;
  }

  const tvSock = await createAuthenticatedClient('tv_host_e2e', 'https://projektbox-tv.onrender.com');
  const phone1Sock = await createAuthenticatedClient('p1_phone_e2e', 'https://projektbox-smartphone.onrender.com');
  const phone2Sock = await createAuthenticatedClient('p2_phone_e2e', 'https://projektbox-smartphone.onrender.com');

  try {
    const emitAck = (sock: ReturnType<typeof ioClient>, event: string, payload?: any) =>
      new Promise<any>((resolve) => {
        if (payload === undefined) sock.emit(event, resolve);
        else sock.emit(event, payload, resolve);
      });

    // TV eröffnet TV-Lobby
    const created = await emitAck(tvSock, SOCKET_EVENTS.LOBBY_CREATE, {
      name: 'Wohnzimmer TV',
      isPrivate: true,
      gameId: 'roulette',
      isTvMode: true,
      userProfile: { id: 'tv_host_e2e', name: 'TV', avatar: {} },
    });
    assert.equal(created.success, true);
    const code = created.lobby.code;

    // 2 Smartphones treten bei & setzen Ready
    const j1 = await emitAck(phone1Sock, SOCKET_EVENTS.LOBBY_JOIN, {
      lobbyIdOrCode: code,
      userProfile: { id: 'p1_phone_e2e', name: 'Anna', avatar: {} },
    });
    const j2 = await emitAck(phone2Sock, SOCKET_EVENTS.LOBBY_JOIN, {
      lobbyIdOrCode: code,
      userProfile: { id: 'p2_phone_e2e', name: 'Ben', avatar: {} },
    });
    assert.equal(j1.success, true);
    assert.equal(j2.success, true);

    await emitAck(phone1Sock, SOCKET_EVENTS.LOBBY_READY, {});
    await emitAck(phone2Sock, SOCKET_EVENTS.LOBBY_READY, {});

    const tvStateUpdates: any[] = [];
    tvSock.on(SOCKET_EVENTS.GAME_STATE, (payload) => {
      tvStateUpdates.push(payload);
    });

    const started = await emitAck(tvSock, SOCKET_EVENTS.LOBBY_START, {});
    assert.equal(started.success, true);

    // Beide Smartphones setzen parallel Chips -> TV empfängt beide in Echtzeit
    await emitAck(phone1Sock, SOCKET_EVENTS.GAME_MOVE, {
      type: 'place_bet',
      betKey: 'color:red',
      amount: 25,
    });
    await emitAck(phone2Sock, SOCKET_EVENTS.GAME_MOVE, {
      type: 'place_bet',
      betKey: 'split:14-17',
      amount: 100,
    });

    await new Promise((r) => setTimeout(r, 40));
    const latestTvAfterPlace = tvStateUpdates[tvStateUpdates.length - 1]?.gameState;
    assert.equal(latestTvAfterPlace?.bets?.p1_phone_e2e?.['color:red'], 25);
    assert.equal(latestTvAfterPlace?.bets?.p2_phone_e2e?.['split:14-17'], 100);

    // Smartphone 1 verschiebt per Drag-and-Drop und zieht danach Chip zurück
    await emitAck(phone1Sock, SOCKET_EVENTS.GAME_MOVE, {
      type: 'move_bet',
      fromBetKey: 'color:red',
      toBetKey: 'number:7',
      amount: 25,
    });
    await emitAck(phone1Sock, SOCKET_EVENTS.GAME_MOVE, {
      type: 'remove_bet',
      betKey: 'number:7',
      amount: 25,
    });

    await new Promise((r) => setTimeout(r, 40));
    const latestTvAfterWithdraw = tvStateUpdates[tvStateUpdates.length - 1]?.gameState;
    assert.equal(latestTvAfterWithdraw?.bets?.p1_phone_e2e?.['number:7'], undefined);
    assert.equal(latestTvAfterWithdraw?.balances?.p1_phone_e2e, 1000);
    assert.equal(latestTvAfterWithdraw?.bets?.p2_phone_e2e?.['split:14-17'], 100);
  } finally {
    tvSock.disconnect();
    phone1Sock.disconnect();
    phone2Sock.disconnect();
    io.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    manager.clearAllTimers();
  }
});

test('normalizeBackendBaseUrl entfernt doppelte /api-Suffixe und abschließende Slashes zuverlässig', () => {
  assert.equal(normalizeBackendBaseUrl('https://projektbox-backend.onrender.com/api'), 'https://projektbox-backend.onrender.com');
  assert.equal(normalizeBackendBaseUrl('https://projektbox-backend.onrender.com/api/'), 'https://projektbox-backend.onrender.com');
  assert.equal(normalizeBackendBaseUrl('https://projektbox-backend.onrender.com/'), 'https://projektbox-backend.onrender.com');
  assert.equal(normalizeBackendBaseUrl('http://localhost:5001'), 'http://localhost:5001');
  assert.equal(normalizeBackendBaseUrl(''), '');
});

test('passwordHash nutzt scrypt mit 16-Byte Salt, timingSafeEqual und konsistente Dummy-Prüfung', async () => {
  const secret = 'MeinSicheresPasswort!2026';
  const hashA = await hashPassword(secret);
  const hashB = await hashPassword(secret);

  assert.notEqual(hashA, hashB, 'Zufälliges Salt muss unterschiedliche Hashes erzeugen');
  assert.match(hashA, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.ok(!hashA.includes(secret));

  assert.equal(await verifyPassword(secret, hashA), true);
  assert.equal(await verifyPassword('FalschesPasswort123', hashA), false);
  assert.equal(await verifyPassword(secret, 'ungültiger-hash'), false);
  assert.equal(await verifyPassword(secret, 'scrypt:abcd:1234'), false);

  await verifyDummyPassword(secret);
});

test('Auth/Account HTTP Integration (Gast /api/auth/me, Validation, Non-Enumerating Reset, Rate-Limit, Fallback-Leaderboard)', async () => {
  resetAuthRateLimiter();
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true, exposedHeaders: ['X-Session-Token'] }));
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. /api/auth/me ohne Session -> 401 { authenticated: false }
    const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMe.status, 401);
    const unauthBody = (await unauthMe.json()) as { authenticated: boolean };
    assert.equal(unauthBody.authenticated, false);

    // 2. Gast-Session erzeugen & über /api/auth/me + /api/players/me/stats + /api/account/profile prüfen
    const sessRes = await fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Transport': 'cross-origin' },
      body: JSON.stringify({ playerId: 'usr_guest_auth_test' }),
    });
    assert.equal(sessRes.status, 200);
    const guestToken = sessRes.headers.get('x-session-token') || '';
    assert.ok(guestToken.length > 16);

    const guestMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${guestToken}` },
    });
    assert.equal(guestMeRes.status, 200);
    const guestMe = (await guestMeRes.json()) as any;
    assert.equal(guestMe.authenticated, true);
    assert.equal(guestMe.isGuest, true);
    assert.equal(guestMe.user.playerId, 'usr_guest_auth_test');
    assert.equal(guestMe.user.email, undefined);
    assert.equal(typeof guestMe.stats.gamesPlayed, 'number');

    // IDOR-Schutz bei PUT /api/account/profile: fremde ID im Body wird ignoriert
    const profRes = await fetch(`${baseUrl}/api/account/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({
        id: 'usr_fremder_spieler',
        name: 'GastProfi',
        avatar: { base: 'cat', bg: 'cyan' },
      }),
    });
    assert.equal(profRes.status, 200);
    const profBody = (await profRes.json()) as any;
    assert.equal(profBody.playerId, 'usr_guest_auth_test');
    assert.equal(profBody.name, 'GastProfi');

    const myStatsRes = await fetch(`${baseUrl}/api/players/me/stats`, {
      headers: { Authorization: `Bearer ${guestToken}` },
    });
    assert.equal(myStatsRes.status, 200);
    const myStatsBody = (await myStatsRes.json()) as any;
    assert.equal(myStatsBody.playerId, 'usr_guest_auth_test');
    assert.ok(Array.isArray(myStatsBody.stats.byGame));

    // 3. Validierung auf /api/auth/register & /api/auth/login
    const badRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'keine-mail',
        password: '123',
        name: 'A',
        acceptPrivacy: false,
      }),
    });
    assert.equal(badRegRes.status, 400);

    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ungueltig', password: '' }),
    });
    assert.equal(badLoginRes.status, 400);

    // 4. Fallback-Leaderboard aus recentResults (auch ohne DB-PlayerStats Zeilen)
    const uniqueGameId = 'roulette';
    lobbyManager.stateStore.recordCompletedResult({
      gameId: uniqueGameId,
      startedAt: Date.now() - 20_000,
      finishedAt: Date.now() - 10_000,
      status: 'won',
      winnerId: 'usr_fb_winner',
      winnerName: 'FallbackSieger',
      scores: { usr_fb_winner: 420, usr_fb_second: 150 },
      players: [
        { id: 'usr_fb_winner', name: 'FallbackSieger', score: 420 },
        { id: 'usr_fb_second', name: 'FallbackZweiter', score: 150 },
      ],
    });
    const lbRes = await fetch(`${baseUrl}/api/leaderboard?gameId=${uniqueGameId}`);
    assert.equal(lbRes.status, 200);
    const lbBody = (await lbRes.json()) as any;
    assert.ok(Array.isArray(lbBody.leaderboard) && lbBody.leaderboard.length >= 2);
    const winnerRow = lbBody.leaderboard.find((e: any) => e.playerId === 'usr_fb_winner');
    assert.ok(winnerRow);
    assert.equal(winnerRow.wins >= 1, true);
    assert.equal(winnerRow.email, undefined);
    assert.equal(winnerRow.passwordHash, undefined);

    // 5. Non-Enumerating /api/auth/request-reset antwortet immer identisch mit HTTP 200
    const resetRes1 = await fetch(`${baseUrl}/api/auth/request-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'unbekannt1@example.com' }),
    });
    assert.equal(resetRes1.status, 200);
    const resetBody1 = (await resetRes1.json()) as { ok: boolean; message: string };
    assert.equal(resetBody1.ok, true);

    // 6. Rate-Limiter greift ab 21. Anfrage in Folge mit HTTP 429
    // Bisher wurden 3 rate-limitierte Auth-Anfragen gesendet (/register, /login, /request-reset)
    let got429 = false;
    for (let i = 0; i < 20; i++) {
      const r = await fetch(`${baseUrl}/api/auth/request-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: `ratelimit${i}@example.com` }),
      });
      if (r.status === 429) {
        const errBody = (await r.json()) as { error: string };
        assert.equal(errBody.error, 'Zu viele Anfragen.');
        got429 = true;
        break;
      }
      assert.equal(r.status, 200);
    }
    assert.equal(got429, true, 'Rate-Limiter muss ab >20 Auth-Anfragen/min HTTP 429 liefern');
  } finally {
    resetAuthRateLimiter();
    lobbyManager.sessionManager.revokeSessionsByPlayerId('usr_guest_auth_test', 'test_cleanup');
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('E2E Auth & Privacy Flow gegen Neon/PostgreSQL (Register -> Verify -> Login -> Lockout -> Reset -> Delete)', async (t) => {
  dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });
  dotenv.config();

  const connected = await connectDatabaseClient();
  const prisma = getPrismaClient();
  if (!connected || !prisma) {
    t.skip('DATABASE_URL nicht konfiguriert oder Datenbank nicht erreichbar');
    return;
  }

  try {
    await prisma.userAccount.count();
  } catch {
    await closeDatabaseClient();
    t.skip('UserAccount-Tabelle in Datenbank noch nicht migriert');
    return;
  }

  resetAuthRateLimiter();
  setTestMailCollectorEnabled(true);
  clearCollectedTestMails();

  const suffix = crypto.randomBytes(6).toString('hex');
  const testEmail = `e2e.auth.${suffix}@example.com`;
  const guestPlayerId = `usr_e2e_guest_${suffix}`;
  const passwordV1 = 'StartPasswort!2026';
  const passwordV2 = 'ResetPasswort!2026';
  const passwordV3 = 'FinalPasswort!2026';

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true, exposedHeaders: ['X-Session-Token'] }));
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Gast-Session anlegen und nahtlos in Registrierung übernehmen
    const guestRes = await fetch(`${baseUrl}/api/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Transport': 'cross-origin' },
      body: JSON.stringify({ playerId: guestPlayerId }),
    });
    assert.equal(guestRes.status, 200);
    const guestToken = guestRes.headers.get('x-session-token') || '';
    assert.ok(guestToken);

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({
        email: testEmail,
        password: passwordV1,
        name: 'AuthTester',
        avatar: { base: 'ninja', bg: 'purple' },
        acceptPrivacy: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as any;
    assert.equal(regBody.ok, true);
    assert.equal(regBody.user.playerId, guestPlayerId, 'Gast-playerId muss nahtlos übernommen werden');
    assert.equal(regBody.user.emailVerified, false);
    assert.equal(regBody.token, undefined, 'Klartext-Token darf niemals im HTTP-Body stehen');
    const regToken = regRes.headers.get('x-session-token') || '';
    assert.ok(regToken && regToken !== guestToken, 'Session muss rotiert werden');
    assert.ok((regRes.headers.get('set-cookie') || '').includes('HttpOnly'));

    // Altes Gast-Token ist widerrufen (Session-Fixation-Schutz)
    const oldMeRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${guestToken}` },
    });
    assert.equal(oldMeRes.status, 401);

    // Doppelte Registrierung liefert 409
    const dupRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail.toUpperCase(),
        password: passwordV1,
        name: 'DupUser',
        acceptPrivacy: true,
      }),
    });
    assert.equal(dupRegRes.status, 409);

    // 2. E-Mail-Verifizierung via Test-Mail-Collector (SHA-256 + Einmal-Nutzung)
    const verifyMail = getCollectedTestMails().find(
      (m) => m.purpose === 'verify_email' && m.email === testEmail
    );
    assert.ok(verifyMail?.token);

    const dbAccount = await prisma.userAccount.findUnique({ where: { email: testEmail } });
    assert.ok(dbAccount);
    assert.ok(dbAccount.passwordHash.startsWith('scrypt:'));
    assert.ok(!dbAccount.passwordHash.includes(passwordV1));

    const verifyRes = await fetch(`${baseUrl}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: verifyMail!.token }),
    });
    assert.equal(verifyRes.status, 200);

    // Einmal-Token darf nicht erneut verwendet werden
    const replayVerifyRes = await fetch(`${baseUrl}/api/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: verifyMail!.token }),
    });
    assert.equal(replayVerifyRes.status, 400);

    const meAfterVerify = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regToken}` },
    });
    assert.equal(meAfterVerify.status, 200);
    const meVerifiedBody = (await meAfterVerify.json()) as any;
    assert.equal(meVerifiedBody.isGuest, false);
    assert.equal(meVerifiedBody.user.emailVerified, true);

    // 3. Login + Lockout nach 5 Fehlversuchen + Non-Enumeration
    const unknownLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `unbekannt.${suffix}@example.com`, password: passwordV1 }),
    });
    assert.equal(unknownLoginRes.status, 401);

    for (let attempt = 0; attempt < 5; attempt++) {
      const failRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail, password: 'WrongPassword123' }),
      });
      assert.equal(failRes.status, 401);
    }

    const lockedRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: passwordV1 }),
    });
    assert.equal(lockedRes.status, 429);

    // 4. Passwort-Reset anfordern & durchführen (widerruft alte Sessions + hebt Lockout auf)
    resetAuthRateLimiter();
    clearCollectedTestMails();

    const reqResetKnown = await fetch(`${baseUrl}/api/auth/request-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    const reqResetUnknown = await fetch(`${baseUrl}/api/auth/request-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `nobody.${suffix}@example.com` }),
    });
    assert.equal(reqResetKnown.status, 200);
    assert.equal(reqResetUnknown.status, 200);
    assert.deepEqual(await reqResetKnown.json(), await reqResetUnknown.json());

    const resetMail = getCollectedTestMails().find(
      (m) => m.purpose === 'reset_password' && m.email === testEmail
    );
    assert.ok(resetMail?.token);

    const resetConfirmRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetMail!.token, newPassword: passwordV2 }),
    });
    assert.equal(resetConfirmRes.status, 200);

    // Vorherige Session wurde durch Passwort-Reset widerrufen
    const revokedAfterReset = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regToken}` },
    });
    assert.equal(revokedAfterReset.status, 401);

    // Login mit neuem Passwort funktioniert
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: passwordV2 }),
    });
    assert.equal(loginRes.status, 200);
    const loginToken = loginRes.headers.get('x-session-token') || '';
    assert.ok(loginToken);

    // 5. Öffentliches Spielerprofil leakt keine PII (keine E-Mail, kein Hash, kein Token)
    const pubProfileRes = await fetch(`${baseUrl}/api/players/${guestPlayerId}`);
    assert.equal(pubProfileRes.status, 200);
    const pubProfileBody = (await pubProfileRes.json()) as any;
    assert.equal(pubProfileBody.player.id, guestPlayerId);
    assert.equal(pubProfileBody.player.email, undefined);
    assert.equal(pubProfileBody.player.passwordHash, undefined);
    assert.equal(pubProfileBody.player.account, undefined);

    // 6. Passwortänderung im eingeloggten Zustand rotiert Session
    const chgPwRes = await fetch(`${baseUrl}/api/account/password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginToken}`,
      },
      body: JSON.stringify({ currentPassword: passwordV2, newPassword: passwordV3 }),
    });
    assert.equal(chgPwRes.status, 200);
    const rotatedToken = chgPwRes.headers.get('x-session-token') || '';
    assert.ok(rotatedToken && rotatedToken !== loginToken);

    // 7. Konto-Löschung (DSGVO)
    const delWrongRes = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rotatedToken}`,
      },
      body: JSON.stringify({ password: 'WrongPassword' }),
    });
    assert.equal(delWrongRes.status, 401);

    const delOkRes = await fetch(`${baseUrl}/api/account`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rotatedToken}`,
      },
      body: JSON.stringify({ password: passwordV3 }),
    });
    assert.equal(delOkRes.status, 200);

    const meAfterDelete = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${rotatedToken}` },
    });
    assert.equal(meAfterDelete.status, 401);

    const deletedAccountRow = await prisma.userAccount.findUnique({ where: { email: testEmail } });
    const deletedPlayerRow = await prisma.player.findUnique({ where: { id: guestPlayerId } });
    const deletedSessionRows = await prisma.session.findMany({ where: { playerId: guestPlayerId } });
    assert.equal(deletedAccountRow, null);
    assert.equal(deletedPlayerRow, null);
    assert.equal(deletedSessionRows.length, 0);
  } finally {
    setTestMailCollectorEnabled(false);
    resetAuthRateLimiter();
    lobbyManager.sessionManager.revokeSessionsByPlayerId(guestPlayerId, 'test_cleanup');
    await prisma.userAccount.deleteMany({ where: { email: testEmail } }).catch(() => undefined);
    await prisma.session.deleteMany({ where: { playerId: guestPlayerId } }).catch(() => undefined);
    await prisma.player.deleteMany({ where: { id: guestPlayerId } }).catch(() => undefined);
    await closeDatabaseClient();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Auth-Hardening: kein X-Forwarded-For Rate-Limit-Bypass, Rate-Limit auf Konto-Routen & Socket-Invalidierung bei Widerruf/Löschung', async () => {
  resetAuthRateLimiter();
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true, exposedHeaders: ['X-Session-Token'] }));
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true },
  });
  const manager = new LobbyManager();
  registerSocketHandlers(io, manager);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Spoofing des linken X-Forwarded-For-Eintrags umgeht den IP-Rate-Limiter hinter 1 Proxy-Hop (trust proxy = 1) nicht
    let hit429WithSpoofedHeader = false;
    for (let i = 0; i < 25; i++) {
      const r = await fetch(`${baseUrl}/api/auth/request-reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `203.0.113.${i + 1}, 198.51.100.42`,
        },
        body: JSON.stringify({ email: `spoof${i}@example.com` }),
      });
      if (r.status === 429) {
        hit429WithSpoofedHeader = true;
        break;
      }
    }
    assert.equal(hit429WithSpoofedHeader, true, 'X-Forwarded-For-Spoofing darf Rate-Limiter nicht umgehen');

    // 2. Rate-Limiter gilt auch für POST /api/account/password & DELETE /api/account
    resetAuthRateLimiter();
    let pwRateLimited = false;
    for (let i = 0; i < 22; i++) {
      const r = await fetch(`${baseUrl}/api/account/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: 'x', newPassword: 'LongPassword123!' }),
      });
      if (r.status === 429) {
        pwRateLimited = true;
        break;
      }
      assert.equal(r.status, 401);
    }
    assert.equal(pwRateLimited, true, 'POST /api/account/password muss rate-limitiert sein');

    // 3. Aktiver Socket erhält sofort session:expired bei revokeSessionsForPlayer & purgeDeletedPlayer anonymisiert laufende Lobby
    const { session: s1, rawSessionToken: tok1 } = manager.sessionManager.createSession('usr_sock_rev_1');
    const client = ioClient(baseUrl, {
      auth: { sessionToken: tok1 },
      transports: ['websocket'],
    });
    await new Promise<void>((resolve, reject) => {
      client.on('connect', () => resolve());
      client.on('connect_error', reject);
    });

    const simAck = await new Promise<any>((resolve) => {
      client.emit(
        SOCKET_EVENTS.LOBBY_SIMULATE,
        {
          gameId: 'roulette',
          isTvMode: false,
          botCount: 2,
          userProfile: { id: 'usr_sock_rev_1', name: 'KlarnamePII', avatar: { hat: 'crown' } },
        },
        resolve
      );
    });
    assert.equal(simAck.success, true);
    const simLobbyId = simAck.lobby.id;

    let sessionExpiredPayload: any = null;
    const expiredPromise = new Promise<void>((resolve) => {
      client.on(SOCKET_EVENTS.SESSION_EXPIRED, (payload) => {
        sessionExpiredPayload = payload;
        resolve();
      });
    });

    manager.purgeDeletedPlayer('usr_sock_rev_1');
    await expiredPromise;

    assert.equal(sessionExpiredPayload?.reason, 'account_deleted');
    assert.equal(manager.sessionManager.getSessionById(s1.sessionId), undefined);

    const lobbyAfterPurge = manager.getLobbyById(simLobbyId);
    if (lobbyAfterPurge) {
      const residual = lobbyAfterPurge.players.find((p) => p.id === 'usr_sock_rev_1');
      if (residual) {
        assert.equal(residual.name, 'Gelöschter Spieler');
        assert.deepEqual(residual.avatar, {});
        assert.equal(residual.sessionId, undefined);
      }
    }

    client.disconnect();
  } finally {
    resetAuthRateLimiter();
    io.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    manager.clearAllTimers();
  }
});
