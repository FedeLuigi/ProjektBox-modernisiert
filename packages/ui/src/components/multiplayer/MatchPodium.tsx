import { Crown, Medal, Trophy } from 'lucide-react';
import { Avatar } from '../Avatar';
import type { Player } from '../../types/multiplayer';

export interface MatchPodiumProps {
  players: Player[];
  scores?: Record<string, number>;
  currentUserId?: string;
  isMoneyGame?: boolean;
  size?: 'compact' | 'tv';
}

interface RankedPlayer {
  player: Player;
  rank: number;
  score: number;
}

const PODIUM_STYLES = {
  1: {
    ring: 'ring-[3px] ring-[#FBBF24] shadow-[0_0_24px_rgba(251,191,36,0.38)]',
    badgeBg: 'bg-[#FBBF24] text-[#0B1120]',
    scoreText: 'text-[#FDE68A]',
    barColor: 'bg-[#FBBF24]',
    labelColor: 'text-[#FBBF24]',
  },
  2: {
    ring: 'ring-2 ring-[#E2E8F0]/80 shadow-[0_0_16px_rgba(226,232,240,0.2)]',
    badgeBg: 'bg-[#E2E8F0] text-[#0B1120]',
    scoreText: 'text-[#E2E8F0]',
    barColor: 'bg-[#E2E8F0]/75',
    labelColor: 'text-[#E2E8F0]',
  },
  3: {
    ring: 'ring-2 ring-[#D97706] shadow-[0_0_16px_rgba(217,119,6,0.25)]',
    badgeBg: 'bg-[#D97706] text-white',
    scoreText: 'text-[#FDBA74]',
    barColor: 'bg-[#D97706]/85',
    labelColor: 'text-[#D97706]',
  },
} as const;

function formatScore(score: number, isMoneyGame: boolean): string {
  const formatted = Math.round(score).toLocaleString('de-DE');
  return isMoneyGame ? `${formatted} €` : `${formatted} PKT`;
}

/**
 * Luftiges Open-Design Siegerpodest für Spielabschlüsse auf Smartphone (compact) und TV (tv).
 */
export function MatchPodium({
  players,
  scores,
  currentUserId,
  isMoneyGame = false,
  size = 'compact',
}: MatchPodiumProps) {
  const ranked: RankedPlayer[] = [...players]
    .sort((a, b) => (scores?.[b.id] ?? 0) - (scores?.[a.id] ?? 0))
    .map((player, index) => ({
      player,
      rank: index + 1,
      score: scores?.[player.id] ?? 0,
    }));

  if (ranked.length === 0) {
    return (
      <div className="py-4 text-center font-arcade text-xs sm:text-sm tracking-wider text-[#94A3B8] uppercase">
        NOCH KEINE ERGEBNISSE
      </div>
    );
  }

  const topThree = ranked.slice(0, 3);
  const restPlayers = ranked.slice(3);
  const isTv = size === 'tv';

  // Podest-Anordnung: Platz 2 links, Platz 1 erhöht in der Mitte, Platz 3 rechts
  const podiumOrder: RankedPlayer[] =
    topThree.length === 3
      ? [topThree[1], topThree[0], topThree[2]]
      : topThree;

  return (
    <div className={`flex w-full flex-col ${isTv ? 'gap-7' : 'gap-3.5 landscape:gap-2'}`}>
      <div
        className={`flex w-full items-end justify-center ${
          isTv ? 'gap-6 lg:gap-10 pt-2' : 'gap-3 sm:gap-5 pt-1'
        }`}
      >
        {podiumOrder.map((entry) => {
          const { player, rank, score } = entry;
          const isMe = Boolean(currentUserId && player.id === currentUserId);
          const style = PODIUM_STYLES[rank as 1 | 2 | 3];
          const isFirst = rank === 1;
          const avatarSize = isTv
            ? isFirst
              ? 96
              : 74
            : isFirst
              ? 58
              : 46;

          const pedestalHeight = isTv
            ? isFirst
              ? 'h-5'
              : rank === 2
                ? 'h-3.5'
                : 'h-2'
            : isFirst
              ? 'h-2.5 landscape:h-1.5'
              : rank === 2
                ? 'h-1.5 landscape:h-1'
                : 'h-1';

          return (
            <div
              key={player.id}
              className={`flex min-w-0 flex-1 flex-col items-center text-center ${
                isTv ? 'max-w-[200px] gap-2.5' : 'max-w-[120px] gap-1.5 landscape:gap-1'
              } ${isFirst && topThree.length >= 2 ? (isTv ? '-translate-y-3' : '-translate-y-1.5 landscape:-translate-y-1') : ''}`}
            >
              {isFirst && (
                <Crown
                  className={`${
                    isTv ? 'h-7 w-7' : 'h-4 w-4 sm:h-5 sm:w-5 landscape:h-3.5 landscape:w-3.5'
                  } text-[#FBBF24] fill-current drop-shadow-[0_0_10px_rgba(251,191,36,0.55)]`}
                  aria-hidden="true"
                />
              )}

              <div className={`relative rounded-full ${style.ring}`}>
                <Avatar config={player.avatar} size={avatarSize} />
                <span
                  className={`font-arcade absolute -bottom-1 -right-1 flex items-center justify-center rounded-full ring-2 ring-[#0B1120] tabular-nums ${
                    style.badgeBg
                  } ${
                    isTv
                      ? 'h-8 w-8 text-xs'
                      : 'h-5 w-5 sm:h-6 sm:w-6 text-[9px] sm:text-[10px]'
                  }`}
                >
                  #{rank}
                </span>
              </div>

              <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
                <span
                  className={`font-arcade w-full truncate uppercase tracking-wide ${
                    isMe ? 'text-[#FDE68A]' : 'text-white'
                  } ${
                    isTv
                      ? isFirst
                        ? 'text-lg lg:text-xl'
                        : 'text-base lg:text-lg'
                      : isFirst
                        ? 'text-xs sm:text-sm'
                        : 'text-[11px] sm:text-xs'
                  }`}
                >
                  {player.name}
                  {isMe ? ' (DU)' : ''}
                </span>

                <span
                  className={`font-arcade inline-flex items-center gap-1 tabular-nums ${
                    style.scoreText
                  } ${
                    isTv
                      ? isFirst
                        ? 'text-xl lg:text-2xl'
                        : 'text-base lg:text-lg'
                      : 'text-xs sm:text-sm landscape:text-[11px]'
                  }`}
                >
                  {rank === 1 ? (
                    <Trophy
                      className={`${isTv ? 'h-4 w-4' : 'h-3 w-3'} shrink-0 text-[#FBBF24]`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Medal
                      className={`${isTv ? 'h-4 w-4' : 'h-3 w-3'} shrink-0 ${style.labelColor}`}
                      aria-hidden="true"
                    />
                  )}
                  <span>{formatScore(score, isMoneyGame)}</span>
                </span>
              </div>

              <div
                aria-hidden="true"
                className={`w-full rounded-full opacity-85 ${style.barColor} ${pedestalHeight}`}
              />
            </div>
          );
        })}
      </div>

      {restPlayers.length > 0 && (
        <div
          className={`w-full border-t border-white/12 ${
            isTv
              ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-5'
              : 'grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2 pt-2.5 landscape:pt-1.5'
          }`}
        >
          {restPlayers.map(({ player, rank, score }) => {
            const isMe = Boolean(currentUserId && player.id === currentUserId);
            return (
              <div
                key={player.id}
                className={`flex min-w-0 items-center justify-between gap-2 ${
                  isTv ? 'py-1' : 'py-0.5'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`font-arcade shrink-0 text-[#94A3B8] tabular-nums ${
                      isTv ? 'text-sm' : 'text-[10px] sm:text-xs'
                    }`}
                  >
                    #{rank}
                  </span>
                  <Avatar config={player.avatar} size={isTv ? 38 : 26} />
                  <span
                    className={`font-arcade min-w-0 truncate uppercase ${
                      isMe ? 'text-[#FDE68A]' : 'text-[#CBD5E1]'
                    } ${isTv ? 'text-sm lg:text-base' : 'text-[10px] sm:text-xs'}`}
                  >
                    {player.name}
                    {isMe ? ' (DU)' : ''}
                  </span>
                </div>

                <span
                  className={`font-arcade shrink-0 text-[#94A3B8] tabular-nums ${
                    isTv ? 'text-sm lg:text-base' : 'text-[10px] sm:text-xs'
                  }`}
                >
                  {formatScore(score, isMoneyGame)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
