import { Suspense, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Clock, Loader2, LogOut, Menu, Pencil, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { Lobby } from '@projektbox/shared/types';
import {
  Avatar,
  BackgroundCometCanvas,
  HeaderStatusOverlay,
  MatchPodium,
  OpenButton,
  clientGameRegistry,
  getGameStageBgClass,
  socketService,
} from '@projektbox/ui';

interface TvGameViewProps {
  lobby: Lobby;
  gameTitle?: string;
  onLeave: () => void;
}

export function TvGameView({
  lobby: initialLobby,
  gameTitle,
  onLeave,
}: TvGameViewProps) {
  const [lobby, setLobby] = useState<Lobby>(initialLobby);
  const [rematchRequested, setRematchRequested] = useState(false);
  const [isZombieMenuOpen, setIsZombieMenuOpen] = useState(false);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);

  const gameMenuHeadingId = useId();
  const zombieMenuHeadingId = useId();
  const gameOverHeadingId = useId();
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const wasMenuOpenRef = useRef(false);
  const lastFocusedBeforeMenuRef = useRef<HTMLElement | null>(null);

  const gameState = lobby.gameState;
  const isDrawAndGuess = lobby.gameId === 'draw-and-guess';
  const isStadtLandFluss = lobby.gameId === 'stadt-land-fluss';
  const isRoulette = lobby.gameId === 'roulette';
  const isTexasHoldem = lobby.gameId === 'texas-holdem';
  const isZombieSurvival = lobby.gameId === 'zombie-survival';
  const isGoldMiner = lobby.gameId === 'gold-miner';
  const isFullScreenGame = isZombieSurvival || isGoldMiner;
  const isMoneyGame = isRoulette || isTexasHoldem;
  const activePlayers = lobby.players.filter((p) => !p.isTvScreen);
  const player1 = activePlayers[0];
  const player2 = activePlayers[1];

  const isGameOver = gameState?.status === 'won' || gameState?.status === 'draw';
  const isRoundOver = gameState?.roundStatus === 'round_over' || gameState?.phase === 'round_over';
  const winner = activePlayers.find((p) => p.id === gameState?.winnerId);

  const activeEndsAt = gameState?.phaseEndsAt ?? gameState?.roundEndsAt;
  const [timeLeft, setTimeLeft] = useState(() => {
    if (!activeEndsAt) return 60;
    return Math.max(0, Math.ceil((activeEndsAt - Date.now()) / 1000));
  });

  useEffect(() => {
    if (!activeEndsAt || gameState?.status !== 'playing') return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.ceil((activeEndsAt - Date.now()) / 1000));
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 500);
    return () => clearInterval(interval);
  }, [activeEndsAt, gameState?.status]);

  useEffect(() => {
    setLobby(initialLobby);
  }, [initialLobby]);

  useEffect(() => {
    const unsubState = socketService.onGameState(({ gameState: newState, status, lobby: updatedLobby }) => {
      setLobby((prev) => ({
        ...prev,
        ...updatedLobby,
        gameState: newState,
        status: status as Lobby['status'],
      }));
    });

    const unsubStarted = socketService.onGameStarted(({ lobby: updatedLobby }) => {
      setRematchRequested(false);
      setLobby(updatedLobby);
    });

    const unsubRestart = socketService.onGameRestarted(({ lobby: updatedLobby }) => {
      setRematchRequested(false);
      setLobby(updatedLobby);
    });

    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updatedLobby }) => {
      setLobby((prev) => ({ ...prev, ...updatedLobby }));
    });

    const unsubSync = socketService.onStateSync(({ lobby: syncedLobby }) => {
      setLobby(syncedLobby);
    });

    return () => {
      unsubState();
      unsubStarted();
      unsubRestart();
      unsubUpdated();
      unsubSync();
    };
  }, []);

  const handleSimulatedRematch = async () => {
    if (rematchRequested) return;
    setRematchRequested(true);
    try {
      await socketService.requestRematch();
    } catch {
      setRematchRequested(false);
    }
  };

  const hasOpenMenu = !isGameOver && (isGameMenuOpen || isZombieMenuOpen);
  const hasActiveDialog = isGameOver || hasOpenMenu;

  // TV-Fokus beim Öffnen/Schließen von Spielmenüs und beim Spielende-Overlay sauber führen
  useEffect(() => {
    if (isGameOver) {
      wasMenuOpenRef.current = false;
      lastFocusedBeforeMenuRef.current = null;
      const timer = window.setTimeout(() => {
        const dialogs = Array.from(
          document.querySelectorAll<HTMLElement>('[role="dialog"][data-tv-scope="modal"]')
        ).filter((el) => !el.closest('[inert]') && !el.closest('[aria-hidden="true"]'));
        const topDialog = dialogs[dialogs.length - 1];
        if (!topDialog) return;
        const target =
          topDialog.querySelector<HTMLElement>('[data-tv-autofocus="true"]:not([disabled])') ||
          topDialog.querySelector<HTMLElement>('button:not([disabled])');
        target?.focus({ preventScroll: true });
      }, 40);
      return () => window.clearTimeout(timer);
    }

    if (hasOpenMenu) {
      if (!wasMenuOpenRef.current) {
        const active = document.activeElement;
        lastFocusedBeforeMenuRef.current = active instanceof HTMLElement ? active : null;
        wasMenuOpenRef.current = true;
      }
      const timer = window.setTimeout(() => {
        const dialogs = Array.from(
          document.querySelectorAll<HTMLElement>('[role="dialog"][data-tv-scope="modal"]')
        ).filter((el) => !el.closest('[inert]') && !el.closest('[aria-hidden="true"]'));
        const topDialog = dialogs[dialogs.length - 1];
        if (!topDialog) return;
        const target =
          topDialog.querySelector<HTMLElement>('[data-tv-autofocus="true"]:not([disabled])') ||
          topDialog.querySelector<HTMLElement>('button:not([disabled])');
        target?.focus({ preventScroll: true });
      }, 40);
      return () => window.clearTimeout(timer);
    }

    if (wasMenuOpenRef.current) {
      wasMenuOpenRef.current = false;
      const prev = lastFocusedBeforeMenuRef.current;
      lastFocusedBeforeMenuRef.current = null;
      const timer = window.setTimeout(() => {
        if (prev && prev.isConnected && !(prev as HTMLButtonElement).disabled) {
          prev.focus({ preventScroll: true });
          return;
        }
        const fallback = stageContainerRef.current?.querySelector<HTMLElement>(
          'button:not([disabled])'
        );
        fallback?.focus({ preventScroll: true });
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [hasOpenMenu, isGameOver]);

  // Escape / TV-Zurück schließt zuerst das geöffnete TV-Spielmenü statt den TV-Screen zu verlassen
  useEffect(() => {
    if (!hasOpenMenu) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isTextInput =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
      const isBack =
        e.key === 'Escape' ||
        e.key === 'GoBack' ||
        e.key === 'BrowserBack' ||
        e.keyCode === 27 ||
        e.keyCode === 10009 ||
        e.keyCode === 461 ||
        ((e.key === 'Backspace' || e.keyCode === 8) && !isTextInput);

      if (!isBack) return;
      e.preventDefault();
      e.stopPropagation();

      if (isGameMenuOpen) {
        setIsGameMenuOpen(false);
      } else if (isZombieMenuOpen) {
        setIsZombieMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [hasOpenMenu, isGameMenuOpen, isZombieMenuOpen]);

  const BoardComponent = clientGameRegistry.get(lobby.gameId);

  return (
    <div
      data-tv-scope="modal"
      className={`fixed inset-0 z-50 flex w-full flex-col justify-between overflow-hidden text-white select-none animate-fade-in ${
        !isGameOver ? getGameStageBgClass(lobby.gameId) : 'bg-[#090A0F]'
      }`}
    >
      {isGameOver && <BackgroundCometCanvas opacity={0.85} />}

      <div
        ref={stageContainerRef}
        inert={hasActiveDialog}
        aria-hidden={hasActiveDialog}
        className={`${
          isFullScreenGame || isRoulette || isTexasHoldem || isStadtLandFluss || isDrawAndGuess
            ? 'relative z-10 flex flex-1 min-h-0 w-full h-full flex-col justify-between'
            : 'safe-tv-shell relative z-10 flex flex-1 min-h-0 w-full flex-col justify-between max-w-[1600px] mx-auto px-4 lg:px-8 py-3'
        } ${hasActiveDialog ? 'pointer-events-none' : ''}`}
      >
        {/* Schwebendes TV-Menü für alle Standard-/Party-/Casino-Spiele */}
        {!isFullScreenGame && !isGameOver && (
          <button
            type="button"
            onClick={() => setIsGameMenuOpen(true)}
            aria-label="Spielmenü öffnen"
            className={`fixed top-[max(0.75rem,calc(env(safe-area-inset-top,0px)+0.5rem))] left-[max(0.75rem,calc(env(safe-area-inset-left,0px)+0.5rem))] z-40 inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs tracking-wider uppercase shadow-lg backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
              isRoulette || isTexasHoldem
                ? 'border-[#D4AF37]/75 bg-[#240A05]/90 font-serif font-bold text-amber-100 hover:border-[#FDE047] hover:text-[#FEF08A]'
                : isStadtLandFluss || isDrawAndGuess
                    ? 'border-[#1E3A8A]/35 bg-[#FAF6EE]/92 font-serif font-bold text-[#1E293B] hover:border-[#1E3A8A]'
                    : 'border-white/20 bg-[#0B1120]/85 font-arcade text-white hover:border-[#FBBF24] hover:text-[#FDE68A]'
            }`}
          >
            <Menu className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
            <span>MENÜ</span>
          </button>
        )}

        {/* Schwebender EXIT-TV-Button im Vollbild-Gold-Miner */}
        {isGoldMiner && !isGameOver && (
          <button
            type="button"
            onClick={onLeave}
            aria-label="Gold Miner TV verlassen"
            className="font-goldminer fixed bottom-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] left-[max(1rem,calc(env(safe-area-inset-left,0px)+0.75rem))] z-40 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#78350F] bg-[#B45309]/90 px-3.5 py-2 text-sm text-amber-100 shadow-lg backdrop-blur-sm transition-colors hover:bg-[#92400E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>EXIT TV</span>
          </button>
        )}

        {/* Schwebender OPTIONEN-Button oben rechts im Vollbild-Zombie-Spiel */}
        {isZombieSurvival && !isGameOver && (
          <button
            type="button"
            onClick={() => setIsZombieMenuOpen(true)}
            aria-label="Spielmenü öffnen"
            className="fixed top-[max(0.75rem,calc(env(safe-area-inset-top,0px)+0.5rem))] right-[max(0.75rem,calc(env(safe-area-inset-right,0px)+0.5rem))] left-auto z-40 self-end w-fit inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 border-t-2 border-t-[#EF4444] bg-[#0B1120]/90 px-3.5 py-2 font-arcade text-xs tracking-wider text-white uppercase backdrop-blur-md transition-colors hover:border-[#F59E0B] hover:text-[#FDE68A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#EF4444]" aria-hidden="true" />
            <span>OPTIONEN</span>
          </button>
        )}

        {/* 2. TV-BÜHNE */}
        {isDrawAndGuess ? (
          <main className="flex flex-1 min-h-0 flex-col lg:flex-row items-stretch lg:items-center justify-center gap-8 lg:gap-16 xl:gap-20 py-4 w-full max-w-6xl mx-auto">
            <div className="w-full lg:w-64 shrink-0">
              <div className="mb-5 text-center">
                <span className="font-arcade text-sm tracking-wider text-[#CBD5E1] uppercase">
                  SPIELER
                </span>
              </div>
              <div className="grid grid-cols-4 lg:grid-cols-2 gap-x-5 gap-y-6 max-h-[55vh] overflow-y-auto no-scrollbar p-3">
                {activePlayers.map((p, idx) => {
                  const isCurrentDrawer = p.id === gameState?.currentDrawerId;
                  const score = gameState?.scores?.[p.id] || 0;
                  return (
                    <div
                      key={p.id || idx}
                      className={`flex flex-col items-center gap-2 text-center min-w-0 transition-all duration-300 ${
                        isCurrentDrawer ? 'scale-110' : 'opacity-55 scale-95'
                      }`}
                    >
                      <div className="relative">
                        {isCurrentDrawer && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1.5 rounded-full bg-[#F472B6]/30 blur-md animate-pulse"
                          />
                        )}
                        <div
                          className={`relative rounded-full transition-all ${
                            isCurrentDrawer
                              ? 'ring-4 ring-[#F472B6] shadow-[0_0_24px_rgba(244,114,182,0.7)]'
                              : 'ring-2 ring-white/15'
                          }`}
                        >
                          <Avatar config={p.avatar} size={isCurrentDrawer ? 64 : 56} />
                        </div>
                        {isCurrentDrawer && (
                          <span
                            title="Zeichnet gerade"
                            className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#F472B6] text-white ring-2 ring-[#0F172A] shadow-md"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`font-arcade w-full truncate text-xs uppercase ${
                          isCurrentDrawer ? 'text-white' : 'text-[#CBD5E1]'
                        }`}
                      >
                        {p.name}
                      </span>
                      <span className="font-arcade text-[11px] text-[#FDE68A] uppercase">
                        {score} PKT
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col items-center justify-center max-w-2xl w-full">
              {!isRoundOver && !isGameOver && (
                <div className="mb-6 lg:mb-7 shrink-0 px-2 py-1 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
                  <div className="flex items-center justify-center gap-3">
                    <span className="font-arcade text-sm sm:text-base tracking-wider text-[#FBBF24] uppercase shrink-0">
                      {gameState?.categoryName || 'WORT'}
                    </span>
                    <span className="font-arcade text-base sm:text-xl tracking-[0.22em] text-white uppercase truncate">
                      {gameState?.roundStatus === 'choosing_word'
                        ? 'WORTWAHL...'
                        : gameState?.wordLength
                          ? Array.from({ length: gameState.wordLength }, () => '_').join(' ')
                          : '_ _ _ _'}
                    </span>
                  </div>
                  <span
                    className={`font-arcade shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm sm:text-base ${
                      timeLeft <= 10
                        ? 'border-[#F87171]/60 bg-[#EF4444]/20 text-[#FCA5A5]'
                        : 'border-white/20 bg-white/[0.06] text-white'
                    }`}
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>{timeLeft} S</span>
                  </span>
                </div>
              )}

              <div className="w-full flex-1 min-h-0 flex items-center justify-center pointer-events-none">
                {BoardComponent && (
                  <Suspense
                    fallback={
                      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8">
                        <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" />
                        <span className="font-arcade text-sm text-[#CBD5E1] uppercase">
                          SPIELFELD WIRD GELADEN...
                        </span>
                      </div>
                    }
                  >
                    <BoardComponent
                      gameId={lobby.gameId}
                      gameState={gameState}
                      myPlayer={{ id: 'tv_screen', socketId: '', name: 'TV', avatar: {}, isReady: true, isHost: true, connected: true, isTvScreen: true }}
                      opponent={player2}
                      allPlayers={activePlayers}
                      isMyTurn={false}
                      isGameOver={isGameOver}
                      onMove={() => {}}
                      disabled={true}
                      isTvMode={true}
                    />
                  </Suspense>
                )}
              </div>
            </div>
          </main>
        ) : (
          <main
            className={`flex flex-1 min-h-0 flex-col items-center w-full ${
              isFullScreenGame || isRoulette || isTexasHoldem || isStadtLandFluss || isDrawAndGuess
                ? 'overflow-hidden p-0'
                : 'overflow-y-auto py-3'
            }`}
          >
            <div
              className={
                isFullScreenGame || isRoulette || isTexasHoldem || isStadtLandFluss || isDrawAndGuess
                  ? 'flex h-full w-full flex-1 min-h-0 flex-col'
                  : 'my-auto flex w-full flex-col items-center'
              }
            >
              {BoardComponent && (
                <Suspense
                  fallback={
                    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8">
                      <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" />
                      <span className="font-arcade text-sm text-[#CBD5E1] uppercase">
                        SPIELFELD WIRD GELADEN...
                      </span>
                    </div>
                  }
                >
                  <BoardComponent
                    gameId={lobby.gameId}
                    gameState={gameState}
                    myPlayer={{ id: 'tv_screen', socketId: '', name: 'TV', avatar: {}, isReady: true, isHost: true, connected: true, isTvScreen: true }}
                    opponent={player2 || player1}
                    allPlayers={activePlayers}
                    isMyTurn={false}
                    isGameOver={isGameOver}
                    onMove={() => {}}
                    disabled={true}
                    isTvMode={true}
                  />
                </Suspense>
              )}
            </div>
          </main>
        )}

      </div>

      {/* TV-SPIELMENÜ (#0B1120 Open Design Studio-Panel) */}
      {!isFullScreenGame && !isGameOver && isGameMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={gameMenuHeadingId}
          data-tv-scope="modal"
          onClick={() => setIsGameMenuOpen(false)}
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#090A0F]/95 p-6 sm:p-10 backdrop-blur-2xl select-none animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto mx-auto flex w-full max-w-md flex-col items-center gap-7 text-center"
          >
            <div className="flex w-full flex-col items-center gap-2.5 border-b border-white/10 pb-5">
              <span className="text-xs sm:text-sm font-semibold tracking-[0.22em] text-white/60 uppercase tabular-nums">
                RAUMCODE: {lobby.code}
              </span>
              <h1
                id={gameMenuHeadingId}
                className="font-arcade text-2xl sm:text-3xl tracking-wider text-white uppercase"
              >
                {gameTitle || lobby.name}
              </h1>
              <span aria-hidden="true" className="h-[3px] w-12 rounded-full bg-[#E50914]" />
              <HeaderStatusOverlay
                lobby={lobby}
                showWhenConnected
                onExitExpired={onLeave}
              />
            </div>

            <div className="flex w-full flex-col gap-3.5">
              <OpenButton
                size="lg"
                variant="primary"
                fullWidth
                data-tv-autofocus="true"
                onClick={() => setIsGameMenuOpen(false)}
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>WEITER SPIELEN</span>
              </OpenButton>
              <OpenButton
                size="lg"
                variant="rose"
                fullWidth
                onClick={() => {
                  setIsGameMenuOpen(false);
                  onLeave();
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>EXIT TV</span>
              </OpenButton>
            </div>
          </div>
        </div>
      )}

      {/* ZOMBIE ARENA SPIELMENÜ (#0B1120 Open Design Studio-Panel mit rotem Signalstreifen) */}
      {isZombieSurvival && !isGameOver && isZombieMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={zombieMenuHeadingId}
          data-tv-scope="modal"
          onClick={() => setIsZombieMenuOpen(false)}
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#090A0F]/95 p-6 sm:p-10 backdrop-blur-2xl select-none animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto mx-auto flex w-full max-w-md flex-col items-center gap-7 border-t-2 border-t-[#E50914] pt-6 text-center"
          >
            <div className="flex w-full flex-col items-center gap-2.5 border-b border-white/10 pb-5">
              <span className="text-xs sm:text-sm font-semibold tracking-[0.22em] text-rose-300 uppercase tabular-nums">
                ZOMBIE ARENA 3D • RAUM {lobby.code}
              </span>
              <h1
                id={zombieMenuHeadingId}
                className="font-arcade text-2xl sm:text-3xl tracking-wider text-white uppercase"
              >
                SPIELMENÜ
              </h1>
              <span aria-hidden="true" className="h-[3px] w-12 rounded-full bg-[#E50914]" />
              <HeaderStatusOverlay
                lobby={lobby}
                showWhenConnected
                onExitExpired={onLeave}
              />
            </div>

            <div className="flex w-full flex-col gap-3.5">
              <OpenButton
                size="lg"
                variant="primary"
                fullWidth
                data-tv-autofocus="true"
                onClick={() => setIsZombieMenuOpen(false)}
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>WEITER SPIELEN</span>
              </OpenButton>
              <OpenButton
                size="lg"
                variant="rose"
                fullWidth
                onClick={() => {
                  setIsZombieMenuOpen(false);
                  onLeave();
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>EXIT TV</span>
              </OpenButton>
            </div>
          </div>
        </div>
      )}

      {/* GEWINNER-OVERLAY MIT TV-SIEGERPODEST */}
      {isGameOver && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={gameOverHeadingId}
          data-tv-scope="modal"
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#090A0F]/95 p-6 sm:p-10 backdrop-blur-2xl select-none animate-fade-in"
        >
          <div className="my-auto mx-auto flex w-full max-w-4xl flex-col items-center gap-7 sm:gap-8 text-center">
            <div className="flex flex-col items-center gap-2">
              <span className="font-arcade text-xs sm:text-sm tracking-[0.22em] text-[#94A3B8] uppercase tabular-nums">
                {gameTitle || lobby.name} • RAUM {lobby.code}
              </span>
              <div className="border-b-2 border-[#F59E0B] px-5 pb-1.5">
                <h1
                  id={gameOverHeadingId}
                  className="font-arcade text-3xl sm:text-4xl lg:text-5xl tracking-wider text-white uppercase"
                >
                  {winner ? `${winner.name} GEWINNT!` : 'UNENTSCHIEDEN!'}
                </h1>
              </div>
            </div>

            <MatchPodium
              players={activePlayers}
              scores={gameState?.scores}
              isMoneyGame={isMoneyGame}
              size="tv"
            />

            {!lobby.isSimulated && (
              <p className="font-arcade text-xs sm:text-sm tracking-wider text-[#94A3B8] uppercase tabular-nums">
                REVANCHE AUF HANDYS: {lobby.rematchVotes.length}/{activePlayers.length} BEREIT
              </p>
            )}

            <div className="flex w-full max-w-xl flex-col sm:flex-row gap-3.5">
              <OpenButton
                fullWidth
                size="lg"
                variant="rose"
                data-tv-autofocus={!lobby.isSimulated ? 'true' : undefined}
                onClick={onLeave}
              >
                ZURÜCK ZUM MENÜ
              </OpenButton>
              {!lobby.isSimulated && (
                <OpenButton
                  fullWidth
                  size="lg"
                  variant="primary"
                  onClick={() => void socketService.returnToLobby()}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>IN DIE LOBBY</span>
                </OpenButton>
              )}
              {lobby.isSimulated && (
                <OpenButton
                  fullWidth
                  size="lg"
                  variant="primary"
                  data-tv-autofocus="true"
                  disabled={rematchRequested}
                  onClick={() => void handleSimulatedRematch()}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>NOCHMAL</span>
                </OpenButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
