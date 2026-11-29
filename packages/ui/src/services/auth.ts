import { useCallback, useEffect, useState } from 'react';
import type {
  AuthAccountSummary,
  AuthMeResponse,
  AuthSessionResponse,
  ClientRole,
  LeaderboardResponse,
  PlayerStatsSummary,
} from '@projektbox/shared/types';
import { DEFAULT_AVATAR, type AvatarConfig } from '../components/Avatar';
import { generateUniquePlayerName } from '../utils/nameGenerator';
import {
  generateUserId,
  getUserProfile,
  saveUserProfile,
  subscribeUserProfile,
} from '../utils/userProfile';
import { socketService } from './socket';

export interface RegisterAccountInput {
  email: string;
  password: string;
  name: string;
  avatar?: AvatarConfig | Record<string, unknown>;
  acceptPrivacy: true;
  clientRole?: ClientRole;
}

export interface LoginAccountInput {
  email: string;
  password: string;
  clientRole?: ClientRole;
}

export interface AuthActionResponse {
  ok: boolean;
  message?: string;
}

export interface AccountSessionState {
  loading: boolean;
  user: AuthAccountSummary | null;
  stats: PlayerStatsSummary;
  isGuest: boolean;
}

export interface UseAccountSessionResult extends AccountSessionState {
  refresh: () => Promise<AuthMeResponse | null>;
}

const EMPTY_STATS: PlayerStatsSummary = {
  gamesPlayed: 0,
  wins: 0,
  draws: 0,
  totalScore: 0,
  bestScore: 0,
  winRate: 0,
  byGame: [],
};

function mergeAvatarConfig(raw?: Record<string, unknown> | AvatarConfig | null): AvatarConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AVATAR };
  }
  return {
    ...DEFAULT_AVATAR,
    ...(raw as Partial<AvatarConfig>),
  };
}

function buildGuestSummaryFromLocalProfile(): AuthAccountSummary {
  const local = getUserProfile();
  return {
    playerId: local.id,
    name: local.name,
    avatar: local.avatar,
    emailVerified: false,
    role: 'player',
    isGuest: true,
  };
}

let sessionState: AccountSessionState = {
  loading: false,
  user: buildGuestSummaryFromLocalProfile(),
  stats: EMPTY_STATS,
  isGuest: true,
};

let hasInitializedSession = false;
let inFlightAuthMe: Promise<AuthMeResponse | null> | null = null;

type SessionListener = (snapshot: AccountSessionState) => void;
const sessionListeners = new Set<SessionListener>();

function setSessionState(partial: Partial<AccountSessionState>) {
  sessionState = { ...sessionState, ...partial };
  for (const listener of sessionListeners) {
    try {
      listener(sessionState);
    } catch {
      // Listener-Fehler isolieren
    }
  }
}

subscribeUserProfile((profile) => {
  if (!sessionState.isGuest) return;
  const current = sessionState.user;
  setSessionState({
    user: {
      ...(current ?? {
        emailVerified: false,
        role: 'player',
        isGuest: true,
      }),
      playerId: profile.id,
      name: profile.name,
      avatar: profile.avatar,
      isGuest: true,
    },
  });
});

function syncLocalProfileFromAccount(user: AuthAccountSummary) {
  if (user.isGuest) return;
  const mergedAvatar = mergeAvatarConfig(user.avatar);
  const current = getUserProfile();
  const changed =
    current.id !== user.playerId ||
    current.name !== user.name ||
    JSON.stringify(current.avatar) !== JSON.stringify(mergedAvatar);

  if (changed) {
    saveUserProfile({
      id: user.playerId,
      name: user.name,
      avatar: mergedAvatar,
    });
  }
  socketService.applyAuthSessionToken(undefined, user.playerId);
}

function resetLocalGuestProfile(): AuthAccountSummary {
  socketService.setCrossOriginSessionToken(null);
  const freshId = generateUserId();
  const freshName = generateUniquePlayerName();
  const freshProfile = saveUserProfile({
    id: freshId,
    name: freshName,
    avatar: { ...DEFAULT_AVATAR },
  });

  const guestSummary: AuthAccountSummary = {
    playerId: freshProfile.id,
    name: freshProfile.name,
    avatar: freshProfile.avatar,
    emailVerified: false,
    role: 'player',
    isGuest: true,
  };

  setSessionState({
    loading: false,
    user: guestSummary,
    stats: EMPTY_STATS,
    isGuest: true,
  });

  return guestSummary;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  clearTokenOn401?: boolean;
}

class HttpStatusError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function requestAuthApi<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, clearTokenOn401 = false } = options;
  const apiBase = socketService.getApiBaseUrl();
  const url = `${apiBase}${path}`;

  const headers: Record<string, string> = {
    'X-Client-Role': socketService.getClientRole(),
  };

  if (socketService.isCrossOriginApi()) {
    headers['X-Client-Transport'] = 'cross-origin';
  }

  const existingToken = socketService.getCrossOriginSessionToken();
  if (existingToken) {
    headers.Authorization = `Bearer ${existingToken}`;
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Server nicht erreichbar. Bitte prüfe deine Verbindung.');
  }

  const headerToken = response.headers.get('X-Session-Token');
  if (headerToken) {
    socketService.applyAuthSessionToken(headerToken);
  }

  const payload = (await response.json().catch(() => null)) as
    | { error?: string; message?: string }
    | null;

  if (!response.ok) {
    if (response.status === 401 && clearTokenOn401) {
      socketService.setCrossOriginSessionToken(null);
    }
    const fallbackMessage =
      response.status === 401
        ? 'Anmeldung erforderlich oder ungültige Zugangsdaten.'
        : response.status === 429
          ? 'Zu viele Anfragen. Bitte warte einen Moment.'
          : 'Anfrage konnte nicht verarbeitet werden.';
    throw new HttpStatusError(
      payload?.error || payload?.message || fallbackMessage,
      response.status
    );
  }

  return (payload ?? ({} as T)) as T;
}

/**
 * Lädt den aktuellen Konto- & Statistikstatus vom Server und synchronisiert das lokale Profil.
 */
export async function fetchAuthMe(): Promise<AuthMeResponse | null> {
  if (inFlightAuthMe) {
    return inFlightAuthMe;
  }

  setSessionState({ loading: true });

  inFlightAuthMe = (async () => {
    try {
      if (!socketService.getCrossOriginSessionToken()) {
        await socketService.ensureSession();
      }

      let data: AuthMeResponse;
      try {
        data = await requestAuthApi<AuthMeResponse>('/api/auth/me', {
          method: 'GET',
          clearTokenOn401: true,
        });
      } catch (err) {
        if (err instanceof HttpStatusError && err.status === 401) {
          await socketService.ensureSession(true);
          data = await requestAuthApi<AuthMeResponse>('/api/auth/me', {
            method: 'GET',
            clearTokenOn401: true,
          });
        } else {
          throw err;
        }
      }

      hasInitializedSession = true;
      const isGuest = data.isGuest ?? data.user?.isGuest ?? true;
      setSessionState({
        loading: false,
        user: data.user ?? buildGuestSummaryFromLocalProfile(),
        stats: data.stats ?? EMPTY_STATS,
        isGuest,
      });

      if (!isGuest && data.user) {
        syncLocalProfileFromAccount(data.user);
      }

      return data;
    } catch {
      hasInitializedSession = true;
      setSessionState({
        loading: false,
        user: sessionState.user ?? buildGuestSummaryFromLocalProfile(),
        isGuest: sessionState.isGuest,
      });
      return null;
    } finally {
      inFlightAuthMe = null;
    }
  })();

  return inFlightAuthMe;
}

export async function registerAccount(
  input: RegisterAccountInput
): Promise<AuthSessionResponse> {
  const data = await requestAuthApi<AuthSessionResponse>('/api/auth/register', {
    method: 'POST',
    body: {
      ...input,
      avatar: input.avatar ?? getUserProfile().avatar,
      clientRole: input.clientRole ?? socketService.getClientRole(),
    },
  });

  hasInitializedSession = true;
  const isGuest = data.user?.isGuest ?? false;
  setSessionState({
    loading: false,
    user: data.user,
    stats: data.stats ?? EMPTY_STATS,
    isGuest,
  });

  if (data.user && !isGuest) {
    syncLocalProfileFromAccount(data.user);
  }

  await socketService.reconnectWithSession();
  return data;
}

export async function loginAccount(input: LoginAccountInput): Promise<AuthSessionResponse> {
  const data = await requestAuthApi<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: {
      ...input,
      clientRole: input.clientRole ?? socketService.getClientRole(),
    },
  });

  hasInitializedSession = true;
  const isGuest = data.user?.isGuest ?? false;
  setSessionState({
    loading: false,
    user: data.user,
    stats: data.stats ?? EMPTY_STATS,
    isGuest,
  });

  if (data.user && !isGuest) {
    syncLocalProfileFromAccount(data.user);
  }

  await socketService.reconnectWithSession();
  return data;
}

export async function logoutAccount(): Promise<void> {
  try {
    await requestAuthApi<AuthActionResponse>('/api/auth/logout', {
      method: 'POST',
      clearTokenOn401: true,
    });
  } catch (err) {
    if (!(err instanceof HttpStatusError && err.status === 401)) {
      throw err;
    }
  } finally {
    socketService.setCrossOriginSessionToken(null);
    await socketService.ensureSession(true).catch(() => null);
    resetLocalGuestProfile();
    await socketService.reconnectWithSession();
  }
}

export async function verifyEmail(
  token: string
): Promise<AuthActionResponse & { user?: AuthAccountSummary }> {
  const data = await requestAuthApi<AuthActionResponse & { user?: AuthAccountSummary }>(
    '/api/auth/verify-email',
    {
      method: 'POST',
      body: { token },
    }
  );

  if (data.user) {
    setSessionState({
      user: data.user,
      isGuest: data.user.isGuest,
    });
  } else {
    await fetchAuthMe();
  }

  return data;
}

export async function resendVerification(): Promise<AuthActionResponse> {
  return requestAuthApi<AuthActionResponse>('/api/auth/resend-verification', {
    method: 'POST',
  });
}

export async function requestPasswordReset(email: string): Promise<AuthActionResponse> {
  return requestAuthApi<AuthActionResponse>('/api/auth/request-reset', {
    method: 'POST',
    body: { email },
  });
}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<AuthActionResponse> {
  return requestAuthApi<AuthActionResponse>('/api/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword },
  });
}

export async function updateAccountProfile(
  name: string,
  avatar: AvatarConfig | Record<string, unknown>
): Promise<AuthSessionResponse> {
  const data = await requestAuthApi<
    AuthSessionResponse & { name?: string; avatar?: Record<string, unknown> }
  >('/api/account/profile', {
    method: 'PUT',
    body: { name, avatar },
  });

  if (data.user) {
    setSessionState({
      user: data.user,
      stats: data.stats ?? sessionState.stats,
      isGuest: data.user.isGuest,
    });
    syncLocalProfileFromAccount(data.user);
  } else if (sessionState.user) {
    const mergedUser: AuthAccountSummary = {
      ...sessionState.user,
      name: data.name ?? name,
      avatar: (data.avatar ?? avatar) as Record<string, any>,
    };
    setSessionState({
      user: mergedUser,
      stats: data.stats ?? sessionState.stats,
    });
    if (!mergedUser.isGuest) {
      syncLocalProfileFromAccount(mergedUser);
    }
  }

  return data;
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<AuthActionResponse> {
  const data = await requestAuthApi<AuthActionResponse>('/api/account/password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
  await socketService.reconnectWithSession();
  return data;
}

export async function deleteAccount(password: string): Promise<void> {
  await requestAuthApi<AuthActionResponse>('/api/account', {
    method: 'DELETE',
    body: { password },
  });

  socketService.setCrossOriginSessionToken(null);
  await socketService.ensureSession(true).catch(() => null);
  resetLocalGuestProfile();
  await socketService.reconnectWithSession();
}

export async function fetchLeaderboard(
  gameId?: string,
  limit = 20
): Promise<LeaderboardResponse> {
  const params = new URLSearchParams();
  if (gameId && gameId !== 'all') {
    params.set('gameId', gameId);
  }
  params.set('limit', String(limit));
  const query = params.toString();

  return requestAuthApi<LeaderboardResponse>(`/api/leaderboard${query ? `?${query}` : ''}`, {
    method: 'GET',
  });
}

export async function fetchMyStats(): Promise<PlayerStatsSummary> {
  let stats: PlayerStatsSummary;
  try {
    const raw = await requestAuthApi<PlayerStatsSummary | { stats: PlayerStatsSummary }>(
      '/api/players/me/stats',
      { method: 'GET' }
    );
    stats = 'stats' in raw && raw.stats ? raw.stats : (raw as PlayerStatsSummary);
  } catch (err) {
    if (err instanceof HttpStatusError && err.status === 404) {
      const me = await fetchAuthMe();
      if (me?.stats) return me.stats;
    }
    throw err;
  }

  setSessionState({ stats });
  return stats;
}

/**
 * Reaktiver Hook für das aktuelle Spielkonto, Gast-Status und persönliche Statistiken.
 */
export function useAccountSession(): UseAccountSessionResult {
  const [state, setState] = useState<AccountSessionState>(() => sessionState);

  useEffect(() => {
    sessionListeners.add(setState);
    setState(sessionState);

    if (!hasInitializedSession && !inFlightAuthMe) {
      void fetchAuthMe();
    }

    return () => {
      sessionListeners.delete(setState);
    };
  }, []);

  const refresh = useCallback(() => fetchAuthMe(), []);

  return {
    loading: state.loading,
    user: state.user,
    stats: state.stats,
    isGuest: state.isGuest,
    refresh,
  };
}
