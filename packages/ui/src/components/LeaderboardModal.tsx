import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Clock,
  Crown,
  Gamepad2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trophy,
  UserPlus,
} from 'lucide-react';
import type { LeaderboardResponse } from '@projektbox/shared/types';
import { getAllGames } from '../data/games';
import { fetchLeaderboard, fetchMyStats, useAccountSession } from '../services/auth';
import { useUserProfile } from '../utils/userProfile';
import { Avatar, DEFAULT_AVATAR, type AvatarConfig } from './Avatar';
import { OpenButton } from './OpenSubpageUI';

export interface LeaderboardModalProps {
  isOpen: boolean;
  initialGameId?: string;
  onClose: () => void;
  onOpenAccount?: () => void;
}

type LeaderboardTab = 'leaderboard' | 'stats' | 'recent';

const VIEW_TABS: Array<{ id: LeaderboardTab; label: string }> = [
  { id: 'leaderboard', label: 'RANGLISTE' },
  { id: 'stats', label: 'MEINE STATISTIK' },
  { id: 'recent', label: 'LETZTE MATCHES' },
];

function resolveAvatar(raw?: Record<string, unknown> | null): AvatarConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AVATAR };
  return { ...DEFAULT_AVATAR, ...(raw as Partial<AvatarConfig>) };
}

function formatMatchTimestamp(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return 'Unbekannt';
  try {
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return 'Unbekannt';
  }
}

function getRankAccent(rank: number): {
  labelClass: string;
  rowClass: string;
  badgeTextClass: string;
} {
  if (rank === 1) {
    return {
      labelClass: 'text-[#FBBF24]',
      rowClass: 'border-b border-[#F59E0B]/35 bg-[#F59E0B]/[0.06]',
      badgeTextClass: 'text-[#FBBF24]',
    };
  }
  if (rank === 2) {
    return {
      labelClass: 'text-[#E2E8F0]',
      rowClass: 'border-b border-[#CBD5E1]/25 bg-white/[0.04]',
      badgeTextClass: 'text-[#E2E8F0]',
    };
  }
  if (rank === 3) {
    return {
      labelClass: 'text-[#FB923C]',
      rowClass: 'border-b border-[#FB923C]/25 bg-[#F97316]/[0.04]',
      badgeTextClass: 'text-[#FB923C]',
    };
  }
  return {
    labelClass: 'text-[#94A3B8]',
    rowClass: 'border-b border-white/10',
    badgeTextClass: 'text-[#94A3B8]',
  };
}

/**
 * Vollbild-Rangliste, persönliche Statistik und Match-Verlauf im #0B1120/95 Open-Design.
 */
export function LeaderboardModal({
  isOpen,
  initialGameId,
  onClose,
  onOpenAccount,
}: LeaderboardModalProps) {
  const headingId = useId();
  const baseId = useId();
  const games = useMemo(() => getAllGames(), []);
  const gameMap = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);

  const { user, stats, isGuest } = useAccountSession();
  const localProfile = useUserProfile();
  const currentPlayerId = user?.playerId || localProfile.id;

  const [activeTab, setActiveTab] = useState<LeaderboardTab>('leaderboard');
  const [selectedGameId, setSelectedGameId] = useState<string>(initialGameId || 'all');

  const [data, setData] = useState<LeaderboardResponse>({
    leaderboard: [],
    recentResults: [],
  });
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tabRefs = useRef<Record<LeaderboardTab, HTMLButtonElement | null>>({
    leaderboard: null,
    stats: null,
    recent: null,
  });

  useEffect(() => {
    if (!isOpen) return;
    setSelectedGameId(initialGameId || 'all');
  }, [isOpen, initialGameId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const loadLeaderboardData = useCallback(async (gameFilter: string) => {
    setLoadingBoard(true);
    setErrorMsg(null);
    try {
      const result = await fetchLeaderboard(
        gameFilter === 'all' ? undefined : gameFilter,
        20
      );
      setData({
        leaderboard: Array.isArray(result.leaderboard) ? result.leaderboard : [],
        recentResults: Array.isArray(result.recentResults) ? result.recentResults : [],
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Rangliste konnte nicht geladen werden.'
      );
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  const loadPersonalStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      await fetchMyStats();
    } catch {
      // Fallback bleibt über useAccountSession()-Store erhalten
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadLeaderboardData(selectedGameId);
  }, [isOpen, selectedGameId, loadLeaderboardData]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'stats') return;
    void loadPersonalStats();
  }, [isOpen, activeTab, loadPersonalStats]);

  const filteredByGameStats = useMemo(
    () =>
      selectedGameId === 'all'
        ? stats.byGame
        : stats.byGame.filter((entry) => entry.gameId === selectedGameId),
    [selectedGameId, stats.byGame]
  );

  const displayedStatsSummary = useMemo(() => {
    if (selectedGameId === 'all') {
      return {
        gamesPlayed: stats.gamesPlayed,
        wins: stats.wins,
        draws: stats.draws,
        winRate: stats.winRate,
        bestScore: stats.bestScore,
      };
    }
    const item = stats.byGame.find((entry) => entry.gameId === selectedGameId);
    if (!item) {
      return {
        gamesPlayed: 0,
        wins: 0,
        draws: 0,
        winRate: 0,
        bestScore: 0,
      };
    }
    return {
      gamesPlayed: item.gamesPlayed,
      wins: item.wins,
      draws: item.draws,
      winRate: item.gamesPlayed > 0 ? Math.round((item.wins / item.gamesPlayed) * 100) : 0,
      bestScore: item.bestScore,
    };
  }, [selectedGameId, stats]);

  const filteredRecentResults = useMemo(
    () =>
      selectedGameId === 'all'
        ? data.recentResults
        : data.recentResults.filter((m) => m.gameId === selectedGameId),
    [data.recentResults, selectedGameId]
  );

  if (!isOpen) return null;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    e.stopPropagation();
    const nextIdx =
      e.key === 'ArrowRight'
        ? (idx + 1) % VIEW_TABS.length
        : (idx - 1 + VIEW_TABS.length) % VIEW_TABS.length;
    const target = VIEW_TABS[nextIdx];
    setActiveTab(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0B1120]/95 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(20px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(32px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-5xl flex-col gap-5 sm:gap-6"
      >
        {/* Kopfzeile */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            data-tv-autofocus="true"
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs lg:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void loadLeaderboardData(selectedGameId);
              if (activeTab === 'stats') void loadPersonalStats();
            }}
            aria-label="Daten aktualisieren"
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 text-xs tracking-wider text-[#CBD5E1] hover:bg-white/12 hover:text-white uppercase transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${loadingBoard || loadingStats ? 'animate-spin text-[#FBBF24]' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">AKTUALISIEREN</span>
          </button>
        </div>

        {/* Titel */}
        <div className="flex flex-col items-center gap-2 text-center shrink-0">
          <div className="border-b-2 border-[#F59E0B] px-5 pb-1.5">
            <h1
              id={headingId}
              className="font-arcade text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white uppercase"
            >
              RANGLISTE &amp; STATISTIK
            </h1>
          </div>
        </div>

        {/* Top-Ansichts-Tabs (WAI-ARIA auf einer Zeile) */}
        <div
          role="tablist"
          aria-label="Statistik-Ansichten"
          className="flex flex-nowrap items-center justify-start sm:justify-center gap-4 sm:gap-8 overflow-x-auto no-scrollbar border-b border-white/12 px-1.5 py-1 shrink-0"
        >
          {VIEW_TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`${baseId}-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`font-arcade relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap px-1.5 text-xs sm:text-sm tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] rounded-lg ${
                  selected ? 'text-[#FDE68A]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-[3px] rounded-full bg-[#F59E0B] shadow-[0_0_10px_#F59E0B]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Game-Filter-Leiste auf einer scrollbaren Zeile */}
        <div
          aria-label="Spiel-Filter"
          className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-1 px-1.5 shrink-0"
        >
          <button
            type="button"
            onClick={() => setSelectedGameId('all')}
            aria-pressed={selectedGameId === 'all'}
            className={`font-arcade inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
              selectedGameId === 'all'
                ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                : 'border-white/12 bg-white/[0.04] text-[#94A3B8] hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>GESAMT</span>
          </button>

          {games.map((game) => {
            const Icon = game.icon;
            const active = selectedGameId === game.id;
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => setSelectedGameId(game.id)}
                aria-pressed={active}
                className={`font-arcade inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 text-xs tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
                  active
                    ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FDE68A]'
                    : 'border-white/12 bg-white/[0.04] text-[#94A3B8] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{game.title}</span>
              </button>
            );
          })}
        </div>

        {/* ═══════════════════════════ TAB 1: RANGLISTE ═══════════════════════════ */}
        {activeTab === 'leaderboard' && (
          <section
            id={`${baseId}-panel-leaderboard`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-leaderboard`}
            className="flex flex-col gap-2 pb-4"
          >
            {loadingBoard && data.leaderboard.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" aria-hidden="true" />
                <span className="font-arcade text-xs tracking-wider text-[#94A3B8] uppercase">
                  RANGLISTE WIRD GELADEN...
                </span>
              </div>
            ) : errorMsg ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <AlertTriangle className="h-7 w-7 text-[#FDA4AF]" aria-hidden="true" />
                <p className="text-sm text-[#FECDD3]">{errorMsg}</p>
                <OpenButton
                  variant="secondary"
                  size="md"
                  onClick={() => void loadLeaderboardData(selectedGameId)}
                >
                  ERNEUT LADEN
                </OpenButton>
              </div>
            ) : data.leaderboard.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
                <Trophy className="h-9 w-9 text-[#94A3B8]/60" aria-hidden="true" />
                <p className="font-arcade text-sm tracking-wider text-white uppercase">
                  NOCH KEINE RANGLISTEN-EINTRÄGE
                </p>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Sobald Partien abgeschlossen wurden, erscheinen hier die besten Spieler.
                </p>
              </div>
            ) : (
              <div className="flex flex-col border-t border-white/12">
                {data.leaderboard.map((entry, idx) => {
                  const rank = idx + 1;
                  const accent = getRankAccent(rank);
                  const isMe = entry.playerId === currentPlayerId;

                  return (
                    <div
                      key={`${entry.playerId}-${entry.gameId}-${rank}`}
                      className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3 sm:px-4 py-3.5 transition-colors ${accent.rowClass} ${
                        isMe ? 'ring-1 ring-inset ring-[#F59E0B]/45' : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                        <div
                          className={`font-arcade flex w-9 shrink-0 items-center justify-center gap-1 text-base sm:text-lg tabular-nums ${accent.labelClass}`}
                        >
                          {rank <= 3 ? (
                            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : null}
                          <span>#{rank}</span>
                        </div>

                        <Avatar
                          config={resolveAvatar(entry.avatar)}
                          size={42}
                          className="shrink-0"
                        />

                        <div className="min-w-0 flex flex-col">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-arcade truncate text-sm sm:text-base tracking-wide text-white uppercase">
                              {entry.name}
                            </span>
                            {entry.isRegistered && (
                              <span
                                title="Registriertes Spielkonto"
                                aria-label="Registriertes Spielkonto"
                                className="inline-flex shrink-0 text-[#34D399]"
                              >
                                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                              </span>
                            )}
                            {isMe && (
                              <span className="font-arcade shrink-0 rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] tracking-wider text-[#FDE68A] uppercase">
                                DU
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#94A3B8] tabular-nums">
                            {entry.gamesPlayed} {entry.gamesPlayed === 1 ? 'Spiel' : 'Spiele'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-3 sm:gap-6 w-full sm:w-auto text-right tabular-nums">
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            SIEGE
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-[#34D399]">
                            {entry.wins}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            BESTWERT
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-white">
                            {entry.bestScore}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            PUNKTE
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-[#FDE68A]">
                            {entry.totalScore}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            QUOTE
                          </span>
                          <span className={`font-arcade text-sm sm:text-base ${accent.badgeTextClass}`}>
                            {entry.winRate}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ═══════════════════════════ TAB 2: MEINE STATISTIK ═══════════════════════════ */}
        {activeTab === 'stats' && (
          <section
            id={`${baseId}-panel-stats`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-stats`}
            className="flex flex-col gap-6 pb-4"
          >
            {isGuest && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#F59E0B]/30 pb-4">
                <p className="text-xs sm:text-sm text-[#FDE68A]">
                  Mit Konto bleiben Statistiken geräteübergreifend erhalten.
                </p>
                {onOpenAccount && (
                  <OpenButton
                    variant="amber"
                    size="sm"
                    onClick={onOpenAccount}
                    className="shrink-0 min-h-[44px]"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>KONTO ERSTELLEN</span>
                  </OpenButton>
                )}
              </div>
            )}

            {/* Kennzahlen */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 border-b border-white/12 pb-5">
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SPIELE
                </span>
                <span className="font-arcade text-2xl sm:text-3xl text-white tabular-nums">
                  {displayedStatsSummary.gamesPlayed}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SIEGE
                </span>
                <span className="font-arcade text-2xl sm:text-3xl text-[#34D399] tabular-nums">
                  {displayedStatsSummary.wins}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  UNENTSCHIEDEN
                </span>
                <span className="font-arcade text-2xl sm:text-3xl text-[#CBD5E1] tabular-nums">
                  {displayedStatsSummary.draws}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  SIEGQUOTE
                </span>
                <span className="font-arcade text-2xl sm:text-3xl text-[#FBBF24] tabular-nums">
                  {displayedStatsSummary.winRate}%
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-arcade text-[11px] tracking-wider text-[#94A3B8] uppercase">
                  BESTLEISTUNG
                </span>
                <span className="font-arcade text-2xl sm:text-3xl text-white tabular-nums">
                  {displayedStatsSummary.bestScore}
                </span>
              </div>
            </div>

            {/* Pro-Spiel-Zeilen im Open-Design */}
            {filteredByGameStats.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                <Gamepad2 className="h-9 w-9 text-[#94A3B8]/60" aria-hidden="true" />
                <p className="font-arcade text-sm tracking-wider text-white uppercase">
                  NOCH KEINE GESPIELTEN PARTIEN
                </p>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Starte ein Spiel, um deine persönlichen Bestwerte aufzuzeichnen.
                </p>
              </div>
            ) : (
              <div className="flex flex-col border-t border-white/12">
                {filteredByGameStats.map((item) => {
                  const meta = gameMap.get(item.gameId);
                  const Icon = meta?.icon || Gamepad2;
                  const winRate =
                    item.gamesPlayed > 0
                      ? Math.round((item.wins / item.gamesPlayed) * 100)
                      : 0;

                  return (
                    <div
                      key={item.gameId}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 border-b border-white/10 px-2 sm:px-3 py-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-5 w-5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="font-arcade truncate text-sm sm:text-base text-white uppercase">
                            {meta?.title || item.gameId}
                          </div>
                          <div className="text-xs text-[#94A3B8] tabular-nums">
                            {item.gamesPlayed} {item.gamesPlayed === 1 ? 'Partie' : 'Partien'} · {item.draws} Unentschieden
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-3 sm:gap-6 w-full sm:w-auto text-right tabular-nums">
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            SIEGE
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-[#34D399]">
                            {item.wins}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            QUOTE
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-[#FBBF24]">
                            {winRate}%
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            BESTWERT
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-white">
                            {item.bestScore}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                            PUNKTE
                          </span>
                          <span className="font-arcade text-sm sm:text-base text-[#CBD5E1]">
                            {item.totalScore}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ═══════════════════════════ TAB 3: LETZTE MATCHES ═══════════════════════════ */}
        {activeTab === 'recent' && (
          <section
            id={`${baseId}-panel-recent`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-recent`}
            className="flex flex-col gap-2 pb-4"
          >
            {loadingBoard && filteredRecentResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" aria-hidden="true" />
                <span className="font-arcade text-xs tracking-wider text-[#94A3B8] uppercase">
                  MATCH-VERLAUF WIRD GELADEN...
                </span>
              </div>
            ) : filteredRecentResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
                <Clock className="h-9 w-9 text-[#94A3B8]/60" aria-hidden="true" />
                <p className="font-arcade text-sm tracking-wider text-white uppercase">
                  NOCH KEINE ABGESCHLOSSENEN MATCHES
                </p>
                <p className="text-xs sm:text-sm text-[#94A3B8]">
                  Abgeschlossene Partien werden hier mit Gewinner und Punkten gelistet.
                </p>
              </div>
            ) : (
              <div className="flex flex-col border-t border-white/12">
                {filteredRecentResults.map((match, idx) => {
                  const meta = gameMap.get(match.gameId);
                  const Icon = meta?.icon || Award;
                  const isDraw = match.status === 'draw';
                  const sortedPlayers = [...(match.players || [])].sort(
                    (a, b) => (match.scores?.[b.id] ?? 0) - (match.scores?.[a.id] ?? 0)
                  );

                  return (
                    <div
                      key={`${match.gameId}-${match.finishedAt}-${idx}`}
                      className="flex flex-col gap-2.5 border-b border-white/10 px-2 sm:px-3 py-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                          <span className="font-arcade truncate text-sm sm:text-base text-white uppercase">
                            {meta?.title || match.gameId}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs tabular-nums">
                          <span
                            className={`font-arcade uppercase ${
                              isDraw ? 'text-[#CBD5E1]' : 'text-[#34D399]'
                            }`}
                          >
                            {isDraw
                              ? 'UNENTSCHIEDEN'
                              : `SIEGER: ${match.winnerName || 'UNBEKANNT'}`}
                          </span>
                          <span className="text-[#94A3B8]">
                            {formatMatchTimestamp(match.finishedAt)}
                          </span>
                        </div>
                      </div>

                      {sortedPlayers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBD5E1] tabular-nums">
                          {sortedPlayers.map((p) => {
                            const score = match.scores?.[p.id] ?? 0;
                            const isWinner = !isDraw && match.winnerId === p.id;
                            return (
                              <span
                                key={p.id}
                                className={isWinner ? 'font-semibold text-[#FDE68A]' : 'text-[#94A3B8]'}
                              >
                                {p.name}: <span className="text-white">{score}</span> Pkt.
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default LeaderboardModal;
