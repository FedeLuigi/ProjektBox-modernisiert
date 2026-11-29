import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import type {
  CardSuit,
  PokerCard,
  PokerShowdownPlayerResult,
  PokerShowdownSummary,
  TexasHoldemMove,
  TexasHoldemState,
} from '@projektbox/shared/types';
import type { GameRendererProps } from '../types';
import {
  playErrorSound,
  playMoveSound,
  playScoreSound,
  playWinSound,
  triggerHapticFeedback,
} from '../../utils/soundEffects';
import './poker/poker.css';
import { PokerTvTable } from './poker/PokerTvTable';
import { PokerController } from './poker/PokerController';

export type {
  CardSuit,
  PokerCard,
  PokerShowdownPlayerResult,
  PokerShowdownSummary,
  TexasHoldemState,
};

const EMPTY_POKER_CARDS: PokerCard[] = [];

export function TexasHoldemBoard({
  gameState,
  myPlayer,
  allPlayers,
  onMove,
  disabled,
}: GameRendererProps<TexasHoldemState, TexasHoldemMove>) {
  const isTvScreen = Boolean(myPlayer?.isTvScreen);
  const myId = myPlayer?.id || '';

  const phase = gameState?.phase ?? 'preflop';
  const handNumber = gameState?.handNumber ?? 1;
  const bigBlind = gameState?.bigBlind ?? 20;
  const currentBet = gameState?.currentBet ?? 0;
  const minRaiseDelta = gameState?.minRaiseDelta ?? bigBlind;
  const seatOrder = gameState?.seatOrder;
  const showdown = gameState?.showdown;
  const holeCardsMap = gameState?.holeCards;
  const phaseEndsAt = gameState?.phaseEndsAt;
  const activeHandIds = gameState?.activeHandIds ?? [];
  const foldedSet = useMemo(() => new Set(gameState?.foldedIds ?? []), [gameState?.foldedIds]);
  const allInSet = useMemo(() => new Set(gameState?.allInIds ?? []), [gameState?.allInIds]);

  const [isCardsHidden, setIsCardsHidden] = useState(false);
  const [timeLeft, setTimeLeft] = useState(() =>
    phaseEndsAt ? Math.max(0, Math.ceil((phaseEndsAt - Date.now()) / 1000)) : 0
  );

  const myBalance = gameState?.balances?.[myId] ?? 0;
  const myStreetBet = gameState?.streetBets?.[myId] ?? 0;
  const toCall = Math.max(0, currentBet - myStreetBet);
  const maxStreetBet = myStreetBet + myBalance;
  const minRaiseTarget = Math.min(maxStreetBet, currentBet + minRaiseDelta);

  const [customRaiseTarget, setCustomRaiseTarget] = useState<number>(minRaiseTarget);
  const effectiveRaiseTarget = Math.max(
    minRaiseTarget,
    Math.min(maxStreetBet, customRaiseTarget)
  );

  const sentTimeoutRef = useRef<{ key: string; sentAt: number } | null>(null);
  const lastSoundTurnRef = useRef<string | null>(null);
  const lastShowdownSoundHandRef = useRef<number | null>(null);

  // Zug-Timer & automatischer Phasenfortschritt (auch bei AFK)
  useEffect(() => {
    if (!phaseEndsAt || phase === 'game_over') return;
    const key = `${handNumber}:${phase}:${gameState?.currentTurn}:${phaseEndsAt}`;

    const syncTimer = () => {
      const remainingMs = phaseEndsAt - Date.now();
      setTimeLeft(Math.max(0, Math.ceil(remainingMs / 1000)));

      if (
        !isTvScreen &&
        !disabled &&
        remainingMs <= 0 &&
        (!sentTimeoutRef.current ||
          sentTimeoutRef.current.key !== key ||
          Date.now() - sentTimeoutRef.current.sentAt >= 1600)
      ) {
        sentTimeoutRef.current = { key, sentAt: Date.now() };
        onMove({ type: 'time_up' });
      }
    };

    const initId = setTimeout(syncTimer, 0);
    const interval = setInterval(syncTimer, 250);
    return () => {
      clearTimeout(initId);
      clearInterval(interval);
    };
  }, [phaseEndsAt, phase, handNumber, gameState?.currentTurn, isTvScreen, disabled, onMove]);

  // Dezenter Sound + Haptik wenn man an der Reihe ist
  useEffect(() => {
    if (isTvScreen || phase === 'showdown' || phase === 'game_over') return;
    const turnKey = `${handNumber}:${phase}:${gameState?.currentTurn}`;
    if (gameState?.currentTurn === myId && lastSoundTurnRef.current !== turnKey) {
      lastSoundTurnRef.current = turnKey;
      playScoreSound(1);
      triggerHapticFeedback(12);
    }
  }, [gameState?.currentTurn, handNumber, phase, isTvScreen, myId]);

  // Showdown Win/Loss Sound & Confetti einmal pro Hand
  useEffect(() => {
    if (phase !== 'showdown' || !gameState?.showdown) return;
    if (lastShowdownSoundHandRef.current === gameState.showdown.handNumber) return;
    lastShowdownSoundHandRef.current = gameState.showdown.handNumber;

    if (isTvScreen) {
      if (gameState.showdown.winnerIds.length > 0) {
        playWinSound();
        confetti({
          particleCount: 75,
          spread: 75,
          origin: { y: 0.58 },
          colors: ['#FBBF24', '#FDE047', '#34D399', '#FB7185'],
          disableForReducedMotion: true,
        });
      }
      return;
    }

    const myRes = gameState.showdown.results[myId];
    if (!myRes) return;
    if (myRes.isWinner) {
      playWinSound();
      triggerHapticFeedback([18, 35, 25]);
      confetti({
        particleCount: 70,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#FBBF24', '#FDE047', '#34D399', '#FB7185'],
        disableForReducedMotion: true,
      });
    } else if (!myRes.folded && myRes.netProfit < 0) {
      playErrorSound();
    }
  }, [phase, isTvScreen, gameState?.showdown, myId]);

  const myHoleCards = useMemo(
    () => (holeCardsMap && holeCardsMap[myId]) || EMPTY_POKER_CARDS,
    [holeCardsMap, myId]
  );

  const playerMap = useMemo(
    () => new Map(allPlayers.map((p) => [p.id, p])),
    [allPlayers]
  );

  const orderedSeats = useMemo(() => {
    const order = seatOrder?.length ? seatOrder : allPlayers.map((p) => p.id);
    return order.filter((id) => playerMap.has(id));
  }, [seatOrder, allPlayers, playerMap]);

  const winningCardSet = useMemo(() => {
    const set = new Set<string>();
    if (phase === 'showdown' && showdown && !showdown.wonByFold) {
      for (const wid of showdown.winnerIds) {
        const cards = showdown.results[wid]?.bestCards || [];
        for (const c of cards) {
          set.add(`${c.suit}:${c.rank}`);
        }
      }
    }
    return set;
  }, [phase, showdown]);

  if (!gameState) {
    return null;
  }

  const isMyTurn =
    !isTvScreen &&
    phase !== 'showdown' &&
    phase !== 'game_over' &&
    gameState.currentTurn === myId &&
    activeHandIds.includes(myId) &&
    !foldedSet.has(myId) &&
    !allInSet.has(myId);

  const canRaise = isMyTurn && maxStreetBet > currentBet && myBalance > toCall;

  const triggerPokerAction = (
    action: 'fold' | 'check' | 'call' | 'raise' | 'all_in',
    targetBet?: number
  ) => {
    if (!isMyTurn || disabled) return;
    playMoveSound();
    triggerHapticFeedback(10);
    onMove({ type: 'poker_action', action, targetBet });
  };

  if (isTvScreen) {
    return (
      <PokerTvTable
        gameState={gameState}
        orderedSeats={orderedSeats}
        playerMap={playerMap}
        winningCardSet={winningCardSet}
        timeLeft={timeLeft}
      />
    );
  }

  return (
    <PokerController
      gameState={gameState}
      myPlayer={myPlayer}
      orderedSeats={orderedSeats}
      playerMap={playerMap}
      winningCardSet={winningCardSet}
      timeLeft={timeLeft}
      isMyTurn={isMyTurn}
      canRaise={canRaise}
      toCall={toCall}
      myBalance={myBalance}
      myStreetBet={myStreetBet}
      maxStreetBet={maxStreetBet}
      minRaiseTarget={minRaiseTarget}
      effectiveRaiseTarget={effectiveRaiseTarget}
      myHoleCards={myHoleCards}
      isCardsHidden={isCardsHidden}
      onToggleCardsHidden={() => setIsCardsHidden((prev) => !prev)}
      onChangeRaiseTarget={setCustomRaiseTarget}
      onAction={triggerPokerAction}
      onNextRound={() => onMove({ type: 'next_round' })}
      disabled={disabled}
    />
  );
}
