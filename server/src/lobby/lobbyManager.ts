import crypto from 'node:crypto';
import path from 'node:path';
import {
  getDefaultGameSettings as getDefaultSettings,
  LOBBY_CODE_ALPHABET as CODE_CHARS,
} from '@projektbox/shared/utils';
import {
  BaseGameState,
  GameResultRecord,
  Lobby,
  LobbySummary,
  Player,
} from '../types/multiplayer.js';
import { gameRegistry } from '../games/registry.js';
import { SessionManager } from '../auth/sessionManager.js';
import {
  createDefaultPersistenceStore,
  type PersistenceStore,
} from '../database/persistenceStore.js';
import { StatePersistenceStore } from './stateStore.js';

const DEFAULT_LOBBY_EXPIRE_MS = 2 * 60 * 60 * 1000; // 2 Stunden Gültigkeit
const DEFAULT_RECONNECT_GRACE_MS = 60_000; // 60 Sekunden Reconnect-Frist
const DEFAULT_HOST_TRANSFER_GRACE_MS = 20_000; // 20 Sekunden Host-Ausfall-Frist
const DEFAULT_EMPTY_LOBBY_EXPIRE_MS = 5 * 60_000; // 5 Minuten für verwaiste Lobbys
const MAX_PROCESSED_ACTIONS = 250;

const SIMPLE_LOBBY_NAMES = [
  'Spielrunde',
  'Wohnzimmer',
  'Sofa-Runde',
  'Spieleabend',
  'Freundesrunde',
  'Partyraum',
  'Heimspiel',
  'Spielzimmer',
  'Treffpunkt',
  'Blitzrunde',
];

const SIMULATION_BOT_PRESETS = [
  {
    name: 'BOT LUCA',
    avatar: { base: 'bot', skinColor: '#38BDF8', hat: 'vr', accessory: 'pixel_shades', bg: 'cyan' },
    color: 'blue',
  },
  {
    name: 'BOT MIA',
    avatar: { base: 'cat', skinColor: '#FDDCB5', hat: 'crown', accessory: 'blush', bg: 'sunset' },
    color: 'pink',
  },
  {
    name: 'BOT KAI',
    avatar: { base: 'ninja', skinColor: '#22C55E', hat: 'headset', accessory: 'sunglasses', bg: 'emerald' },
    color: 'green',
  },
  {
    name: 'BOT LENA',
    avatar: { base: 'alien', skinColor: '#A855F7', hat: 'halo', accessory: 'laser_eyes', bg: 'purple' },
    color: 'purple',
  },
  {
    name: 'BOT TOM',
    avatar: { base: 'human', skinColor: '#D49B6A', hat: 'cap', accessory: 'none', bg: 'gold' },
    color: 'amber',
  },
] as const;

export interface LobbyManagerOptions {
  sessionManager?: SessionManager;
  stateStore?: PersistenceStore;
  reconnectGraceMs?: number;
  hostTransferGraceMs?: number;
  emptyLobbyExpireMs?: number;
  lobbyExpireMs?: number;
}

export interface LobbyManagerCallbacks {
  onPlayerExpired?: (lobby: Lobby, player: Player) => void;
  onHostChanged?: (
    lobby: Lobby,
    newHost: Player,
    previousHostId: string,
    reason: string
  ) => void;
  onLobbyUpdated?: (lobby: Lobby) => void;
  onLobbyExpired?: (lobby: Lobby) => void;
  onLobbyRemoved?: (lobbyId: string) => void;
  onSessionsRevoked?: (socketIds: string[], reason: string) => void;
}

export { getDefaultSettings };

export function sanitizeLobbyForClient(lobby: Lobby, viewerPlayerId?: string): Lobby {
  let safeGameState = lobby.gameState;

  // Geheime Pocket-Karten bei Texas Hold'em pro Empfänger schützen (Deck niemals senden)
  if (safeGameState && lobby.gameId === 'texas-holdem') {
    const rawHoleCards = (safeGameState.holeCards || {}) as Record<string, unknown>;
    const revealed = new Set<string>(
      Array.isArray(safeGameState.revealedPlayerIds) ? safeGameState.revealedPlayerIds : []
    );
    const filteredHoleCards: Record<string, unknown> = {};
    for (const [pid, cards] of Object.entries(rawHoleCards)) {
      if (pid === viewerPlayerId || revealed.has(pid)) {
        filteredHoleCards[pid] = cards;
      }
    }
    const { deck: _omitDeck, ...restState } = safeGameState;
    safeGameState = {
      ...restState,
      holeCards: filteredHoleCards,
    };
  }

  // Geheimes Wort & Wortauswahl bei Draw & Guess vor Ratenden und TV schützen (erst bei round_over/game_over aufdecken)
  if (safeGameState && lobby.gameId === 'draw-and-guess') {
    const phase = safeGameState.phase;
    const isRevealedPhase = phase === 'round_over' || phase === 'game_over';
    const isDrawer = Boolean(viewerPlayerId && viewerPlayerId === safeGameState.currentDrawerId);
    if (!isRevealedPhase && !isDrawer) {
      safeGameState = {
        ...safeGameState,
        secretWord: '',
        wordChoices: [],
      };
    }
  }

  // Getippte Wörter bei Stadt, Land, Fluss während 'writing' vor Mitspielern und TV schützen
  if (safeGameState && lobby.gameId === 'stadt-land-fluss' && safeGameState.phase === 'writing') {
    const viewer = viewerPlayerId
      ? lobby.players.find((p) => p.id === viewerPlayerId)
      : undefined;
    const isTvOrAnonymous =
      !viewerPlayerId || viewerPlayerId === 'tv_screen' || Boolean(viewer?.isTvScreen);
    const rawAnswers = (safeGameState.answers || {}) as Record<string, unknown>;
    const filteredAnswers: Record<string, unknown> = {};

    if (!isTvOrAnonymous && Object.prototype.hasOwnProperty.call(rawAnswers, viewerPlayerId)) {
      filteredAnswers[viewerPlayerId] = rawAnswers[viewerPlayerId];
    }

    safeGameState = {
      ...safeGameState,
      answers: filteredAnswers,
    };
  }

  return {
    ...lobby,
    gameState: safeGameState,
    processedActionIds: undefined,
    players: lobby.players.map((p) => {
      const { sessionId: _omitSessionId, ...safePlayer } = p;
      return safePlayer;
    }),
  };
}

function getDefaultStateFilePath(): string {
  if (process.env.STATE_STORE_PATH) {
    return process.env.STATE_STORE_PATH;
  }
  const cwd = process.cwd();
  const baseDir = cwd.endsWith('server') ? path.join(cwd, 'data') : path.join(cwd, 'server', 'data');
  return path.join(baseDir, 'multiplayer-state.json');
}

export class LobbyManager {
  public readonly sessionManager: SessionManager;
  public readonly stateStore: PersistenceStore;
  public readonly reconnectGraceMs: number;
  public readonly hostTransferGraceMs: number;
  public readonly emptyLobbyExpireMs: number;
  public readonly lobbyExpireMs: number;

  private lobbies = new Map<string, Lobby>();
  private codeToLobbyId = new Map<string, string>();
  private playerToLobbyId = new Map<string, string>(); // playerId -> lobbyId
  private socketToPlayer = new Map<string, { lobbyId: string; playerId: string }>();
  private supersededSocketIds = new Set<string>();

  // Aktive Frist-Timer pro Lobby/Spieler
  private reconnectTimers = new Map<string, NodeJS.Timeout>(); // key: `${lobbyId}:${playerId}`
  private hostTransferTimers = new Map<string, NodeJS.Timeout>(); // key: lobbyId

  private callbacks: LobbyManagerCallbacks = {};

  constructor(options: LobbyManagerOptions = {}) {
    this.sessionManager = options.sessionManager ?? new SessionManager();
    this.stateStore =
      options.stateStore ??
      new StatePersistenceStore({
        disabled: true,
      });

    this.reconnectGraceMs =
      options.reconnectGraceMs ??
      (Number(process.env.RECONNECT_GRACE_MS) || DEFAULT_RECONNECT_GRACE_MS);
    this.hostTransferGraceMs =
      options.hostTransferGraceMs ??
      (Number(process.env.HOST_TRANSFER_GRACE_MS) || DEFAULT_HOST_TRANSFER_GRACE_MS);
    this.emptyLobbyExpireMs =
      options.emptyLobbyExpireMs ??
      (Number(process.env.EMPTY_LOBBY_EXPIRE_MS) || DEFAULT_EMPTY_LOBBY_EXPIRE_MS);
    this.lobbyExpireMs = options.lobbyExpireMs ?? DEFAULT_LOBBY_EXPIRE_MS;

    const cleanupInterval = setInterval(() => {
      this.cleanupExpiredLobbies();
      this.sessionManager.cleanupExpiredSessions();
    }, 5 * 60 * 1000);
    cleanupInterval.unref();
  }

  public setCallbacks(callbacks: LobbyManagerCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public async init(): Promise<{ restoredLobbies: number; restoredSessions: number }> {
    await this.stateStore.init();
    return this.restoreFromStore();
  }

  /**
   * Stellt Lobbys und Sitzungen nach einem Server-Neustart / Deployment wieder her.
   * Verbundene Spieler werden kontrolliert auf 'disconnected' mit frischer Reconnect-Frist gesetzt.
   */
  public async restoreFromStore(): Promise<{ restoredLobbies: number; restoredSessions: number }> {
    const snapshot = await this.stateStore.loadSnapshot();
    if (!snapshot) {
      return { restoredLobbies: 0, restoredSessions: 0 };
    }

    const restoredSessions = this.sessionManager.restoreSessions(snapshot.sessions || []);
    this.clearAllTimers();
    this.lobbies.clear();
    this.codeToLobbyId.clear();
    this.playerToLobbyId.clear();
    this.socketToPlayer.clear();

    const now = Date.now();
    let restoredLobbies = 0;

    for (const savedLobby of snapshot.lobbies || []) {
      if (!savedLobby?.id || savedLobby.status === 'expired' || now > savedLobby.expiresAt) {
        continue;
      }

      const activePlayerCount = savedLobby.players.filter(
        (p) => !p.isTvScreen && p.connectionState !== 'offline' && !p.eliminated
      ).length;
      if (activePlayerCount === 0 && (!savedLobby.finishedResults || savedLobby.finishedResults.length === 0)) {
        continue;
      }

      const lobby: Lobby = {
        ...savedLobby,
        players: savedLobby.players.map((p) => {
          // Nach Server-Neustart sind alle TCP-Sockets weg -> bisher verbundene Spieler bekommen Reconnect-Frist
          const wasOffline = p.connectionState === 'offline' || p.eliminated === true;
          if (wasOffline) {
            return {
              ...p,
              socketId: '',
              connected: false,
              connectionState: 'offline',
              reconnectDeadline: undefined,
            };
          }
          return {
            ...p,
            socketId: '',
            connected: false,
            connectionState: 'disconnected',
            disconnectedAt: p.disconnectedAt ?? now,
            reconnectDeadline: now + this.reconnectGraceMs,
          };
        }),
      };

      if (lobby.status === 'in_progress' || lobby.status === 'starting') {
        lobby.status = 'paused';
        lobby.pausedAt = now;
        lobby.pausedReason = 'Server-Neustart: Warte auf Wiederverbindung';
      }

      if (lobby.players.some((p) => p.isHost && p.connectionState === 'disconnected')) {
        lobby.hostDisconnectDeadline = now + this.hostTransferGraceMs;
        this.scheduleHostTransferTimer(lobby.id);
      }

      this.lobbies.set(lobby.id, lobby);
      this.codeToLobbyId.set(lobby.code.toUpperCase(), lobby.id);

      for (const p of lobby.players) {
        if (p.connectionState !== 'offline') {
          this.playerToLobbyId.set(p.id, lobby.id);
          this.scheduleReconnectTimer(lobby.id, p.id, this.reconnectGraceMs);
        }
      }

      restoredLobbies++;
    }

    this.sessionManager.cleanupExpiredSessions();
    this.cleanupExpiredLobbies();
    this.persistSnapshot();

    return { restoredLobbies, restoredSessions };
  }

  public isPlayerIdClaimedByAnotherSession(playerId: string, sessionId?: string): boolean {
    if (!playerId) return false;

    for (const lobby of this.lobbies.values()) {
      if (lobby.status === 'expired') continue;
      for (const p of lobby.players) {
        if (p.id === playerId && p.connectionState !== 'offline') {
          if (p.sessionId && p.sessionId !== sessionId) {
            return true;
          }
        }
      }
    }

    const existingLobbyId = this.playerToLobbyId.get(playerId);
    if (existingLobbyId) {
      const lobby = this.lobbies.get(existingLobbyId);
      const player = lobby?.players.find((p) => p.id === playerId);
      if (player?.sessionId && player.sessionId !== sessionId) {
        return true;
      }
    }

    return false;
  }

  public cleanupExpiredLobbies(): string[] {
    const now = Date.now();
    const expiredIds: string[] = [];

    for (const [id, lobby] of this.lobbies.entries()) {
      const pastLifetime = now > lobby.expiresAt || lobby.status === 'expired';
      const activePlayers = lobby.players.filter((p) => p.connectionState !== 'offline');
      const connectedPlayers = lobby.players.filter(
        (p) => p.connected && p.connectionState === 'connected'
      );

      // Verwaiste/leere Lobby ohne verbundene oder wartende Spieler nach konfigurierbarer Frist schließen
      const lastActivity = lobby.lastActivityAt ?? lobby.createdAt;
      const staleEmpty =
        activePlayers.length === 0 && now - lastActivity >= this.emptyLobbyExpireMs;
      const staleDisconnectedOnly =
        connectedPlayers.length === 0 &&
        lobby.status === 'waiting' &&
        activePlayers.every(
          (p) =>
            p.connectionState === 'disconnected' &&
            p.reconnectDeadline !== undefined &&
            now > p.reconnectDeadline
        );

      if (pastLifetime || staleEmpty || staleDisconnectedOnly) {
        this.archiveCompletedGameIfNeeded(lobby);
        lobby.status = 'expired';
        expiredIds.push(id);
        this.removeLobbyIndexes(lobby);
        this.callbacks.onLobbyExpired?.(sanitizeLobbyForClient(lobby));
      }
    }

    this.sessionManager.cleanupExpiredSessions();

    if (expiredIds.length > 0) {
      this.persistSnapshot();
    }

    return expiredIds;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
      }
      if (!this.codeToLobbyId.has(code)) {
        return code;
      }
    }
    return crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 4);
  }

  public getPublicLobbies(gameId?: string): LobbySummary[] {
    this.cleanupExpiredLobbies();
    const list: LobbySummary[] = [];

    for (const lobby of this.lobbies.values()) {
      if (lobby.isPrivate) continue;
      if (lobby.status === 'expired' || lobby.status === 'closed' || lobby.status === 'finished') continue;
      if (gameId && lobby.gameId !== gameId) continue;

      const host = lobby.players.find((p) => p.id === lobby.hostId);
      const visiblePlayerCount = lobby.players.filter(
        (p) => !p.isTvScreen && p.connectionState !== 'offline'
      ).length;

      list.push({
        id: lobby.id,
        code: lobby.code,
        name: lobby.name,
        isPrivate: lobby.isPrivate,
        gameId: lobby.gameId,
        minPlayers: lobby.minPlayers,
        maxPlayers: lobby.maxPlayers,
        playerCount: visiblePlayerCount,
        hostName: host?.name || 'Unbekannt',
        status: lobby.status,
        stateVersion: lobby.stateVersion,
        createdAt: lobby.createdAt,
        expiresAt: lobby.expiresAt,
        isTvMode: lobby.isTvMode,
        settings: lobby.settings,
      });
    }

    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  public getLobbyById(lobbyId: string): Lobby | undefined {
    return this.lobbies.get(lobbyId);
  }

  public getLobbyBySocket(socketId: string): Lobby | undefined {
    const info = this.socketToPlayer.get(socketId);
    if (!info) return undefined;
    return this.lobbies.get(info.lobbyId);
  }

  public getLobbyBySocketId(socketId: string): Lobby | undefined {
    return this.getLobbyBySocket(socketId);
  }

  public getPlayerBySocket(socketId: string): Player | undefined {
    const info = this.socketToPlayer.get(socketId);
    if (!info) return undefined;
    const lobby = this.lobbies.get(info.lobbyId);
    return lobby?.players.find((p) => p.id === info.playerId);
  }

  public getLobbyByPlayerId(playerId: string): Lobby | undefined {
    const lobbyId = this.playerToLobbyId.get(playerId);
    if (!lobbyId) return undefined;
    return this.lobbies.get(lobbyId);
  }

  public getAllLobbies(): Lobby[] {
    return Array.from(this.lobbies.values());
  }

  public closeLobby(lobbyId: string): boolean {
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) return false;
    this.removeLobbyIndexes(lobby);
    this.persistSnapshot();
    return true;
  }

  public createLobby(params: {
    name?: string;
    isPrivate: boolean;
    gameId: string;
    userProfile: { id: string; name: string; avatar: any };
    socketId: string;
    isTvMode?: boolean;
    sessionId?: string;
  }): { success: boolean; lobby?: Lobby; error?: string; reconnectToken?: string } {
    const game = gameRegistry.get(params.gameId);
    if (!game) {
      return { success: false, error: `Spiel "${params.gameId}" nicht gefunden.` };
    }

    if (params.sessionId) {
      const session = this.sessionManager.getSessionById(params.sessionId);
      if (!session) {
        return { success: false, error: 'Ungültige oder abgelaufene Sitzung.' };
      }
      if (session.playerId !== params.userProfile.id) {
        return { success: false, error: 'Benutzer-ID stimmt nicht mit der Sitzung überein.' };
      }
    } else if (this.isPlayerIdClaimedByAnotherSession(params.userProfile.id)) {
      return { success: false, error: 'Benutzer-ID wird bereits von einer anderen Sitzung verwendet.' };
    }

    // Falls der Spieler bereits in einer anderen Lobby ist, diese sauber verlassen
    this.leaveCurrentLobby(params.socketId, params.userProfile.id);

    const now = Date.now();
    const id = `lob_${crypto.randomBytes(6).toString('hex')}`;
    const code = this.generateUniqueCode();
    const defaultLobbyName = `${SIMPLE_LOBBY_NAMES[crypto.randomInt(0, SIMPLE_LOBBY_NAMES.length)]} ${code}`;
    const name = params.name?.trim() || defaultLobbyName;

    const hostPlayer: Player = {
      id: params.userProfile.id,
      socketId: params.socketId,
      name: params.userProfile.name,
      avatar: params.userProfile.avatar,
      isReady: Boolean(params.isTvMode),
      isHost: true,
      connected: true,
      connectionState: 'connected',
      eliminated: false,
      sessionId: params.sessionId,
      color: 'red',
      symbol: 'X',
      isTvScreen: Boolean(params.isTvMode),
    };

    const lobby: Lobby = {
      id,
      code,
      name,
      isPrivate: params.isPrivate,
      gameId: params.gameId,
      minPlayers: game.minPlayers,
      maxPlayers: game.maxPlayers,
      hostId: hostPlayer.id,
      players: [hostPlayer],
      status: 'waiting',
      stateVersion: 1,
      createdAt: now,
      expiresAt: now + this.lobbyExpireMs,
      lastActivityAt: now,
      isTvMode: Boolean(params.isTvMode),
      settings: getDefaultSettings(params.gameId),
      gameState: null,
      rematchVotes: [],
      finishedResults: [],
      processedActionIds: [],
    };

    this.lobbies.set(id, lobby);
    this.codeToLobbyId.set(code, id);
    this.playerToLobbyId.set(hostPlayer.id, id);
    this.socketToPlayer.set(params.socketId, { lobbyId: id, playerId: hostPlayer.id });

    let reconnectToken: string | undefined;
    if (params.sessionId) {
      this.sessionManager.setLobbyBinding(params.sessionId, id, code);
      this.sessionManager.bindSocket(params.sessionId, params.socketId);
      reconnectToken = this.sessionManager.rotateReconnectToken(params.sessionId) ?? undefined;
    }

    this.persistSnapshot();
    return { success: true, lobby, reconnectToken };
  }

  public createAndStartSimulatedLobby(params: {
    gameId: string;
    userProfile: { id: string; name: string; avatar: any };
    socketId: string;
    isTvMode?: boolean;
    botCount?: number;
    settings?: Record<string, any>;
    sessionId?: string;
  }): { success: boolean; lobby?: Lobby; error?: string; reconnectToken?: string } {
    const game = gameRegistry.get(params.gameId);
    if (!game) {
      return { success: false, error: `Unbekanntes Spiel: ${params.gameId}` };
    }

    if (params.sessionId) {
      const session = this.sessionManager.getSessionById(params.sessionId);
      if (!session) {
        return { success: false, error: 'Ungültige oder abgelaufene Sitzung.' };
      }
      if (session.playerId !== params.userProfile.id) {
        return { success: false, error: 'Benutzer-ID stimmt nicht mit der Sitzung überein.' };
      }
    } else if (this.isPlayerIdClaimedByAnotherSession(params.userProfile.id)) {
      return { success: false, error: 'Benutzer-ID wird bereits von einer anderen Sitzung verwendet.' };
    }

    // Falls der Spieler bereits in einer anderen Lobby ist, diese sauber verlassen
    this.leaveCurrentLobby(params.socketId, params.userProfile.id);

    const isTv = Boolean(params.isTvMode);
    const minBotsNeeded = isTv ? Math.max(2, game.minPlayers) : Math.max(0, game.minPlayers - 1);
    const maxBotsAllowed = isTv ? game.maxPlayers : Math.max(0, game.maxPlayers - 1);
    const requestedBots = typeof params.botCount === 'number' ? Math.floor(params.botCount) : 2;
    const resolvedBots = Math.min(maxBotsAllowed, Math.max(minBotsNeeded, requestedBots));

    const now = Date.now();
    const id = `lob_${crypto.randomBytes(6).toString('hex')}`;
    const code = this.generateUniqueCode();

    const hostPlayer: Player = {
      id: params.userProfile.id,
      socketId: params.socketId,
      name: params.userProfile.name,
      avatar: params.userProfile.avatar,
      isReady: true,
      isHost: true,
      connected: true,
      connectionState: 'connected',
      eliminated: false,
      sessionId: params.sessionId,
      color: 'red',
      symbol: 'X',
      isTvScreen: isTv,
      isBot: false,
    };

    const botPlayers: Player[] = Array.from({ length: resolvedBots }, (_, idx) => {
      const preset = SIMULATION_BOT_PRESETS[idx % SIMULATION_BOT_PRESETS.length];
      return {
        id: `bot_${id}_${idx + 1}`,
        socketId: '',
        name: preset.name,
        avatar: { ...preset.avatar },
        isReady: true,
        isHost: false,
        connected: true,
        connectionState: 'connected',
        eliminated: false,
        color: preset.color,
        symbol: 'O',
        isTvScreen: false,
        isBot: true,
      };
    });

    const lobby: Lobby = {
      id,
      code,
      name: `Simulation ${code}`,
      isPrivate: true,
      isSimulated: true,
      gameId: params.gameId,
      minPlayers: game.minPlayers,
      maxPlayers: game.maxPlayers,
      hostId: hostPlayer.id,
      players: [hostPlayer, ...botPlayers],
      status: 'waiting',
      stateVersion: 1,
      createdAt: now,
      expiresAt: now + this.lobbyExpireMs,
      lastActivityAt: now,
      isTvMode: isTv,
      settings: {
        ...getDefaultSettings(params.gameId),
        ...params.settings,
      },
      gameState: null,
      rematchVotes: [],
      finishedResults: [],
      processedActionIds: [],
    };

    this.lobbies.set(id, lobby);
    this.codeToLobbyId.set(code, id);
    this.playerToLobbyId.set(hostPlayer.id, id);
    this.socketToPlayer.set(params.socketId, { lobbyId: id, playerId: hostPlayer.id });

    let reconnectToken: string | undefined;
    if (params.sessionId) {
      this.sessionManager.setLobbyBinding(params.sessionId, id, code);
      this.sessionManager.bindSocket(params.sessionId, params.socketId);
      reconnectToken = this.sessionManager.rotateReconnectToken(params.sessionId) ?? undefined;
    }

    const started = this.startGame({
      lobbyId: id,
      playerId: hostPlayer.id,
    });
    if (!started.success || !started.lobby) {
      this.removeLobbyIndexes(lobby);
      return { success: false, error: started.error || 'Simulation konnte nicht gestartet werden.' };
    }

    return { success: true, lobby: started.lobby, reconnectToken };
  }

  public findLobbyByCode(code: string): Lobby | undefined {
    this.cleanupExpiredLobbies();
    const normalized = code.trim().toUpperCase();
    const lobbyId = this.codeToLobbyId.get(normalized);
    if (!lobbyId) return undefined;
    return this.lobbies.get(lobbyId);
  }

  public joinLobby(params: {
    lobbyIdOrCode: string;
    userProfile: { id: string; name: string; avatar: any };
    socketId: string;
    sessionId?: string;
  }): {
    success: boolean;
    lobby?: Lobby;
    error?: string;
    reconnectToken?: string;
    supersededSocketId?: string;
  } {
    this.cleanupExpiredLobbies();

    if (params.sessionId) {
      const session = this.sessionManager.getSessionById(params.sessionId);
      if (!session) {
        return { success: false, error: 'Sitzung ungültig oder abgelaufen.' };
      }
      if (session.playerId !== params.userProfile.id) {
        return { success: false, error: 'Keine Berechtigung für diese Benutzer-ID.' };
      }
    } else if (this.isPlayerIdClaimedByAnotherSession(params.userProfile.id)) {
      return { success: false, error: 'Benutzer-ID gehört zu einer anderen aktiven Sitzung.' };
    }

    const input = params.lobbyIdOrCode.trim();
    let lobby = this.lobbies.get(input);
    if (!lobby) {
      lobby = this.findLobbyByCode(input);
    }

    if (!lobby || lobby.status === 'expired') {
      return { success: false, error: 'Lobby wurde nicht gefunden oder ist abgelaufen.' };
    }

    const existingPlayer = lobby.players.find((p) => p.id === params.userProfile.id);
    if (!existingPlayer && lobby.isSimulated) {
      return { success: false, error: 'Dies ist eine geschlossene Test-Simulation.' };
    }
    if (existingPlayer) {
      // Abgelaufene / ausgeschlossene Spieler dürfen einer laufenden Lobby nicht wieder beitreten
      if (existingPlayer.connectionState === 'offline' || existingPlayer.eliminated) {
        return {
          success: false,
          error: 'Deine Reconnect-Frist ist abgelaufen. Ein erneuter Beitritt ist nicht möglich.',
        };
      }

      // Fremde Session darf sich nicht als vorhandener Spieler einloggen
      if (
        existingPlayer.sessionId &&
        params.sessionId &&
        existingPlayer.sessionId !== params.sessionId
      ) {
        return {
          success: false,
          error: 'Identitätsprüfung fehlgeschlagen: Spieler gehört zu einer anderen Sitzung.',
        };
      }

      const supersededSocketId =
        existingPlayer.socketId && existingPlayer.socketId !== params.socketId
          ? existingPlayer.socketId
          : undefined;

      this.clearReconnectTimer(lobby.id, existingPlayer.id);
      if (existingPlayer.isHost) {
        this.clearHostTransferTimer(lobby.id);
        lobby.hostDisconnectDeadline = undefined;
      }

      if (supersededSocketId) {
        this.socketToPlayer.delete(supersededSocketId);
        this.markSocketSuperseded(supersededSocketId);
      }

      existingPlayer.socketId = params.socketId;
      existingPlayer.connected = true;
      existingPlayer.connectionState = 'connected';
      existingPlayer.disconnectedAt = undefined;
      existingPlayer.reconnectDeadline = undefined;
      existingPlayer.name = params.userProfile.name;
      existingPlayer.avatar = params.userProfile.avatar;
      if (params.sessionId) {
        existingPlayer.sessionId = params.sessionId;
      }

      this.maybeResumePausedLobby(lobby);
      lobby.stateVersion += 1;
      lobby.lastActivityAt = Date.now();

      this.playerToLobbyId.set(existingPlayer.id, lobby.id);
      this.socketToPlayer.set(params.socketId, {
        lobbyId: lobby.id,
        playerId: existingPlayer.id,
      });

      let reconnectToken: string | undefined;
      if (params.sessionId) {
        this.sessionManager.setLobbyBinding(params.sessionId, lobby.id, lobby.code);
        this.sessionManager.bindSocket(params.sessionId, params.socketId);
        reconnectToken = this.sessionManager.rotateReconnectToken(params.sessionId) ?? undefined;
      }

      this.persistSnapshot();
      return { success: true, lobby, reconnectToken, supersededSocketId };
    }

    if (lobby.status !== 'waiting') {
      return { success: false, error: 'Das Spiel läuft bereits oder ist beendet.' };
    }

    const activePlayers = lobby.players.filter(
      (p) => !p.isTvScreen && p.connectionState !== 'offline'
    );
    if (activePlayers.length >= lobby.maxPlayers) {
      return { success: false, error: 'Lobby ist bereits voll.' };
    }

    const currentLobby = this.getLobbyBySocket(params.socketId);
    if (currentLobby && currentLobby.id !== lobby.id) {
      this.leaveCurrentLobby(params.socketId, params.userProfile.id);
    }

    const COLORS = ['blue', 'yellow', 'emerald', 'purple', 'orange', 'pink', 'cyan'];
    const SYMBOLS = ['O', '△', '□', '☆', '◇', '♣', '♠'];
    const usedColors = new Set(lobby.players.map((p) => p.color));
    const usedSymbols = new Set(lobby.players.map((p) => p.symbol));
    const nextColor = COLORS.find((c) => !usedColors.has(c)) || 'blue';
    const nextSymbol = SYMBOLS.find((s) => !usedSymbols.has(s)) || 'O';

    const currentHost = lobby.players.find((p) => p.id === lobby.hostId);
    const shouldClaimTvHost = Boolean(
      lobby.isTvMode && (!currentHost || currentHost.isTvScreen)
    );
    if (shouldClaimTvHost && currentHost) {
      currentHost.isHost = false;
    }

    const newPlayer: Player = {
      id: params.userProfile.id,
      socketId: params.socketId,
      name: params.userProfile.name,
      avatar: params.userProfile.avatar,
      isReady: shouldClaimTvHost,
      isHost: shouldClaimTvHost,
      connected: true,
      connectionState: 'connected',
      eliminated: false,
      sessionId: params.sessionId,
      color: nextColor,
      symbol: nextSymbol,
    };

    if (shouldClaimTvHost) {
      lobby.hostId = newPlayer.id;
    }

    lobby.players.push(newPlayer);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    lobby.expiresAt = Date.now() + this.lobbyExpireMs;

    this.playerToLobbyId.set(newPlayer.id, lobby.id);
    this.socketToPlayer.set(params.socketId, { lobbyId: lobby.id, playerId: newPlayer.id });

    let reconnectToken: string | undefined;
    if (params.sessionId) {
      this.sessionManager.setLobbyBinding(params.sessionId, lobby.id, lobby.code);
      this.sessionManager.bindSocket(params.sessionId, params.socketId);
      reconnectToken = this.sessionManager.rotateReconnectToken(params.sessionId) ?? undefined;
    }

    this.persistSnapshot();
    return { success: true, lobby, reconnectToken };
  }

  private resolveActionTarget(
    target:
      | string
      | { lobbyId: string; playerId: string; actionId?: string; expectedVersion?: number }
  ): { lobbyId: string; playerId: string; actionId?: string; expectedVersion?: number } | null {
    if (typeof target === 'string') {
      const info = this.socketToPlayer.get(target);
      if (!info) return null;
      return { lobbyId: info.lobbyId, playerId: info.playerId };
    }
    return target;
  }

  public toggleReady(
    socketIdOrParams:
      | string
      | { lobbyId: string; playerId: string; actionId?: string; expectedVersion?: number }
  ): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const resolved = this.resolveActionTarget(socketIdOrParams);
    if (!resolved) return { success: false, error: 'Nicht in einer Lobby.' };
    const { lobbyId, playerId, actionId, expectedVersion } = resolved;

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Bereit-Status kann im laufenden Spiel nicht geändert werden.' };
    }

    if (actionId && this.isDuplicateAction(lobby, actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (expectedVersion !== undefined && expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Zustand wurde zwischenzeitlich geändert.' };
    }

    const player = lobby.players.find((p) => p.id === playerId);
    if (!player) return { success: false, error: 'Spieler nicht in Lobby.' };
    if (player.connectionState === 'offline') {
      return { success: false, error: 'Abgelaufene Spieler können keinen Status ändern.' };
    }

    player.isReady = !player.isReady;
    this.recordActionId(lobby, actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();
    return { success: true, lobby };
  }

  private isAuthorizedLobbyController(lobby: Lobby, playerId: string): boolean {
    if (lobby.hostId !== playerId) return false;
    const controller = lobby.players.find((p) => p.id === playerId);
    if (!controller) return false;
    if (lobby.isTvMode && controller.isTvScreen) {
      // TV-Screen darf nur noch steuern, solange noch kein Smartphone verbunden ist
      const hasHumanSmartphone = lobby.players.some(
        (p) => !p.isTvScreen && !p.isBot && p.connectionState !== 'offline'
      );
      return !hasHumanSmartphone;
    }
    return true;
  }

  public updateSettings(
    socketIdOrParams:
      | string
      | {
          lobbyId: string;
          playerId: string;
          settings: Record<string, any>;
          actionId?: string;
          expectedVersion?: number;
        },
    explicitSettings?: Record<string, any>
  ): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const resolved = this.resolveActionTarget(socketIdOrParams);
    if (!resolved) return { success: false, error: 'Nicht in einer Lobby.' };
    const settings =
      typeof socketIdOrParams === 'string'
        ? explicitSettings ?? {}
        : socketIdOrParams.settings;
    const { lobbyId, playerId, actionId, expectedVersion } = resolved;

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, playerId)) {
      return {
        success: false,
        error: lobby.isTvMode
          ? 'In einer TV-Lobby darf nur der TV-Screen Einstellungen ändern.'
          : 'Nur der aktuelle Host darf Einstellungen ändern.',
      };
    }
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Einstellungen können während des Spiels nicht geändert werden.' };
    }

    if (actionId && this.isDuplicateAction(lobby, actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (expectedVersion !== undefined && expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand ist nicht mehr aktuell.' };
    }

    lobby.settings = {
      ...(lobby.settings || getDefaultSettings(lobby.gameId)),
      ...settings,
    };

    this.recordActionId(lobby, actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();
    return { success: true, lobby };
  }

  public switchLobbyMode(params: {
    lobbyId: string;
    playerId: string;
    isTvMode: boolean;
    actionId?: string;
    expectedVersion?: number;
  }): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (lobby.hostId !== params.playerId) {
      return { success: false, error: 'Nur der aktuelle Host darf den Modus wechseln.' };
    }
    if (lobby.status !== 'waiting') {
      return { success: false, error: 'Moduswechsel ist nur vor Spielstart möglich.' };
    }

    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    const otherGuests = lobby.players.filter(
      (p) => !p.isTvScreen && p.id !== params.playerId && p.connectionState !== 'offline'
    );
    if (otherGuests.length > 0) {
      return {
        success: false,
        error: 'Moduswechsel nur möglich, solange keine weiteren Mitspieler beigetreten sind.',
      };
    }

    const hostPlayer = lobby.players.find((p) => p.id === params.playerId);
    if (!hostPlayer) return { success: false, error: 'Host-Spieler nicht in Lobby.' };

    lobby.isTvMode = params.isTvMode;
    hostPlayer.isTvScreen = params.isTvMode;
    hostPlayer.isReady = params.isTvMode;

    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby };
  }

  public switchLobbyGame(params: {
    lobbyId: string;
    playerId: string;
    gameId: string;
    actionId?: string;
    expectedVersion?: number;
  }): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return {
        success: false,
        error: lobby.isTvMode
          ? 'In einer TV-Lobby darf nur der TV-Screen das Spiel wechseln.'
          : 'Nur der aktuelle Host darf das Spiel wechseln.',
      };
    }
    if (lobby.status !== 'waiting') {
      return { success: false, error: 'Spielwechsel ist nur vor Spielstart möglich.' };
    }
    if (lobby.isSimulated) {
      return { success: false, error: 'In einer Simulation kann das Spiel nicht gewechselt werden.' };
    }

    const game = gameRegistry.get(params.gameId);
    if (!game) {
      return { success: false, error: `Spiel "${params.gameId}" nicht gefunden.` };
    }

    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    if (lobby.gameId === params.gameId) {
      return { success: true, duplicate: true, lobby };
    }

    const activeGuests = lobby.players.filter(
      (p) => !p.isTvScreen && p.connectionState !== 'offline'
    );
    if (activeGuests.length > game.maxPlayers) {
      return {
        success: false,
        error: `Dieses Spiel unterstützt maximal ${game.maxPlayers} Spieler.`,
      };
    }

    lobby.gameId = params.gameId;
    lobby.minPlayers = game.minPlayers;
    lobby.maxPlayers = game.maxPlayers;
    lobby.settings = getDefaultSettings(params.gameId);

    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby };
  }

  /**
   * Schaltet die Sichtbarkeit einer Lobby zwischen privat und öffentlich um.
   */
  public setLobbyVisibility(params: {
    lobbyId: string;
    playerId: string;
    isPrivate: boolean;
    actionId?: string;
    expectedVersion?: number;
  }): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return {
        success: false,
        error: lobby.isTvMode
          ? 'In einer TV-Lobby darf nur der TV-Screen die Sichtbarkeit ändern.'
          : 'Nur der aktuelle Host darf die Sichtbarkeit ändern.',
      };
    }
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return {
        success: false,
        error: 'Sichtbarkeit kann während des Spiels nicht geändert werden.',
      };
    }
    if (lobby.isSimulated) {
      return {
        success: false,
        error: 'In einer Simulation kann die Sichtbarkeit nicht geändert werden.',
      };
    }

    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    if (lobby.isPrivate === params.isPrivate) {
      this.recordActionId(lobby, params.actionId);
      return { success: true, duplicate: true, lobby };
    }

    lobby.isPrivate = params.isPrivate;
    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby };
  }

  /**
   * Überträgt die Host-Rolle explizit an einen aktiven, verbundenen menschlichen Mitspieler.
   */
  public transferHost(params: {
    lobbyId: string;
    playerId: string;
    targetPlayerId: string;
    actionId?: string;
    expectedVersion?: number;
  }): {
    success: boolean;
    lobby?: Lobby;
    duplicate?: boolean;
    previousHostId?: string;
    newHost?: Player;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (lobby.isSimulated) {
      return { success: false, error: 'In einer Simulation kann der Host nicht übertragen werden.' };
    }
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Host-Übergabe ist während des Spiels nicht möglich.' };
    }
    if (lobby.hostId !== params.playerId) {
      return { success: false, error: 'Nur der aktuelle Host darf die Host-Rolle übertragen.' };
    }

    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    const target = lobby.players.find((p) => p.id === params.targetPlayerId);
    if (
      !target ||
      target.isTvScreen ||
      target.isBot ||
      target.id.startsWith('bot-') ||
      !target.connected ||
      target.connectionState !== 'connected' ||
      target.eliminated ||
      target.id === params.playerId
    ) {
      return {
        success: false,
        error: 'Zielspieler ist kein aktiver, verbundener Mitspieler.',
      };
    }

    const previousHostId = lobby.hostId;
    for (const p of lobby.players) {
      p.isHost = p.id === target.id;
    }
    lobby.hostId = target.id;
    lobby.hostDisconnectDeadline = undefined;
    this.clearHostTransferTimer(lobby.id);

    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby, previousHostId, newHost: target };
  }

  /**
   * Schließt eine Lobby explizit durch den Host / TV-Controller und entfernt alle Indizes.
   */
  public closeLobbyByHost(params: {
    lobbyId: string;
    playerId: string;
    actionId?: string;
    expectedVersion?: number;
  }): {
    success: boolean;
    lobbyId?: string;
    code?: string;
    affectedSocketIds?: string[];
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return { success: false, error: 'Nur der Host darf die Lobby schließen.' };
    }
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobbyId: lobby.id, code: lobby.code };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    const affectedSocketIds: string[] = [];
    for (const p of lobby.players) {
      if (p.socketId) affectedSocketIds.push(p.socketId);
      if (p.sessionId) {
        this.sessionManager.setLobbyBinding(p.sessionId, undefined, undefined);
      }
    }

    this.archiveCompletedGameIfNeeded(lobby);
    lobby.status = 'closed';
    this.clearHostTransferTimer(lobby.id);
    this.removeLobbyIndexes(lobby);
    this.persistSnapshot();

    return {
      success: true,
      lobbyId: lobby.id,
      code: lobby.code,
      affectedSocketIds,
    };
  }

  /**
   * Entfernt einen Spieler (oder Bot) explizit durch den Host / TV-Controller.
   */
  public kickPlayer(params: {
    lobbyId: string;
    playerId: string;
    targetPlayerId: string;
    actionId?: string;
    expectedVersion?: number;
  }): {
    success: boolean;
    lobby?: Lobby;
    kickedPlayer?: Player;
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return { success: false, error: 'Nur der Host darf Teilnehmer entfernen.' };
    }
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }
    if (params.targetPlayerId === params.playerId) {
      return { success: false, error: 'Du kannst dich nicht selbst entfernen.' };
    }

    const target = lobby.players.find((p) => p.id === params.targetPlayerId);
    if (!target) {
      return { success: false, error: 'Teilnehmer nicht gefunden.' };
    }
    if (target.isTvScreen) {
      return { success: false, error: 'Der TV-Screen kann nicht entfernt werden.' };
    }

    this.clearReconnectTimer(lobby.id, target.id);
    this.playerToLobbyId.delete(target.id);
    if (target.socketId) {
      this.socketToPlayer.delete(target.socketId);
    }
    if (target.sessionId) {
      this.sessionManager.setLobbyBinding(target.sessionId, undefined, undefined);
      if (target.socketId) {
        this.sessionManager.clearSocket(target.sessionId, target.socketId);
      }
    }

    lobby.players = lobby.players.filter((p) => p.id !== target.id);

    if ((lobby.status === 'in_progress' || lobby.status === 'paused') && lobby.gameState) {
      const remainingActive = lobby.players.filter(
        (p) => !p.isTvScreen && !p.eliminated && p.connectionState !== 'offline'
      );
      const game = gameRegistry.get(lobby.gameId);
      if (game?.onPlayerLeave) {
        const nextGameState = game.onPlayerLeave(lobby.gameState, target.id, remainingActive);
        lobby.gameState = nextGameState;
        if (nextGameState.status === 'won' || nextGameState.status === 'draw') {
          lobby.status = 'finished';
          this.archiveCompletedGameIfNeeded(lobby);
        }
      }
    }

    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby, kickedPlayer: target };
  }

  /**
   * Fügt der Lobby einen Bot hinzu (direkt im Wartebereich ohne separaten Simulations-Umweg).
   */
  public addBot(params: {
    lobbyId: string;
    playerId: string;
    actionId?: string;
  }): {
    success: boolean;
    lobby?: Lobby;
    bot?: Player;
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return { success: false, error: 'Nur der Host darf Bots hinzufügen.' };
    }
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Bots können nur vor dem Spielstart hinzugefügt werden.' };
    }
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }

    const activeParticipantCount = lobby.players.filter(
      (p) => !p.isTvScreen && p.connectionState !== 'offline'
    ).length;
    if (activeParticipantCount >= lobby.maxPlayers) {
      return { success: false, error: `Maximal ${lobby.maxPlayers} Teilnehmer erlaubt.` };
    }

    const usedNames = new Set(lobby.players.map((p) => p.name));
    const existingBotCount = lobby.players.filter((p) => p.isBot).length;
    const preset =
      SIMULATION_BOT_PRESETS.find((b) => !usedNames.has(b.name)) ??
      SIMULATION_BOT_PRESETS[existingBotCount % SIMULATION_BOT_PRESETS.length];
    const botName = usedNames.has(preset.name)
      ? `${preset.name} ${existingBotCount + 1}`
      : preset.name;

    const bot: Player = {
      id: `bot-${crypto.randomUUID().slice(0, 8)}`,
      socketId: '',
      name: botName,
      avatar: { ...preset.avatar },
      isReady: true,
      isHost: false,
      connected: true,
      connectionState: 'connected',
      color: preset.color,
      isBot: true,
    };

    lobby.players.push(bot);
    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby, bot };
  }

  /**
   * Entfernt einen Bot (oder den zuletzt hinzugefügten Bot) aus der Lobby.
   */
  public removeBot(params: {
    lobbyId: string;
    playerId: string;
    botId?: string;
    actionId?: string;
  }): {
    success: boolean;
    lobby?: Lobby;
    removedBotId?: string;
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return { success: false, error: 'Nur der Host darf Bots entfernen.' };
    }
    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Bots können nur im Wartebereich entfernt werden.' };
    }
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }

    const bots = lobby.players.filter((p) => p.isBot || p.id.startsWith('bot-'));
    const targetBot = params.botId
      ? bots.find((b) => b.id === params.botId)
      : bots[bots.length - 1];

    if (!targetBot) {
      return { success: false, error: 'Kein Bot zum Entfernen vorhanden.' };
    }

    lobby.players = lobby.players.filter((p) => p.id !== targetBot.id);
    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby, removedBotId: targetBot.id };
  }

  /**
   * Setzt eine beendete oder pausierte Runde zurück in den Wartebereich, ohne dass Spieler neu beitreten müssen.
   */
  public returnToLobby(params: {
    lobbyId: string;
    playerId: string;
    actionId?: string;
  }): {
    success: boolean;
    lobby?: Lobby;
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, params.playerId)) {
      return { success: false, error: 'Nur der Host darf zur Lobby zurückkehren.' };
    }
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }

    lobby.status = 'waiting';
    lobby.gameState = null;
    lobby.pausedAt = undefined;
    lobby.pausedReason = undefined;
    for (const p of lobby.players) {
      p.eliminated = false;
      p.isReady = Boolean(p.isHost || p.isBot);
    }

    this.recordActionId(lobby, params.actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby };
  }

  /**
   * Einheitliches Host-Update für Spielwechsel, Sichtbarkeit, TV-Modus und Spieloptionen.
   */
  public updateLobby(params: {
    lobbyId: string;
    playerId: string;
    gameId?: string;
    isPrivate?: boolean;
    isTvMode?: boolean;
    settings?: Record<string, any>;
    actionId?: string;
    expectedVersion?: number;
  }): {
    success: boolean;
    lobby?: Lobby;
    duplicate?: boolean;
    error?: string;
  } {
    const lobby = this.lobbies.get(params.lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (params.actionId && this.isDuplicateAction(lobby, params.actionId)) {
      return { success: true, duplicate: true, lobby };
    }
    if (params.expectedVersion !== undefined && params.expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Aktion: Lobby-Zustand hat sich geändert.' };
    }

    let latestLobby = lobby;
    if (params.gameId !== undefined && params.gameId !== latestLobby.gameId) {
      const res = this.switchLobbyGame({
        lobbyId: params.lobbyId,
        playerId: params.playerId,
        gameId: params.gameId,
      });
      if (!res.success || !res.lobby) return res;
      latestLobby = res.lobby;
    }
    if (params.isPrivate !== undefined && params.isPrivate !== latestLobby.isPrivate) {
      const res = this.setLobbyVisibility({
        lobbyId: params.lobbyId,
        playerId: params.playerId,
        isPrivate: params.isPrivate,
      });
      if (!res.success || !res.lobby) return res;
      latestLobby = res.lobby;
    }
    if (params.isTvMode !== undefined && params.isTvMode !== latestLobby.isTvMode) {
      const res = this.switchLobbyMode({
        lobbyId: params.lobbyId,
        playerId: params.playerId,
        isTvMode: params.isTvMode,
      });
      if (!res.success || !res.lobby) return res;
      latestLobby = res.lobby;
    }
    if (params.settings !== undefined) {
      const res = this.updateSettings({
        lobbyId: params.lobbyId,
        playerId: params.playerId,
        settings: params.settings,
      });
      if (!res.success || !res.lobby) return res;
      latestLobby = res.lobby;
    }

    this.recordActionId(latestLobby, params.actionId);
    return { success: true, lobby: latestLobby };
  }

  public startGame(
    socketIdOrParams:
      | string
      | { lobbyId: string; playerId: string; actionId?: string; expectedVersion?: number }
  ): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const resolved = this.resolveActionTarget(socketIdOrParams);
    if (!resolved) return { success: false, error: 'Nicht in einer Lobby.' };
    const { lobbyId, playerId, actionId, expectedVersion } = resolved;

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (!this.isAuthorizedLobbyController(lobby, playerId)) {
      return {
        success: false,
        error: lobby.isTvMode
          ? 'In einer TV-Lobby darf nur der TV-Screen das Spiel starten.'
          : 'Nur der Host darf das Spiel starten.',
      };
    }

    if (actionId && this.isDuplicateAction(lobby, actionId)) {
      return { success: true, duplicate: true, lobby };
    }

    if (lobby.status !== 'waiting' && lobby.status !== 'finished') {
      return { success: false, error: 'Spiel läuft bereits oder befindet sich in einer Übergangsphase.' };
    }

    if (expectedVersion !== undefined && expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Start-Aktion: Bitte aktualisiere zuerst die Lobby.' };
    }

    const activePlayers = lobby.players.filter(
      (p) => !p.isTvScreen && p.connectionState === 'connected' && p.connected
    );
    if (activePlayers.length < lobby.minPlayers) {
      return {
        success: false,
        error: `Mindestens ${lobby.minPlayers} verbundene Spieler erforderlich.`,
      };
    }

    // Couch-Schnellstart: Host darf jederzeit starten, sobald minPlayers erreicht ist; aktive Teilnehmer werden als bereit markiert
    for (const p of activePlayers) {
      p.isReady = true;
    }

    const game = gameRegistry.get(lobby.gameId);
    if (!game) {
      return { success: false, error: 'Spielmodul nicht gefunden.' };
    }

    // Übergang: waiting -> starting -> in_progress
    lobby.status = 'starting';
    const starter = activePlayers[0];

    for (const p of lobby.players) {
      if (p.connectionState === 'connected' && p.connected) {
        p.eliminated = false;
      }
    }

    lobby.gameState = game.initGameState(activePlayers, starter.id, lobby.settings);
    lobby.status = 'in_progress';
    lobby.pausedAt = undefined;
    lobby.pausedReason = undefined;
    lobby.rematchVotes = [];
    this.recordActionId(lobby, actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    lobby.expiresAt = Date.now() + this.lobbyExpireMs;

    this.persistSnapshot();
    return { success: true, lobby };
  }

  public makeMove(
    socketIdOrParams:
      | string
      | {
          lobbyId: string;
          playerId: string;
          move: any;
          actionId?: string;
          expectedVersion?: number;
        },
    explicitMove?: any
  ): { success: boolean; lobby?: Lobby; duplicate?: boolean; error?: string } {
    const resolved = this.resolveActionTarget(socketIdOrParams);
    if (!resolved) return { success: false, error: 'Nicht in einer Lobby.' };
    const move =
      typeof socketIdOrParams === 'string' ? explicitMove : socketIdOrParams.move;
    const { lobbyId, playerId, actionId, expectedVersion } = resolved;

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby || !lobby.gameState) {
      return { success: false, error: 'Kein aktives Spiel gefunden.' };
    }

    if (actionId && this.isDuplicateAction(lobby, actionId)) {
      return { success: true, duplicate: true, lobby };
    }

    if (lobby.status === 'paused') {
      return {
        success: false,
        error: 'Spiel ist pausiert, während auf eine Wiederverbindung gewartet wird.',
      };
    }

    if (lobby.status !== 'in_progress') {
      return { success: false, error: 'Das Spiel läuft aktuell nicht.' };
    }

    if (lobby.gameState.status !== 'playing') {
      return { success: false, error: 'Das Spiel ist bereits beendet.' };
    }

    const player = lobby.players.find((p) => p.id === playerId);
    if (!player || player.connectionState === 'offline' || player.eliminated) {
      return { success: false, error: 'Spieler ist in diesem Spiel nicht aktiv.' };
    }

    const isSimultaneousPartyGame =
      lobby.gameId === 'draw-and-guess' ||
      lobby.gameId === 'stadt-land-fluss' ||
      lobby.gameId === 'roulette';
    const isPokerSimultaneousAction =
      lobby.gameId === 'texas-holdem' &&
      (move?.type === 'next_round' || move?.type === 'time_up');
    const isStructuralOrTurnAction =
      (!isSimultaneousPartyGame && !isPokerSimultaneousAction) ||
      (lobby.gameId === 'draw-and-guess' &&
        (move?.type === 'set_word' ||
          move?.type === 'next_round' ||
          move?.type === 'time_up' ||
          move?.type === 'clear' ||
          move?.type === 'undo'));

    if (
      expectedVersion !== undefined &&
      isStructuralOrTurnAction &&
      expectedVersion !== lobby.stateVersion
    ) {
      return {
        success: false,
        error: 'Veraltete Aktion: Der Spielzustand hat sich bereits weiterentwickelt.',
      };
    }

    const game = gameRegistry.get(lobby.gameId);
    if (!game) return { success: false, error: 'Spielmodul nicht gefunden.' };

    if (
      lobby.isTvMode &&
      (move?.type === 'zombie_finish' || move?.type === 'goldminer_finish') &&
      !player.isTvScreen
    ) {
      return {
        success: false,
        error: 'Nur der TV-Screen darf das Match beenden.',
      };
    }

    const activePlayers = lobby.players.filter(
      (p) => !p.isTvScreen && !p.eliminated && p.connectionState !== 'offline'
    );

    const prevGameState = lobby.gameState;
    const result = game.validateAndApplyMove({
      state: lobby.gameState,
      players: activePlayers,
      playerId,
      move,
    });

    if (!result.valid) {
      return { success: false, error: result.error || 'Ungültiger Spielzug.' };
    }

    const nextState = result.state;
    lobby.gameState = nextState;
    this.recordActionId(lobby, actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();

    if (nextState.status === 'won' || nextState.status === 'draw') {
      lobby.status = 'finished';
      this.archiveCompletedGameIfNeeded(lobby);
    }

    const shouldPersistMilestone =
      lobby.status === 'finished' ||
      (!isSimultaneousPartyGame) ||
      nextState.round !== prevGameState.round ||
      nextState.handNumber !== prevGameState.handNumber ||
      nextState.roundStatus !== prevGameState.roundStatus ||
      nextState.phase !== prevGameState.phase ||
      nextState.correctGuesserIds?.length !== prevGameState.correctGuesserIds?.length ||
      nextState.submittedPlayerIds?.length !== prevGameState.submittedPlayerIds?.length ||
      nextState.lockedPlayerIds?.length !== prevGameState.lockedPlayerIds?.length;

    if (shouldPersistMilestone) {
      this.persistSnapshot();
    }

    return { success: true, lobby };
  }

  public requestRematch(
    socketIdOrParams:
      | string
      | { lobbyId: string; playerId: string; actionId?: string; expectedVersion?: number }
  ): { success: boolean; lobby?: Lobby; restarted?: boolean; duplicate?: boolean; error?: string } {
    const resolved = this.resolveActionTarget(socketIdOrParams);
    if (!resolved) return { success: false, error: 'Nicht in einer Lobby.' };
    const { lobbyId, playerId, actionId, expectedVersion } = resolved;

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) return { success: false, error: 'Lobby nicht gefunden.' };
    if (lobby.status !== 'finished') {
      return { success: false, error: 'Spiel ist noch nicht beendet.' };
    }

    if (actionId && this.isDuplicateAction(lobby, actionId)) {
      return { success: true, duplicate: true, restarted: false, lobby };
    }
    if (expectedVersion !== undefined && expectedVersion !== lobby.stateVersion) {
      return { success: false, error: 'Veraltete Rematch-Anfrage.' };
    }

    const activePlayers = lobby.players.filter(
      (p) => !p.isTvScreen && p.connectionState === 'connected' && p.connected
    );
    const requester = lobby.players.find((p) => p.id === playerId);
    const isTvHostSim = Boolean(lobby.isSimulated && lobby.isTvMode && requester?.isTvScreen);

    if (!activePlayers.some((p) => p.id === playerId) && !isTvHostSim) {
      return { success: false, error: 'Nicht berechtigt für Rematch.' };
    }

    if (!isTvHostSim && !lobby.rematchVotes.includes(playerId)) {
      lobby.rematchVotes.push(playerId);
    }

    if (lobby.isSimulated) {
      for (const p of activePlayers) {
        if (p.isBot && !lobby.rematchVotes.includes(p.id)) {
          lobby.rematchVotes.push(p.id);
        }
      }
    }

    const requiredVotes = lobby.isSimulated ? activePlayers.length : Math.min(2, activePlayers.length);
    let restarted = false;

    if (lobby.rematchVotes.length >= requiredVotes && activePlayers.length >= lobby.minPlayers) {
      const game = gameRegistry.get(lobby.gameId);
      if (game) {
        lobby.status = 'starting';
        const starterIndex = Math.floor(Math.random() * activePlayers.length);
        for (const p of lobby.players) {
          if (p.connectionState === 'connected' && p.connected) {
            p.eliminated = false;
          }
        }
        lobby.gameState = game.initGameState(
          activePlayers,
          activePlayers[starterIndex].id,
          lobby.settings
        );
        lobby.status = 'in_progress';
        lobby.pausedAt = undefined;
        lobby.pausedReason = undefined;
        lobby.rematchVotes = [];
        restarted = true;
      }
    }

    this.recordActionId(lobby, actionId);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { success: true, lobby, restarted };
  }

  public updatePlayerProfile(
    socketId: string,
    userProfile: { id: string; name: string; avatar: any }
  ): { lobby?: Lobby; player?: Player; error?: string } {
    const info = this.socketToPlayer.get(socketId);
    if (!info) return { error: 'Nicht in einer Lobby.' };

    const lobby = this.lobbies.get(info.lobbyId);
    if (!lobby) return { error: 'Lobby nicht gefunden.' };

    if (userProfile.id !== info.playerId) {
      return { error: 'Benutzer-ID kann nicht auf einen anderen Spieler geändert werden.' };
    }

    const player = lobby.players.find((p) => p.id === info.playerId);
    if (!player) return { error: 'Spieler nicht in Lobby.' };

    player.name = userProfile.name;
    player.avatar = userProfile.avatar;
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return { lobby, player };
  }

  /**
   * Synchronisiert Name und Avatar eines Spielers in einer eventuell aktiven Lobby (z. B. nach Account-Update via HTTP).
   */
  public syncPlayerProfileByPlayerId(
    playerId: string,
    profile: { name: string; avatar: Record<string, any> }
  ): Lobby | undefined {
    const lobby = this.getLobbyByPlayerId(playerId);
    if (!lobby) return undefined;
    const player = lobby.players.find((p) => p.id === playerId);
    if (!player) return undefined;

    player.name = profile.name;
    player.avatar = profile.avatar;
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();
    this.callbacks.onLobbyUpdated?.(lobby);
    return lobby;
  }

  /**
   * Überträgt eine aktive Lobby-Bindung bei Session-Rotation (z. B. Gast-zu-Account-Upgrade oder Passwortwechsel).
   */
  public transferSessionToNewSession(
    oldSessionId: string,
    newSessionId: string,
    playerId: string,
    profile?: { name: string; avatar: Record<string, any> }
  ): void {
    const oldSession = this.sessionManager.getRawRecord(oldSessionId);
    const lobby =
      (oldSession?.lobbyId ? this.lobbies.get(oldSession.lobbyId) : undefined) ??
      this.getLobbyByPlayerId(playerId);

    if (lobby) {
      const player = lobby.players.find((p) => p.id === playerId);
      if (player) {
        player.sessionId = newSessionId;
        if (profile) {
          player.name = profile.name;
          player.avatar = profile.avatar;
        }
        this.sessionManager.setLobbyBinding(newSessionId, lobby.id, lobby.code);
        lobby.stateVersion += 1;
        lobby.lastActivityAt = Date.now();
        this.callbacks.onLobbyUpdated?.(lobby);
      }
    }
    this.persistSnapshot();
  }

  public saveSessionsSnapshot(): void {
    this.persistSnapshot();
  }

  /**
   * Widerruft alle Sessions eines Spielers und benachrichtigt betroffene aktive Sockets sofort.
   */
  public revokeSessionsForPlayer(
    playerId: string,
    reason = 'revoked',
    exceptSessionId?: string
  ): number {
    const socketIds = new Set(
      this.sessionManager.getActiveSocketIdsByPlayerId(playerId, exceptSessionId)
    );
    if (!exceptSessionId) {
      for (const [sockId, mapping] of this.socketToPlayer.entries()) {
        if (mapping.playerId === playerId) {
          socketIds.add(sockId);
        }
      }
    }
    const revokedCount = this.sessionManager.revokeSessionsByPlayerId(
      playerId,
      reason,
      exceptSessionId
    );
    if (socketIds.size > 0) {
      this.callbacks.onSessionsRevoked?.(Array.from(socketIds), reason);
    }
    return revokedCount;
  }

  /**
   * Entfernt alle Socket-Mappings eines gelöschten Kontos und verlässt eine laufende Lobby sauber.
   */
  public purgeDeletedPlayer(playerId: string): void {
    this.stateStore.markPlayerDeleted?.(playerId);
    const matchingSockets: string[] = [];
    for (const [sockId, mapping] of this.socketToPlayer.entries()) {
      if (mapping.playerId === playerId) {
        matchingSockets.push(sockId);
      }
    }
    const lobby = this.getLobbyByPlayerId(playerId);
    if (lobby) {
      const player = lobby.players.find((p) => p.id === playerId);
      if (player?.socketId) {
        matchingSockets.push(player.socketId);
      }
    }
    this.revokeSessionsForPlayer(playerId, 'account_deleted');
    this.leaveCurrentLobby(matchingSockets[0] || '', playerId);
    const updatedLobby = lobby ? this.lobbies.get(lobby.id) : undefined;
    if (updatedLobby) {
      const residualPlayer = updatedLobby.players.find((p) => p.id === playerId);
      if (residualPlayer) {
        residualPlayer.name = 'Gelöschter Spieler';
        residualPlayer.avatar = {};
        residualPlayer.sessionId = undefined;
        residualPlayer.socketId = '';
      }
    }
    for (const sockId of matchingSockets) {
      this.socketToPlayer.delete(sockId);
    }
    this.persistSnapshot();
  }

  public leaveCurrentLobby(
    socketId: string,
    explicitPlayerId?: string
  ): {
    lobbyId?: string;
    lobby?: Lobby;
    deleted?: boolean;
    wasHost?: boolean;
    leftLobby?: Lobby;
    lobbyDeleted?: boolean;
    leavingPlayerId?: string;
    newHost?: Player;
    previousHostId?: string;
  } {
    const info = socketId ? this.socketToPlayer.get(socketId) : undefined;
    const playerId = info?.playerId ?? explicitPlayerId;
    const lobbyId = info?.lobbyId ?? (playerId ? this.playerToLobbyId.get(playerId) : undefined);

    if (socketId) {
      this.socketToPlayer.delete(socketId);
    }

    if (!lobbyId || !playerId) {
      return {};
    }

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby) {
      this.playerToLobbyId.delete(playerId);
      return {};
    }

    const leavingPlayer = lobby.players.find((p) => p.id === playerId);
    this.clearReconnectTimer(lobby.id, playerId);

    if (leavingPlayer?.sessionId) {
      this.sessionManager.setLobbyBinding(leavingPlayer.sessionId, undefined, undefined);
      this.sessionManager.clearSocket(leavingPlayer.sessionId, socketId);
    }

    this.playerToLobbyId.delete(playerId);

    if ((lobby.status === 'in_progress' || lobby.status === 'paused') && lobby.gameState) {
      if (leavingPlayer) {
        leavingPlayer.connected = false;
        leavingPlayer.connectionState = 'offline';
        leavingPlayer.eliminated = true;
        leavingPlayer.reconnectDeadline = undefined;
      }
      const remainingActive = lobby.players.filter(
        (p) => !p.isTvScreen && !p.eliminated && p.connectionState !== 'offline'
      );
      const game = gameRegistry.get(lobby.gameId);
      if (game?.onPlayerLeave) {
        const nextGameState = game.onPlayerLeave(lobby.gameState, playerId, remainingActive);
        lobby.gameState = nextGameState;
        if (nextGameState.status === 'won' || nextGameState.status === 'draw') {
          lobby.status = 'finished';
          this.archiveCompletedGameIfNeeded(lobby);
        }
      }
    } else {
      lobby.players = lobby.players.filter((p) => p.id !== playerId);
    }

    const remainingJoinable = lobby.players.filter(
      (p) => !p.isBot && p.connectionState !== 'offline'
    );
    if (remainingJoinable.length === 0) {
      this.archiveCompletedGameIfNeeded(lobby);
      lobby.status = 'expired';
      this.clearHostTransferTimer(lobby.id);
      this.removeLobbyIndexes(lobby);
      this.persistSnapshot();
      this.callbacks.onLobbyExpired?.(sanitizeLobbyForClient(lobby));
      return {
        lobbyId: lobby.id,
        lobby,
        deleted: true,
        wasHost: lobby.hostId === playerId,
        leftLobby: lobby,
        lobbyDeleted: true,
        leavingPlayerId: playerId,
      };
    }

    let newHost: Player | undefined;
    let previousHostId: string | undefined;

    if (lobby.hostId === playerId) {
      this.clearHostTransferTimer(lobby.id);
      previousHostId = playerId;
      newHost = this.selectNextHost(lobby);
      if (newHost) {
        for (const p of lobby.players) {
          p.isHost = p.id === newHost.id;
        }
        lobby.hostId = newHost.id;
        lobby.hostDisconnectDeadline = undefined;
      }
    }

    this.maybeResumePausedLobby(lobby);
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    return {
      lobbyId: lobby.id,
      lobby,
      deleted: false,
      wasHost: Boolean(previousHostId),
      leftLobby: lobby,
      lobbyDeleted: false,
      leavingPlayerId: playerId,
      newHost,
      previousHostId,
    };
  }

  public handleDisconnect(socketId: string): {
    lobbyId?: string;
    lobby?: Lobby;
    player?: Player;
    ignoredStaleSocket?: boolean;
  } {
    if (this.supersededSocketIds.delete(socketId)) {
      this.socketToPlayer.delete(socketId);
      return { ignoredStaleSocket: true };
    }

    const info = this.socketToPlayer.get(socketId);
    if (!info) return {};

    this.socketToPlayer.delete(socketId);

    const lobby = this.lobbies.get(info.lobbyId);
    if (!lobby) return {};

    const player = lobby.players.find((p) => p.id === info.playerId);
    if (!player) return {};

    // Wichtig: Veraltetes Disconnect-Event ignorieren, wenn sich der Spieler bereits mit neuem Socket verbunden hat
    if (player.socketId && player.socketId !== socketId) {
      return { ignoredStaleSocket: true };
    }

    if (player.sessionId) {
      this.sessionManager.clearSocket(player.sessionId, socketId);
    }

    const now = Date.now();
    player.connected = false;
    player.connectionState = 'disconnected';
    player.disconnectedAt = now;
    player.reconnectDeadline = now + this.reconnectGraceMs;

    // Host nicht sofort löschen, sondern nach Host-Ausfall-Frist geordnet übergeben
    if (player.isHost) {
      lobby.hostDisconnectDeadline = now + this.hostTransferGraceMs;
      this.scheduleHostTransferTimer(lobby.id);
    }

    // Laufendes Spiel pausieren, wenn temporär zu wenige verbundene Spieler übrig sind
    if (lobby.status === 'in_progress') {
      const connectedActivePlayers = lobby.players.filter(
        (p) => !p.isTvScreen && !p.eliminated && p.connected && p.connectionState === 'connected'
      );
      if (connectedActivePlayers.length < lobby.minPlayers) {
        lobby.status = 'paused';
        lobby.pausedAt = now;
        lobby.pausedReason = `Verbindung zu ${player.name} unterbrochen`;
      }
    }

    this.scheduleReconnectTimer(lobby.id, player.id, this.reconnectGraceMs);

    lobby.stateVersion += 1;
    lobby.lastActivityAt = now;
    this.persistSnapshot();

    return { lobbyId: lobby.id, lobby, player };
  }

  public expireDisconnectedPlayer(lobbyId: string, playerId: string): {
    expired: boolean;
    lobby?: Lobby;
    player?: Player;
  } {
    this.clearReconnectTimer(lobbyId, playerId);

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby || lobby.status === 'expired') {
      return { expired: false };
    }

    const player = lobby.players.find((p) => p.id === playerId);
    if (!player || player.connected || player.connectionState === 'connected') {
      return { expired: false };
    }

    if (player.connectionState === 'offline') {
      return { expired: false };
    }

    const now = Date.now();
    player.connected = false;
    player.connectionState = 'offline';
    player.reconnectDeadline = undefined;

    if (player.sessionId) {
      this.sessionManager.invalidateLobbyAccess(player.sessionId);
    }

    this.playerToLobbyId.delete(player.id);

    if (lobby.status === 'in_progress' || lobby.status === 'paused') {
      player.eliminated = true;
      const remainingActive = lobby.players.filter(
        (p) => !p.isTvScreen && !p.eliminated && p.connectionState !== 'offline'
      );
      const game = gameRegistry.get(lobby.gameId);
      if (lobby.gameState && game?.onPlayerLeave) {
        const nextGameState = game.onPlayerLeave(lobby.gameState, player.id, remainingActive);
        lobby.gameState = nextGameState;
        if (nextGameState.status === 'won' || nextGameState.status === 'draw') {
          lobby.status = 'finished';
          this.archiveCompletedGameIfNeeded(lobby);
        }
      }

      if (lobby.status === 'paused') {
        const connectedNow = lobby.players.filter(
          (p) => !p.isTvScreen && !p.eliminated && p.connected && p.connectionState === 'connected'
        );
        if (connectedNow.length >= lobby.minPlayers) {
          lobby.status = 'in_progress';
          lobby.pausedAt = undefined;
          lobby.pausedReason = undefined;
        }
      }
    } else if (lobby.status === 'waiting') {
      lobby.players = lobby.players.filter((p) => p.id !== player.id);
    }

    const remainingNonOffline = lobby.players.filter((p) => p.connectionState !== 'offline');
    if (remainingNonOffline.length === 0) {
      this.archiveCompletedGameIfNeeded(lobby);
      this.clearHostTransferTimer(lobby.id);
      lobby.status = 'expired';
      this.removeLobbyIndexes(lobby);
      this.persistSnapshot();
      this.callbacks.onPlayerExpired?.(sanitizeLobbyForClient(lobby), { ...player, sessionId: undefined });
      this.callbacks.onLobbyExpired?.(sanitizeLobbyForClient(lobby));
      return { expired: true, lobby, player };
    } else if (lobby.hostId === player.id) {
      // Falls Host abgelaufen ist und Host-Wechsel noch nicht stattfand -> sofort übertragen
      this.transferHostIfNeeded(lobby.id);
    }

    lobby.stateVersion += 1;
    lobby.lastActivityAt = now;
    this.persistSnapshot();

    const safeLobby = sanitizeLobbyForClient(lobby);
    const { sessionId: _omit, ...safePlayer } = player;
    this.callbacks.onPlayerExpired?.(safeLobby, safePlayer);
    this.callbacks.onLobbyUpdated?.(safeLobby);

    return { expired: true, lobby, player };
  }

  public transferHostIfNeeded(lobbyId: string): {
    transferred: boolean;
    lobby?: Lobby;
    newHost?: Player;
    previousHostId?: string;
  } {
    this.clearHostTransferTimer(lobbyId);
    const lobby = this.lobbies.get(lobbyId);
    if (!lobby || lobby.status === 'expired') {
      return { transferred: false };
    }

    const currentHost = lobby.players.find((p) => p.id === lobby.hostId);
    if (currentHost && currentHost.connected && currentHost.connectionState === 'connected') {
      lobby.hostDisconnectDeadline = undefined;
      return { transferred: false };
    }

    const candidate = this.selectNextHost(lobby, true);
    if (!candidate) {
      return { transferred: false };
    }

    const previousHostId = lobby.hostId;
    for (const p of lobby.players) {
      p.isHost = p.id === candidate.id;
    }
    lobby.hostId = candidate.id;
    lobby.hostDisconnectDeadline = undefined;
    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    this.persistSnapshot();

    const safeLobby = sanitizeLobbyForClient(lobby);
    const { sessionId: _omit, ...safeHost } = candidate;
    this.callbacks.onHostChanged?.(safeLobby, safeHost, previousHostId, 'host_disconnected');
    this.callbacks.onLobbyUpdated?.(safeLobby);

    return { transferred: true, lobby, newHost: candidate, previousHostId };
  }

  public reconnectPlayer(params: {
    socketId: string;
    userId?: string;
    sessionId?: string;
    reconnectToken?: string;
    lobbyIdOrCode?: string;
  }): {
    success: boolean;
    lobby?: Lobby;
    player?: Player;
    reconnectToken?: string;
    supersededSocketId?: string;
    error?: string;
  } {
    this.cleanupExpiredLobbies();

    let effectivePlayerId = params.userId;
    let rotatedReconnectToken: string | undefined;

    if (params.sessionId) {
      const session = this.sessionManager.getSessionById(params.sessionId);
      if (!session) {
        return { success: false, error: 'Sitzung ist abgelaufen oder ungültig.' };
      }

      if (params.userId && params.userId !== session.playerId) {
        return { success: false, error: 'Benutzer-ID passt nicht zur aktuellen Sitzung.' };
      }

      effectivePlayerId = session.playerId;

      if (params.reconnectToken !== undefined) {
        const tokenCheck = this.sessionManager.verifyAndRotateReconnectToken(
          params.sessionId,
          params.reconnectToken
        );
        if (!tokenCheck.valid) {
          return {
            success: false,
            error: tokenCheck.error || 'Reconnect-Token ungültig oder abgelaufen.',
          };
        }
        rotatedReconnectToken = tokenCheck.nextReconnectToken;
      }
    }

    if (!effectivePlayerId) {
      return { success: false, error: 'Keine gültige Spieler-ID für Reconnect.' };
    }

    let lobbyId = this.playerToLobbyId.get(effectivePlayerId);
    if (!lobbyId && params.sessionId) {
      const sess = this.sessionManager.getSessionById(params.sessionId);
      lobbyId = sess?.lobbyId;
    }

    if (params.lobbyIdOrCode && lobbyId) {
      const requested = this.lobbies.get(params.lobbyIdOrCode) ?? this.findLobbyByCode(params.lobbyIdOrCode);
      if (!requested || requested.id !== lobbyId) {
        return {
          success: false,
          error: 'Kein Zugriff auf diese Lobby (Sitzung gehört zu einer anderen Lobby).',
        };
      }
    } else if (params.lobbyIdOrCode && !lobbyId) {
      return { success: false, error: 'Keine aktive Mitgliedschaft in dieser Lobby gefunden.' };
    }

    if (!lobbyId) {
      return { success: false, error: 'Keine aktive Lobby zum Wiederverbinden gefunden.' };
    }

    const lobby = this.lobbies.get(lobbyId);
    if (!lobby || lobby.status === 'expired') {
      return { success: false, error: 'Die Lobby existiert nicht mehr oder ist abgelaufen.' };
    }

    const player = lobby.players.find((p) => p.id === effectivePlayerId);
    if (!player) {
      return { success: false, error: 'Spieler ist kein Mitglied dieser Lobby.' };
    }

    if (player.connectionState === 'offline' || player.eliminated) {
      return { success: false, error: 'Reconnect-Frist abgelaufen. Sitzung in dieser Lobby beendet.' };
    }

    if (player.sessionId && params.sessionId && player.sessionId !== params.sessionId) {
      return {
        success: false,
        error: 'Sicherheitsverletzung: Sitzung stimmt nicht mit dem Spieler überein.',
      };
    }

    // Alte Socket-Verbindung der gleichen Session sauber ablösen (verhindert Doppelsteuerung)
    const supersededSocketId =
      player.socketId && player.socketId !== params.socketId ? player.socketId : undefined;
    if (supersededSocketId) {
      this.socketToPlayer.delete(supersededSocketId);
      this.markSocketSuperseded(supersededSocketId);
    }

    this.clearReconnectTimer(lobby.id, player.id);
    if (player.isHost) {
      this.clearHostTransferTimer(lobby.id);
      lobby.hostDisconnectDeadline = undefined;
    }

    player.socketId = params.socketId;
    player.connected = true;
    player.connectionState = 'connected';
    player.disconnectedAt = undefined;
    player.reconnectDeadline = undefined;
    if (params.sessionId) {
      player.sessionId = params.sessionId;
    }

    this.maybeResumePausedLobby(lobby);

    lobby.stateVersion += 1;
    lobby.lastActivityAt = Date.now();
    lobby.expiresAt = Date.now() + this.lobbyExpireMs;

    this.playerToLobbyId.set(player.id, lobby.id);
    this.socketToPlayer.set(params.socketId, { lobbyId: lobby.id, playerId: player.id });

    if (params.sessionId) {
      this.sessionManager.setLobbyBinding(params.sessionId, lobby.id, lobby.code);
      this.sessionManager.bindSocket(params.sessionId, params.socketId);
      if (!rotatedReconnectToken) {
        rotatedReconnectToken = this.sessionManager.rotateReconnectToken(params.sessionId) ?? undefined;
      }
    }

    this.persistSnapshot();

    return {
      success: true,
      lobby,
      player,
      reconnectToken: rotatedReconnectToken,
      supersededSocketId,
    };
  }

  public clearAllTimers(): void {
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();

    for (const timer of this.hostTransferTimers.values()) {
      clearTimeout(timer);
    }
    this.hostTransferTimers.clear();
  }

  public async shutdown(): Promise<void> {
    this.clearAllTimers();
    await this.stateStore.close();
  }

  private scheduleReconnectTimer(lobbyId: string, playerId: string, delayMs: number): void {
    const key = `${lobbyId}:${playerId}`;
    this.clearReconnectTimer(lobbyId, playerId);
    const timer = setTimeout(() => {
      this.reconnectTimers.delete(key);
      this.expireDisconnectedPlayer(lobbyId, playerId);
    }, Math.max(10, delayMs));
    timer.unref?.();
    this.reconnectTimers.set(key, timer);
  }

  private clearReconnectTimer(lobbyId: string, playerId: string): void {
    const key = `${lobbyId}:${playerId}`;
    const existing = this.reconnectTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.reconnectTimers.delete(key);
    }
  }

  private scheduleHostTransferTimer(lobbyId: string): void {
    this.clearHostTransferTimer(lobbyId);
    const timer = setTimeout(() => {
      this.hostTransferTimers.delete(lobbyId);
      this.transferHostIfNeeded(lobbyId);
    }, Math.max(10, this.hostTransferGraceMs));
    timer.unref?.();
    this.hostTransferTimers.set(lobbyId, timer);
  }

  private clearHostTransferTimer(lobbyId: string): void {
    const existing = this.hostTransferTimers.get(lobbyId);
    if (existing) {
      clearTimeout(existing);
      this.hostTransferTimers.delete(lobbyId);
    }
  }

  private selectNextHost(lobby: Lobby, connectedOnly = false): Player | undefined {
    const connectedNonTv = lobby.players.find(
      (p) => !p.isBot && !p.isTvScreen && p.connected && p.connectionState === 'connected' && !p.eliminated
    );
    if (connectedNonTv) return connectedNonTv;

    const connectedAny = lobby.players.find(
      (p) => !p.isBot && p.connected && p.connectionState === 'connected' && !p.eliminated
    );
    if (connectedAny || connectedOnly) return connectedAny;

    return (
      lobby.players.find((p) => !p.isBot && !p.isTvScreen && p.connectionState !== 'offline') ??
      lobby.players.find((p) => !p.isBot && p.connectionState !== 'offline')
    );
  }

  private maybeResumePausedLobby(lobby: Lobby): void {
    if (lobby.status !== 'paused') return;
    const connectedActive = lobby.players.filter(
      (p) => !p.isTvScreen && !p.eliminated && p.connected && p.connectionState === 'connected'
    );
    if (connectedActive.length >= lobby.minPlayers) {
      lobby.status = 'in_progress';
      lobby.pausedAt = undefined;
      lobby.pausedReason = undefined;
    }
  }

  private isDuplicateAction(lobby: Lobby, actionId?: string): boolean {
    if (!actionId) return false;
    return Boolean(lobby.processedActionIds?.includes(actionId));
  }

  private recordActionId(lobby: Lobby, actionId?: string): void {
    if (!actionId) return;
    if (!lobby.processedActionIds) {
      lobby.processedActionIds = [];
    }
    if (!lobby.processedActionIds.includes(actionId)) {
      lobby.processedActionIds.push(actionId);
      if (lobby.processedActionIds.length > MAX_PROCESSED_ACTIONS) {
        lobby.processedActionIds.splice(0, lobby.processedActionIds.length - MAX_PROCESSED_ACTIONS);
      }
    }
  }

  private archiveCompletedGameIfNeeded(lobby: Lobby): void {
    const gs: BaseGameState | null = lobby.gameState;
    if (!gs || (gs.status !== 'won' && gs.status !== 'draw')) {
      return;
    }

    if (!lobby.finishedResults) {
      lobby.finishedResults = [];
    }

    // Verhindert mehrfaches Speichern desselben abgeschlossenen Spiels
    const alreadySaved = lobby.finishedResults.some(
      (r) => r.gameId === gs.gameId && r.startedAt === gs.startedAt
    );
    if (alreadySaved) return;

    const winner = gs.winnerId ? lobby.players.find((p) => p.id === gs.winnerId) : undefined;
    const scores: Record<string, number> | undefined =
      gs.scores && typeof gs.scores === 'object' ? { ...gs.scores } : undefined;

    const record: GameResultRecord = {
      gameId: gs.gameId,
      startedAt: gs.startedAt,
      finishedAt: Date.now(),
      status: gs.status,
      winnerId: gs.winnerId ?? null,
      winnerName: winner?.name ?? null,
      scores,
      players: lobby.players
        .filter((p) => !p.isTvScreen)
        .map((p) => ({
          id: p.id,
          name: p.name,
          score: scores?.[p.id],
          eliminated: Boolean(p.eliminated),
        })),
    };

    lobby.finishedResults.push(record);
    if (!lobby.isSimulated) {
      this.stateStore.recordCompletedResult(record, {
        lobbyId: lobby.id,
        lobbyCode: lobby.code,
        isTvMode: Boolean(lobby.isTvMode),
      });
    }
  }

  private markSocketSuperseded(socketId: string): void {
    this.supersededSocketIds.add(socketId);
    setTimeout(() => {
      this.supersededSocketIds.delete(socketId);
    }, 60_000).unref();
  }

  private removeLobbyIndexes(lobby: Lobby): void {
    this.callbacks.onLobbyRemoved?.(lobby.id);
    this.clearHostTransferTimer(lobby.id);
    for (const p of lobby.players) {
      this.clearReconnectTimer(lobby.id, p.id);
      if (this.playerToLobbyId.get(p.id) === lobby.id) {
        this.playerToLobbyId.delete(p.id);
      }
      if (p.socketId) {
        const mapping = this.socketToPlayer.get(p.socketId);
        if (mapping?.lobbyId === lobby.id) {
          this.socketToPlayer.delete(p.socketId);
        }
      }
    }
    this.codeToLobbyId.delete(lobby.code.toUpperCase());
    this.lobbies.delete(lobby.id);
  }

  private persistSnapshot(): void {
    void this.stateStore.queueSave(
      Array.from(this.lobbies.values()),
      this.sessionManager.exportSessions()
    );
  }
}

export const lobbyManager = new LobbyManager({
  stateStore: createDefaultPersistenceStore({
    filePath: getDefaultStateFilePath(),
    redisUrl: process.env.REDIS_URL,
  }),
});
