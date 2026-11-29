import { Crown, Flame, Play, X } from 'lucide-react';
import type { Player, TexasHoldemState } from '@projektbox/shared/types';
import { Avatar } from '../../../components/Avatar';
import {
  PokerChipStack,
  PokerPlayingCard,
  formatEuro,
  formatSignedEuro,
} from './PokerCard';

export interface DistributedSeats {
  top: string[];
  left: string[];
  right: string[];
  bottom: string[];
}

export function distributeSeatsAroundTable(seats: string[]): DistributedSeats {
  const count = seats.length;
  if (count <= 1) return { top: seats, left: [], right: [], bottom: [] };
  if (count === 2) return { top: [seats[0]], left: [], right: [], bottom: [seats[1]] };
  if (count === 3) return { top: [seats[0], seats[1]], left: [], right: [], bottom: [seats[2]] };
  if (count === 4) {
    return { top: [seats[0], seats[1]], left: [], right: [], bottom: [seats[3], seats[2]] };
  }
  if (count === 5) {
    return { top: [seats[0], seats[1], seats[2]], left: [], right: [], bottom: [seats[4], seats[3]] };
  }
  if (count === 6) {
    return {
      top: [seats[1], seats[2]],
      left: [seats[0]],
      right: [seats[3]],
      bottom: [seats[5], seats[4]],
    };
  }
  if (count === 7) {
    return {
      top: [seats[1], seats[2], seats[3]],
      left: [seats[0]],
      right: [seats[4]],
      bottom: [seats[6], seats[5]],
    };
  }
  return {
    top: [seats[1], seats[2], seats[3]],
    left: [seats[0]],
    right: [seats[4]],
    bottom: seats.slice(5).reverse(),
  };
}

function getActionBadgeTone(action?: string, isActiveTurn?: boolean): string {
  if (!action) {
    return isActiveTurn
      ? 'border-emerald-300/60 bg-emerald-500/25 text-emerald-200'
      : 'border-white/15 bg-black/35 text-amber-100/75';
  }
  const upper = action.toUpperCase();
  if (upper.includes('ALL-IN')) {
    return 'border-amber-300/80 bg-gradient-to-r from-amber-500/40 to-rose-500/35 text-amber-100';
  }
  if (upper.includes('RAISE') || upper.includes('BET')) {
    return 'border-amber-300/65 bg-amber-500/25 text-amber-200';
  }
  if (upper.includes('CALL')) {
    return 'border-sky-300/55 bg-sky-500/25 text-sky-100';
  }
  if (upper.includes('CHECK')) {
    return 'border-emerald-300/50 bg-emerald-500/20 text-emerald-100';
  }
  if (upper.includes('FOLD') || upper.includes('VERLASSEN')) {
    return 'border-rose-400/45 bg-rose-950/70 text-rose-200';
  }
  return 'border-[#D4AF37]/45 bg-[#2A100A]/80 text-amber-100';
}

interface PokerSeatPlateProps {
  pid: string;
  player: Player;
  gameState: TexasHoldemState;
  winningCardSet: Set<string>;
  compact?: boolean;
}

export function PokerSeatPlate({
  pid,
  player,
  gameState,
  winningCardSet,
  compact = false,
}: PokerSeatPlateProps) {
  const phase = gameState.phase;
  const bal = gameState.balances?.[pid] ?? 0;
  const streetBet = gameState.streetBets?.[pid] ?? 0;
  const inHand = (gameState.activeHandIds ?? []).includes(pid);
  const isFolded = (gameState.foldedIds ?? []).includes(pid) || !inHand;
  const isAllIn = (gameState.allInIds ?? []).includes(pid);
  const isActiveTurn = gameState.currentTurn === pid && phase !== 'showdown' && phase !== 'game_over';
  const isDealer = gameState.dealerId === pid;
  const isSb = gameState.smallBlindId === pid;
  const isBb = gameState.bigBlindId === pid;
  const revealedCards = gameState.holeCards?.[pid];
  const showResult = phase === 'showdown' ? gameState.showdown?.results[pid] : undefined;
  const lastAction = gameState.lastActions?.[pid];

  const badgeLabel = showResult
    ? showResult.handName
    : lastAction || (isActiveTurn ? 'AM ZUG' : isAllIn ? 'ALL-IN' : inHand ? 'IM SPIEL' : 'RAUS');

  return (
    <div
      className={`relative flex flex-col gap-1.5 rounded-2xl border px-3 py-2 backdrop-blur-md transition-all duration-200 ${
        compact ? 'w-[195px] xl:w-[220px]' : 'min-w-[205px] max-w-[260px] flex-1'
      } ${
        showResult?.isWinner
          ? 'poker-seat-winner border-[#FDE047]/80'
          : isActiveTurn
            ? 'poker-seat-active border-emerald-400/75'
            : 'border-[#D4AF37]/25 bg-[#120503]/72'
      } ${isFolded && !showResult?.isWinner ? 'opacity-45' : ''}`}
    >
      {/* Top row: Avatar + Name + Position Badges */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className={`shrink-0 rounded-full p-0.5 ${
            showResult?.isWinner
              ? 'ring-2 ring-[#FDE047]'
              : isActiveTurn
                ? 'ring-2 ring-emerald-400'
                : 'ring-1 ring-white/15'
          }`}
        >
          <Avatar config={player.avatar} size={32} />
        </div>

        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1 min-w-0">
            {showResult?.isWinner && (
              <Crown className="h-3.5 w-3.5 shrink-0 text-[#FDE047]" aria-hidden="true" />
            )}
            <span
              className={`truncate text-sm font-bold tracking-wide uppercase ${
                showResult?.isWinner
                  ? 'text-[#FEF08A]'
                  : isActiveTurn
                    ? 'text-emerald-200'
                    : 'text-amber-50'
              }`}
            >
              {player.name}
            </span>
          </div>
          <div className="font-casino text-sm font-black tabular-nums text-[#FDE68A]">
            {formatEuro(bal)}
          </div>
        </div>

        {/* Dealer / Blind Pucks */}
        <div className="flex shrink-0 items-center gap-1">
          {isDealer && (
            <span
              title="Dealer"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#FEF08A] bg-gradient-to-b from-[#FDE047] to-[#D97706] text-[10px] font-black text-[#1B0704] shadow"
            >
              D
            </span>
          )}
          {isSb && (
            <span className="rounded border border-sky-300/45 bg-sky-500/20 px-1 py-0.5 text-[10px] font-bold leading-none text-sky-200">
              SB
            </span>
          )}
          {isBb && (
            <span className="rounded border border-pink-300/45 bg-pink-500/20 px-1 py-0.5 text-[10px] font-bold leading-none text-pink-200">
              BB
            </span>
          )}
        </div>
      </div>

      {/* Bottom row: Hole cards + Action/Result badge + Street bet */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1 shrink-0">
          {inHand ? (
            revealedCards && revealedCards.length === 2 ? (
              revealedCards.map((c, idx) => (
                <PokerPlayingCard
                  key={`${c.suit}-${c.rank}-${idx}`}
                  card={c}
                  size="sm"
                  dimmed={isFolded}
                  highlighted={winningCardSet.has(`${c.suit}:${c.rank}`)}
                />
              ))
            ) : (
              <>
                <PokerPlayingCard faceDown size="sm" dimmed={isFolded} />
                <PokerPlayingCard faceDown size="sm" dimmed={isFolded} />
              </>
            )
          ) : (
            <span className="text-[11px] font-bold tracking-wider text-amber-100/40 uppercase">
              PAUSE
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-end gap-1">
          <span
            className={`inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider uppercase ${getActionBadgeTone(
              lastAction,
              isActiveTurn
            )}`}
          >
            {isActiveTurn && !lastAction && (
              <Play className="h-2.5 w-2.5 fill-current shrink-0" aria-hidden="true" />
            )}
            {isAllIn && <Flame className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
            {isFolded && !showResult && (
              <X className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{badgeLabel}</span>
          </span>

          {showResult ? (
            <span
              className={`text-xs font-black tabular-nums ${
                showResult.wonAmount > 0
                  ? 'text-emerald-300'
                  : showResult.netProfit < 0
                    ? 'text-rose-300'
                    : 'text-amber-100/70'
              }`}
            >
              {showResult.wonAmount > 0
                ? `+${formatEuro(showResult.wonAmount)}`
                : formatSignedEuro(showResult.netProfit)}
            </span>
          ) : (
            streetBet > 0 && <PokerChipStack compact amount={streetBet} className="text-xs" />
          )}
        </div>
      </div>
    </div>
  );
}
