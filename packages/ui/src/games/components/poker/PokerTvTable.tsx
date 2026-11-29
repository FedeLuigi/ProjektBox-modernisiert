import { useMemo } from 'react';
import { Clock, Trophy } from 'lucide-react';
import type { Player, TexasHoldemState } from '@projektbox/shared/types';
import { POKER_PHASE_LABELS, SHOWDOWN_DURATION_MS } from '@projektbox/shared/utils';
import mahoganyBackdropUrl from '../../../assets/textures/roulette/mahogany_backdrop.jpg';
import {
  PokerChipStack,
  PokerEmptySlot,
  PokerPlayingCard,
  computePokerPots,
  formatEuro,
} from './PokerCard';
import { PokerSeatPlate, distributeSeatsAroundTable } from './PokerSeatPlate';

interface PokerTvTableProps {
  gameState: TexasHoldemState;
  orderedSeats: string[];
  playerMap: Map<string, Player>;
  winningCardSet: Set<string>;
  timeLeft: number;
}

export function PokerTvTable({
  gameState,
  orderedSeats,
  playerMap,
  winningCardSet,
  timeLeft,
}: PokerTvTableProps) {
  const phase = gameState.phase ?? 'preflop';
  const handNumber = gameState.handNumber ?? 1;
  const maxHands = gameState.maxHands ?? 10;
  const smallBlind = gameState.smallBlind ?? 10;
  const bigBlind = gameState.bigBlind ?? 20;
  const pot = gameState.pot ?? 0;
  const communityCards = gameState.communityCards ?? [];
  const showdown = gameState.showdown;

  const totalPhaseSec =
    phase === 'showdown' ? Math.round(SHOWDOWN_DURATION_MS / 1000) : gameState.turnDuration || 30;
  const timerPct = Math.max(0, Math.min(100, (timeLeft / Math.max(1, totalPhaseSec)) * 100));

  const pots = useMemo(() => computePokerPots(gameState), [gameState]);
  const distributed = useMemo(() => distributeSeatsAroundTable(orderedSeats), [orderedSeats]);
  const hasSideFlanks = distributed.left.length > 0 || distributed.right.length > 0;

  const primaryWinnerId = showdown?.winnerIds?.[0];
  const primaryWinnerRes = primaryWinnerId ? showdown?.results?.[primaryWinnerId] : undefined;

  return (
    <div
      className="poker-wood-stage relative flex h-full w-full flex-1 min-h-0 flex-col justify-between overflow-hidden px-4 pt-3 pb-4 text-amber-50 select-none sm:px-6 lg:px-8"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 48%, rgba(85, 25, 14, 0.25), rgba(14, 4, 2, 0.78)), url(${mahoganyBackdropUrl})`,
      }}
    >
      {/* 1. OPEN STUDIO TOP HUD (clears fixed top-left MENÜ button via pl-28 sm:pl-32) */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1440px] shrink-0 flex-col gap-1.5 pl-28 sm:pl-32">
        <div className="flex h-10 items-center justify-between gap-4 border-b border-[#D4AF37]/30 pb-2">
          <div className="flex items-center gap-3 sm:gap-4 leading-none">
            <span className="font-casino text-sm sm:text-base font-black tracking-wide text-[#FDE68A] uppercase whitespace-nowrap">
              Hand #{handNumber}/{maxHands}
            </span>
            <span className="h-3.5 w-px bg-[#D4AF37]/35" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-bold tracking-wider text-amber-100/80 uppercase whitespace-nowrap tabular-nums">
              Blinds {smallBlind}/{bigBlind} €
            </span>
            <span className="h-3.5 w-px bg-[#D4AF37]/35" aria-hidden="true" />
            <span className="rounded-full border border-[#D4AF37]/50 bg-[#2A100A]/80 px-3 py-1 text-xs font-black tracking-widest text-[#FDE047] uppercase">
              {POKER_PHASE_LABELS[phase]}
            </span>
          </div>

          <div className="hidden min-w-0 flex-1 justify-center lg:flex">
            <span className="font-casino truncate text-base font-bold tracking-wide text-amber-100/95">
              {gameState.lastActionText || POKER_PHASE_LABELS[phase]}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3 leading-none">
            {phase !== 'game_over' && (
              <span
                className={`font-casino inline-flex items-center gap-1.5 text-xl sm:text-2xl font-black leading-none tabular-nums ${
                  timeLeft <= 6 ? 'animate-pulse text-rose-400' : 'text-[#FDE68A]'
                }`}
              >
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{timeLeft}s</span>
              </span>
            )}
          </div>
        </div>

        {/* Sleek Timer Bar */}
        {phase !== 'game_over' && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-black/45">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-linear ${
                timeLeft <= 6
                  ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                  : 'bg-gradient-to-r from-amber-600 via-amber-400 to-emerald-400'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        )}
      </header>

      {/* 2. CENTRAL CASINO ARENA: TOP SEATS -> FLANKS + FELT TABLE -> BOTTOM SEATS */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 flex-col justify-evenly gap-3 py-2">
        {/* Top Row Seats */}
        {distributed.top.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 px-2">
            {distributed.top.map((pid) => {
              const p = playerMap.get(pid);
              return p ? (
                <PokerSeatPlate
                  key={pid}
                  pid={pid}
                  player={p}
                  gameState={gameState}
                  winningCardSet={winningCardSet}
                />
              ) : null;
            })}
          </div>
        )}

        {/* Middle Stage: Optional Left/Right Seats + Luxury Emerald Felt Table */}
        <div
          className={`flex min-h-0 items-center justify-center gap-4 px-1 ${
            hasSideFlanks ? 'w-full' : 'w-full max-w-5xl mx-auto'
          }`}
        >
          {distributed.left.map((pid) => {
            const p = playerMap.get(pid);
            return p ? (
              <div key={pid} className="hidden lg:flex shrink-0">
                <PokerSeatPlate
                  pid={pid}
                  player={p}
                  gameState={gameState}
                  winningCardSet={winningCardSet}
                  compact
                />
              </div>
            ) : null;
          })}

          {/* Emerald Felt Poker Table */}
          <div className="poker-felt-rail w-full max-w-4xl rounded-[44px] sm:rounded-[84px] p-2.5 sm:p-3.5">
            <div className="poker-felt-table flex flex-col items-center justify-center gap-3 sm:gap-4 rounded-[36px] sm:rounded-[74px] px-4 py-5 sm:px-8 sm:py-7">
              <div className="poker-felt-inner-line" aria-hidden="true" />

              {/* Pot & Side-Pots Display */}
              <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5">
                <div className="poker-pot-glow inline-flex items-center gap-2.5 rounded-full border border-[#D4AF37]/55 bg-[#022015]/85 px-4 py-1.5">
                  <PokerChipStack />
                  <span className="text-xs font-bold tracking-widest text-emerald-200/80 uppercase">
                    POT
                  </span>
                  <span className="font-casino text-xl sm:text-2xl font-black tabular-nums text-[#FEF08A]">
                    {formatEuro(pot)}
                  </span>
                </div>

                {pots.length > 1 &&
                  pots.map((slice) => (
                    <span
                      key={slice.label}
                      className="rounded-full border border-emerald-300/30 bg-black/40 px-3 py-1 text-xs font-bold tabular-nums text-emerald-100"
                    >
                      {slice.label}: {formatEuro(slice.amount)}
                    </span>
                  ))}
              </div>

              {/* 5 Community Cards */}
              <div className="relative z-10 flex items-center justify-center gap-2 sm:gap-3.5 lg:gap-4 py-1">
                {Array.from({ length: 5 }, (_, idx) => {
                  const card = communityCards[idx];
                  if (!card) return <PokerEmptySlot key={idx} size="xl" />;
                  return (
                    <PokerPlayingCard
                      key={`${card.suit}-${card.rank}-${idx}`}
                      card={card}
                      size="xl"
                      animateDeal
                      highlighted={winningCardSet.has(`${card.suit}:${card.rank}`)}
                    />
                  );
                })}
              </div>

              {/* Showdown Banner (zero overlap with community cards) */}
              {phase === 'showdown' && showdown && (
                <div className="poker-showdown-sheen relative z-10 flex w-full max-w-2xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-[#FDE047]/65 bg-[#120603]/88 px-4 py-2.5 shadow-xl">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-5 w-5 shrink-0 text-[#FDE047]" aria-hidden="true" />
                    <div className="leading-tight">
                      <div className="font-casino text-sm sm:text-base font-black text-[#FEF08A] uppercase">
                        {showdown.winnerIds
                          .map((id) => playerMap.get(id)?.name || 'Spieler')
                          .join(' & ')}{' '}
                        {showdown.winnerIds.length > 1 ? 'TEILEN POT' : 'GEWINNT'}
                      </div>
                      <div className="text-xs font-bold text-emerald-200">
                        {primaryWinnerRes?.handName || 'Hand'} •{' '}
                        <span className="text-[#FDE68A] tabular-nums">
                          +{formatEuro(showdown.potTotal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!showdown.wonByFold &&
                    primaryWinnerRes?.bestCards &&
                    primaryWinnerRes.bestCards.length > 0 && (
                      <div className="flex items-center gap-1 border-l border-[#D4AF37]/30 pl-3">
                        {primaryWinnerRes.bestCards.map((c, idx) => (
                          <PokerPlayingCard
                            key={`win-${c.suit}-${c.rank}-${idx}`}
                            card={c}
                            size="xs"
                            highlighted
                          />
                        ))}
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>

          {distributed.right.map((pid) => {
            const p = playerMap.get(pid);
            return p ? (
              <div key={pid} className="hidden lg:flex shrink-0">
                <PokerSeatPlate
                  pid={pid}
                  player={p}
                  gameState={gameState}
                  winningCardSet={winningCardSet}
                  compact
                />
              </div>
            ) : null;
          })}
        </div>

        {/* Bottom Row Seats (+ responsive fallback for flank seats below lg) */}
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 px-2">
          {hasSideFlanks &&
            [...distributed.left, ...distributed.right].map((pid) => {
              const p = playerMap.get(pid);
              return p ? (
                <div key={`sm-${pid}`} className="flex lg:hidden">
                  <PokerSeatPlate
                    pid={pid}
                    player={p}
                    gameState={gameState}
                    winningCardSet={winningCardSet}
                  />
                </div>
              ) : null;
            })}
          {distributed.bottom.map((pid) => {
            const p = playerMap.get(pid);
            return p ? (
              <PokerSeatPlate
                key={pid}
                pid={pid}
                player={p}
                gameState={gameState}
                winningCardSet={winningCardSet}
              />
            ) : null;
          })}
        </div>
      </div>
    </div>
  );
}
