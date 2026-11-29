export type AccountRole = 'player' | 'moderator' | 'admin';

export interface PlayerGameStatItem {
  gameId: string;
  gamesPlayed: number;
  wins: number;
  draws: number;
  totalScore: number;
  bestScore: number;
}

export interface PlayerStatsSummary {
  gamesPlayed: number;
  wins: number;
  draws: number;
  totalScore: number;
  bestScore: number;
  winRate: number;
  byGame: PlayerGameStatItem[];
}

export interface AuthAccountSummary {
  accountId?: string;
  playerId: string;
  name: string;
  avatar: Record<string, any>;
  email?: string;
  emailVerified: boolean;
  role: AccountRole | string;
  isGuest: boolean;
  createdAt?: number;
  lastLoginAt?: number;
}

export interface AuthMeResponse {
  authenticated: boolean;
  isGuest: boolean;
  sessionId?: string;
  user: AuthAccountSummary;
  stats: PlayerStatsSummary;
}

export interface AuthSessionResponse {
  ok: boolean;
  message?: string;
  user: AuthAccountSummary;
  stats: PlayerStatsSummary;
  verificationEmailSent?: boolean;
}

export interface LeaderboardEntryDto {
  playerId: string;
  name: string;
  avatar: Record<string, any>;
  gameId: string;
  gamesPlayed: number;
  wins: number;
  draws: number;
  totalScore: number;
  bestScore: number;
  winRate: number;
  isRegistered: boolean;
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntryDto[];
  recentResults: Array<{
    gameId: string;
    status: string;
    winnerId?: string;
    winnerName?: string;
    scores: Record<string, number>;
    players: Array<{ id: string; name: string }>;
    startedAt: number;
    finishedAt: number;
  }>;
}
