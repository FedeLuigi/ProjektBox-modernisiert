import { useMemo } from 'react';
import { Clock, Eye, EyeOff, Trophy } from 'lucide-react';
import type { Player, PokerCard, TexasHoldemState } from '@projektbox/shared/types';
import {
  evaluateBestPokerHand,
  POKER_PHASE_LABELS,
  SHOWDOWN_DURATION_MS,
} from '@projektbox/shared/utils';
import mahoganyBackdropUrl from '../../../assets/textures/roulette/mahogany_backdrop.jpg';
import { Avatar } from '../../../components/Avatar';
import {
  PokerChipStack,
  PokerEmptySlot,
  PokerPlayingCard,
  computePokerPots,
  formatEuro,
} from './PokerCard';
import { PokerActionControls } from './PokerActionControls';

interface PokerControllerProps {
  gameState: TexasHoldemState;
  myPlayer: Player;
  orderedSeats: string[];
  playerMap: Map<string, Player>;
  winningCardSet: Set<string>;
  timeLeft: number;
  isMyTurn: boolean;
  canRaise: boolean;
  toCall: number;
  myBalance: number;
  myStreetBet: number;
  maxStreetBet: number;
  minRaiseTarget: number;
  effectiveRaiseTarget: number;
  myHoleCards: PokerCard[];
  isCardsHidden: boolean;
  onToggleCardsHidden: () => void;
  onChangeRaiseTarget: (target: number) => void;
  onAction: (action: 'fold' | 'check' | 'call' | 'raise' | 'all_in', targetBet?: number) => void;
  onNextRound: () => void;
  disabled?: boolean;
}

const EMPTY_CARDS: PokerCard[] = [];

export function PokerController({
  gameState,
  myPlayer,
  orderedSeats,
  playerMap,
  winningCardSet,
  timeLeft,
  isMyTurn,
  canRaise,
  toCall,
  myBalance,
  myStreetBet,
  maxStreetBet,
  minRaiseTarget,
  effectiveRaiseTarget,
  myHoleCards,
  isCardsHidden,
  onToggleCardsHidden,
  onChangeRaiseTarget,
  onAction,
  onNextRound,
  disabled,
}: PokerControllerProps) {
  const myId = myPlayer?.id || '';
  const phase = gameState.phase ?? 'preflop';
  const handNumber = gameState.handNumber ?? 1;
  const maxHands = gameState.maxHands ?? 10;
  const smallBlind = gameState.smallBlind ?? 10;
  const bigBlind = gameState.bigBlind ?? 20;
  const pot = gameState.pot ?? 0;
  const currentBet = gameState.currentBet ?? 0;
  const communityCards = gameState.communityCards ?? EMPTY_CARDS;
  const activeHandIds = gameState.activeHandIds ?? [];
  const foldedSet = useMemo(() => new Set(gameState.foldedIds ?? []), [gameState.foldedIds]);
  const nextReadyIds = gameState.nextReadyIds ?? [];
  const isNextReady = nextReadyIds.includes(myId);
  const eligibleNextCount = Math.max(1, activeHandIds.length);
  const showdown = gameState.showdown;

  const myHandName = useMemo(
    () => evaluateBestPokerHand([...myHoleCards, ...communityCards])?.name ?? '',
    [myHoleCards, communityCards]
  );

  const pots = useMemo(() => computePokerPots(gameState), [gameState]);
  const otherSeats = useMemo(
    () => orderedSeats.filter((pid) => pid !== myId),
    [orderedSeats, myId]
  );

  const totalPhaseSec =
    phase === 'showdown' ? Math.round(SHOWDOWN_DURATION_MS / 1000) : gameState.turnDuration || 30;
  const timerPct = Math.max(0, Math.min(100, (timeLeft / Math.max(1, totalPhaseSec)) * 100));

  const amInHand = activeHandIds.includes(myId);
  const amFolded = foldedSet.has(myId);
  const myShowdownRes = phase === 'showdown' ? showdown?.results?.[myId] : undefined;
  const currentTurnName = playerMap.get(gameState.currentTurn || '')?.name || 'Mitspieler';

  return (
    <div
      className="poker-wood-stage relative flex h-full w-full flex-1 min-h-0 flex-col justify-between overflow-hidden pt-[max(0.45rem,env(safe-area-inset-top))] pr-[max(0.65rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.65rem,env(safe-area-inset-left))] text-amber-50 select-none"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 42%, rgba(85, 25, 14, 0.25), rgba(14, 4, 2, 0.84)), url(${mahoganyBackdropUrl})`,
      }}
    >
      <div className="mx-auto flex h-full w-full max-w-5xl min-h-0 flex-col justify-between gap-2">
        {/* 1. OPEN TOP STRIP (clears floating MENÜ button on top-left) */}
        <header className="flex shrink-0 flex-col gap-1">
          <div className="flex min-h-10 items-center justify-between gap-2 border-b border-[#D4AF37]/30 pr-1 pl-28 sm:pl-30 leading-none">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-casino text-xs sm:text-sm font-black text-[#FDE68A] uppercase whitespace-nowrap">
                Hand {handNumber}/{maxHands}
              </span>
              <span className="text-[11px] font-bold text-amber-100/70 tabular-nums whitespace-nowrap">
                {smallBlind}/{bigBlind} €
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-full border border-[#D4AF37]/45 bg-[#2A100A]/85 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-[#FDE047] uppercase">
                {POKER_PHASE_LABELS[phase]}
              </span>
              {phase !== 'game_over' && (
                <span
                  className={`font-casino inline-flex items-center gap-1 text-base font-black leading-none tabular-nums ${
                    isMyTurn && timeLeft <= 6 ? 'animate-pulse text-rose-400' : 'text-[#FDE68A]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{timeLeft}s</span>
                </span>
              )}
            </div>
          </div>

          {phase !== 'game_over' && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-black/45">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ease-linear ${
                  isMyTurn && timeLeft <= 6
                    ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                    : 'bg-gradient-to-r from-amber-600 via-amber-400 to-emerald-400'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          )}
        </header>

        {/* 2. MAIN TWO-ZONE BODY (Portrait vertical / Landscape right-handed 2-column) */}
        <div className="poker-ctrl-grid flex flex-1 min-h-0 flex-col justify-between gap-2 lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-5">
          {/* LEFT / TOP ZONE: Opponents + Community Felt + My Private Hole Cards */}
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5 sm:gap-2.5">
            {/* Compact Opponents Strip */}
            <div className="flex items-center justify-center gap-1.5 overflow-x-auto px-1 py-0.5 no-scrollbar">
              {otherSeats.map((pid) => {
                const p = playerMap.get(pid);
                if (!p) return null;
                const bal = gameState.balances?.[pid] ?? 0;
                const isFolded = foldedSet.has(pid) || !activeHandIds.includes(pid);
                const isTurn = gameState.currentTurn === pid && phase !== 'showdown';
                const isDealer = gameState.dealerId === pid;
                const isSb = gameState.smallBlindId === pid;
                const isBb = gameState.bigBlindId === pid;
                const lastAct = gameState.lastActions?.[pid];
                const showdownRes = phase === 'showdown' ? showdown?.results?.[pid] : undefined;
                const shownCards = gameState.holeCards?.[pid];

                return (
                  <div
                    key={pid}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2 py-1 backdrop-blur-sm ${
                      showdownRes?.isWinner
                        ? 'border-[#FDE047]/80 bg-amber-500/20'
                        : isTurn
                          ? 'border-emerald-400/75 bg-emerald-500/18'
                          : 'border-[#D4AF37]/25 bg-black/35'
                    } ${isFolded && !showdownRes?.isWinner ? 'opacity-45' : ''}`}
                  >
                    <Avatar config={p.avatar} size={20} />
                    <div className="leading-tight">
                      <div className="flex items-center gap-1 text-[10px] font-bold uppercase">
                        <span className="max-w-[60px] truncate text-amber-50">{p.name}</span>
                        {isDealer && (
                          <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#FDE047] text-[8px] font-black text-[#1B0704]">
                            D
                          </span>
                        )}
                        {isSb && <span className="text-[9px] font-bold text-sky-300">SB</span>}
                        {isBb && <span className="text-[9px] font-bold text-pink-300">BB</span>}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] tabular-nums">
                        <span className="font-bold text-[#FDE68A]">{formatEuro(bal)}</span>
                        {(showdownRes?.wonAmount
                          ? `+${formatEuro(showdownRes.wonAmount)}`
                          : lastAct) && (
                          <span className="text-emerald-200/85">
                            {showdownRes?.wonAmount
                              ? `+${formatEuro(showdownRes.wonAmount)}`
                              : lastAct}
                          </span>
                        )}
                      </div>
                    </div>
                    {shownCards && shownCards.length === 2 && (
                      <div className="flex items-center gap-0.5 pl-0.5">
                        {shownCards.map((c, idx) => (
                          <PokerPlayingCard
                            key={`${c.suit}-${c.rank}-${idx}`}
                            card={c}
                            size="xs"
                            highlighted={winningCardSet.has(`${c.suit}:${c.rank}`)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Emerald Felt Community Board */}
            <div className="poker-felt-rail rounded-[24px] sm:rounded-[32px] p-1.5 sm:p-2">
              <div className="poker-felt-table poker-ctrl-compact-felt flex flex-col items-center justify-center gap-2 rounded-[18px] sm:rounded-[26px] px-2.5 py-3 sm:px-4 sm:py-4">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#022015]/85 px-3 py-0.5 text-xs">
                    <PokerChipStack compact />
                    <span className="font-bold text-emerald-200/80 uppercase">POT</span>
                    <span className="font-casino font-black tabular-nums text-[#FEF08A]">
                      {formatEuro(pot)}
                    </span>
                  </div>

                  {pots.length > 1 && (
                    <span className="rounded-full border border-emerald-300/30 bg-black/40 px-2 py-0.5 text-[10px] font-bold text-emerald-100 tabular-nums">
                      +{pots.length - 1} Side-Pot{pots.length > 2 ? 's' : ''}
                    </span>
                  )}

                  {phase === 'showdown' && showdown ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black text-[#FEF08A] uppercase">
                      <Trophy className="h-3.5 w-3.5 text-[#FDE047]" aria-hidden="true" />
                      <span>
                        {showdown.winnerIds
                          .map((id) => playerMap.get(id)?.name || 'Spieler')
                          .join(' & ')}{' '}
                        (+{formatEuro(showdown.potTotal)})
                      </span>
                    </span>
                  ) : (
                    gameState.lastActionText && (
                      <span className="max-w-[200px] truncate text-[11px] font-semibold text-emerald-100/85">
                        {gameState.lastActionText}
                      </span>
                    )
                  )}
                </div>

                {/* 5 Community Cards */}
                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  {Array.from({ length: 5 }, (_, idx) => {
                    const card = communityCards[idx];
                    if (!card) return <PokerEmptySlot key={idx} size="md" />;
                    return (
                      <PokerPlayingCard
                        key={`${card.suit}-${card.rank}-${idx}`}
                        card={card}
                        size="md"
                        animateDeal
                        highlighted={winningCardSet.has(`${card.suit}:${card.rank}`)}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* My Private Hole Cards + Live Hand + Cover Toggle */}
            <div className="flex items-center justify-between gap-2.5 border-t border-[#D4AF37]/25 pt-1.5">
              {amInHand ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0">
                      {[0, 1].map((idx) => (
                        <PokerPlayingCard
                          key={idx}
                          card={myHoleCards[idx]}
                          faceDown={isCardsHidden && phase !== 'showdown'}
                          size="md"
                          dimmed={amFolded}
                          highlighted={
                            myHoleCards[idx]
                              ? winningCardSet.has(
                                  `${myHoleCards[idx].suit}:${myHoleCards[idx].rank}`
                                )
                              : false
                          }
                        />
                      ))}
                    </div>

                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-xs sm:text-sm font-black tracking-wide text-emerald-200 uppercase">
                        {amFolded
                          ? 'AUSGESTIEGEN'
                          : isCardsHidden && phase !== 'showdown'
                            ? 'VERDECKT'
                            : myHandName || 'DEINE HAND'}
                      </span>
                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <span className="font-casino font-black text-[#FDE68A]">
                          {formatEuro(myBalance)}
                        </span>
                        {myStreetBet > 0 && (
                          <span className="text-amber-100/75">
                            Einsatz: {formatEuro(myStreetBet)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {phase !== 'showdown' && (
                    <button
                      type="button"
                      onClick={onToggleCardsHidden}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#2A100A]/85 px-3 text-xs font-bold tracking-wider text-amber-100 uppercase transition-colors hover:border-[#FDE047] hover:bg-[#3D1810] active:scale-[0.98] cursor-pointer"
                    >
                      {isCardsHidden ? (
                        <>
                          <Eye className="h-4 w-4 text-[#FDE047]" aria-hidden="true" />
                          <span>ZEIGEN</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-4 w-4 text-amber-200/85" aria-hidden="true" />
                          <span>VERDECKEN</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              ) : (
                <div className="flex w-full items-center justify-between py-2">
                  <span className="text-xs font-bold tracking-wider text-amber-100/65 uppercase">
                    ZUSCHAUERMODUS
                  </span>
                  <span className="font-casino text-sm font-black tabular-nums text-[#FDE68A]">
                    {formatEuro(myBalance)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT / BOTTOM THUMB ZONE */}
          <PokerActionControls
            phase={phase}
            handNumber={handNumber}
            maxHands={maxHands}
            smallBlind={smallBlind}
            bigBlind={bigBlind}
            pot={pot}
            currentBet={currentBet}
            isMyTurn={isMyTurn}
            canRaise={canRaise}
            toCall={toCall}
            myBalance={myBalance}
            maxStreetBet={maxStreetBet}
            minRaiseTarget={minRaiseTarget}
            effectiveRaiseTarget={effectiveRaiseTarget}
            currentTurnName={currentTurnName}
            myShowdownRes={myShowdownRes}
            isNextReady={isNextReady}
            nextReadyCount={nextReadyIds.length}
            eligibleNextCount={eligibleNextCount}
            onChangeRaiseTarget={onChangeRaiseTarget}
            onAction={onAction}
            onNextRound={onNextRound}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
}
