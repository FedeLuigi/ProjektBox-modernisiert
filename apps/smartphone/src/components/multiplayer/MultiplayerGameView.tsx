import { Suspense, useEffect, useId, useState } from 'react';
import { ArrowLeft, Loader2, Menu, Play, RotateCcw } from 'lucide-react';
import { GiExitDoor } from 'react-icons/gi';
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
  useUserProfile,
} from '@projektbox/ui';

interface MultiplayerGameViewProps {
  lobby: Lobby;
  gameTitle?: string;
  onLeave: () => void;
}

export function MultiplayerGameView({
  lobby: initialLobby,
  gameTitle,
  onLeave,
}: MultiplayerGameViewProps) {
  const [lobby, setLobby] = useState<Lobby>(initialLobby);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConnectionBlocked, setIsConnectionBlocked] = useState(() =>
    socketService.isActionBlocked()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const gameMenuHeadingId = useId();

  const currentUser = useUserProfile();
  const activePlayers = lobby.players.filter((p) => !p.isTvScreen);
  const myPlayer =
    activePlayers.find((p) => p.id === currentUser.id) ||
    lobby.players.find((p) => p.id === currentUser.id);
  const opponent = activePlayers.find((p) => p.id !== currentUser.id);
  const isLobbyPaused = lobby.status === 'paused';

  const gameState = lobby.gameState;
  const isDrawAndGuess = lobby.gameId === 'draw-and-guess';
  const isStadtLandFluss = lobby.gameId === 'stadt-land-fluss';
  const isRoulette = lobby.gameId === 'roulette';
  const isTexasHoldem = lobby.gameId === 'texas-holdem';
  const isMoneyGame = isRoulette || isTexasHoldem;
  const isSimultaneousParty = isDrawAndGuess || isStadtLandFluss || isRoulette;
  const isMyTurn = isSimultaneousParty
    ? gameState?.status === 'playing'
    : isTexasHoldem
      ? gameState?.status === 'playing' &&
        (gameState.currentTurn === currentUser.id || gameState.phase === 'showdown')
      : gameState?.status === 'playing' && gameState.currentTurn === currentUser.id;

  useEffect(() => {
    setLobby(initialLobby);
  }, [initialLobby]);

  useEffect(() => {
    const unsubMeta = socketService.onConnectionMetaChange(() => {
      setIsConnectionBlocked(socketService.isActionBlocked());
    });

    const unsubState = socketService.onGameState(({ gameState: newState, status, lobby: updatedLobby }) => {
      setLobby((prev) => ({
        ...prev,
        ...updatedLobby,
        gameState: newState,
        status: status as any,
      }));
      setIsSubmitting(false);
    });

    const unsubStarted = socketService.onGameStarted(({ lobby: updatedLobby }) => {
      setLobby(updatedLobby);
      setIsSubmitting(false);
    });

    const unsubRestart = socketService.onGameRestarted(({ lobby: updatedLobby }) => {
      setLobby(updatedLobby);
      setIsSubmitting(false);
      setErrorMsg(null);
    });

    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updatedLobby }) => {
      setLobby((prev) => ({ ...prev, ...updatedLobby }));
    });

    const unsubSync = socketService.onStateSync(({ lobby: syncedLobby }) => {
      setLobby(syncedLobby);
      setIsSubmitting(false);
    });

    const unsubDiscon = socketService.onPlayerDisconnected(({ lobby: updatedLobby }) => {
      if (updatedLobby) setLobby((prev) => ({ ...prev, ...updatedLobby }));
    });

    const unsubOffline = socketService.onPlayerOffline(({ playerName, lobby: updatedLobby }) => {
      if (updatedLobby) setLobby((prev) => ({ ...prev, ...updatedLobby }));
      setErrorMsg(`${playerName} ist ausgeschieden (Zeitüberschreitung).`);
    });

    const unsubHost = socketService.onHostChanged(({ newHostName, lobby: updatedLobby }) => {
      if (updatedLobby) setLobby((prev) => ({ ...prev, ...updatedLobby }));
      setErrorMsg(`${newHostName} ist jetzt neuer Host.`);
    });

    return () => {
      unsubMeta();
      unsubState();
      unsubStarted();
      unsubRestart();
      unsubUpdated();
      unsubSync();
      unsubDiscon();
      unsubOffline();
      unsubHost();
    };
  }, []);

  useEffect(() => {
    if (errorMsg) {
      const timer = setTimeout(() => setErrorMsg(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [errorMsg]);

  const handleSendMove = async (moveData: any) => {
    const isPokerMetaAction =
      isTexasHoldem && (moveData?.type === 'next_round' || moveData?.type === 'time_up');
    if ((!isMyTurn && !isPokerMetaAction) || isConnectionBlocked || isLobbyPaused) return;
    if (gameState?.status !== 'playing') return;
    const isSilentOrRapid =
      moveData?.type === 'save_draft' ||
      (isRoulette &&
        (moveData?.type === 'place_bet' ||
          moveData?.type === 'remove_bet' ||
          moveData?.type === 'move_bet' ||
          moveData?.type === 'undo_bet' ||
          moveData?.type === 'clear_bets' ||
          moveData?.type === 'rebet' ||
          moveData?.type === 'double_bets'));
    if (!isSilentOrRapid && isSubmitting) return;

    if (!isSilentOrRapid) {
      setIsSubmitting(true);
    }
    try {
      await socketService.sendMove(moveData);
    } catch (err: any) {
      if (moveData?.type !== 'save_draft') {
        setErrorMsg(err.message || 'Ungültiger Zug.');
      }
    } finally {
      if (!isSilentOrRapid) {
        setIsSubmitting(false);
      }
    }
  };

  const handleRematch = async () => {
    try {
      await socketService.requestRematch();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleReturnToLobby = async () => {
    try {
      await socketService.returnToLobby();
    } catch (err: any) {
      setErrorMsg(err.message || 'Rückkehr in die Lobby fehlgeschlagen.');
    }
  };

  const isHost = lobby.hostId === currentUser.id;
  const hasVotedRematch = lobby.rematchVotes.includes(currentUser.id);

  const isGameOver = gameState?.status === 'won' || gameState?.status === 'draw';
  const isWinner = gameState?.status === 'won' && gameState.winnerId === currentUser.id;
  const isDraw = gameState?.status === 'draw';
  const hasScores = Boolean(
    gameState?.scores &&
      typeof gameState.scores === 'object' &&
      Object.keys(gameState.scores).length > 0 &&
      activePlayers.length > 0
  );
  const isZombieSurvival = lobby.gameId === 'zombie-survival';
  const isGoldMiner = lobby.gameId === 'gold-miner';
  const isFullScreenGame = isZombieSurvival || isGoldMiner;

  // Escape schließt zuerst das geöffnete Spielmenü statt direkt die Lobby zu beenden
  useEffect(() => {
    if (!isGameMenuOpen || isGameOver) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setIsGameMenuOpen(false);
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isGameMenuOpen, isGameOver]);

  const BoardComponent = clientGameRegistry.get(lobby.gameId);

  return (
    <div
      className={`fixed inset-0 z-50 flex w-full flex-col overflow-hidden overflow-x-hidden text-white select-none animate-fade-in ${
        !isGameOver ? getGameStageBgClass(lobby.gameId) : 'bg-[#090A0F]'
      }`}
    >
      {isGameOver && <BackgroundCometCanvas opacity={0.85} />}

      <div
        className={
          (isFullScreenGame || isRoulette || isTexasHoldem || isStadtLandFluss || isDrawAndGuess) && !isGameOver
            ? 'relative z-10 flex flex-1 min-h-0 w-full h-full flex-col justify-between'
            : 'safe-game-shell relative z-10 mx-auto flex flex-1 min-h-0 w-full max-w-[1440px] flex-col justify-between'
        }
      >
        {/* 1. OPEN-GALLERY TOP-BAR NUR NOCH BEI GAME-OVER; IM SPIEL SCHWEBENDES MENÜ */}
        {isGameOver && (
        <header className="game-landscape-header relative grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 mb-2 landscape:mb-1">
          <div className="justify-self-start">
            <OpenButton size="sm" variant="secondary" onClick={onLeave} className="min-h-[44px]">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>EXIT</span>
            </OpenButton>
          </div>

          {isDrawAndGuess ? (
            <div className="justify-self-center flex items-center gap-1.5 sm:gap-2.5 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 sm:px-3.5 py-1 backdrop-blur-md shrink-0">
              <Avatar config={currentUser.avatar} size={20} />
              <span className="font-arcade text-xs sm:text-sm text-white whitespace-nowrap">
                {gameState?.scores?.[currentUser.id] || 0} : {gameState?.scores?.[opponent?.id || ''] || 0}
              </span>
              <Avatar config={opponent?.avatar || ({} as any)} size={20} />
            </div>
          ) : isStadtLandFluss ? (
            <div className="justify-self-center flex items-center rounded-xl border border-[#22D3EE]/35 bg-[#0F172A]/70 px-3 py-1 backdrop-blur-md font-arcade text-xs text-white uppercase">
              <span>{gameState?.scores?.[currentUser.id] || 0} PKT</span>
            </div>
          ) : isMoneyGame ? (
            <div className="justify-self-center flex items-center gap-1.5 rounded-xl border border-[#34D399]/40 bg-[#064E3B]/75 px-3 py-1 backdrop-blur-md font-arcade text-xs text-[#A7F3D0] uppercase">
              <span>
                {Math.round(
                  gameState?.scores?.[currentUser.id] ?? gameState?.startingBalance ?? 1000
                ).toLocaleString('de-DE')}{' '}
                €
              </span>
            </div>
          ) : lobby.gameId === 'zombie-survival' ? (
            <div className="justify-self-center flex items-center rounded-xl border border-[#F43F5E]/40 bg-[#0F172A]/70 px-3 py-1 backdrop-blur-md font-arcade text-xs text-[#FDA4AF] uppercase">
              <span>ZOMBIE 3D</span>
            </div>
          ) : (
            <div
              className={`justify-self-center rounded-lg border px-3 py-1 font-arcade text-xs tracking-wider uppercase ${
                isMyTurn
                  ? 'border-[#34D399]/50 bg-[#10B981]/20 text-[#6EE7B7]'
                  : 'border-white/15 bg-white/[0.05] text-[#CBD5E1]'
              }`}
            >
              {isMyTurn ? 'DEIN ZUG' : `${opponent?.name || 'MITSPIELER'}`}
            </div>
          )}

          <div className="justify-self-end flex min-w-0 items-center justify-end gap-2">
            <HeaderStatusOverlay
              lobby={lobby}
              currentUserId={currentUser.id}
              message={errorMsg}
              showWhenConnected
              connectedClassName="hidden sm:block"
              onExitExpired={onLeave}
            />
            <div className="shrink-0 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/15 px-3 py-1 font-arcade text-xs tracking-widest text-[#FDE68A] uppercase">
              {lobby.code}
            </div>
          </div>
        </header>
        )}

        {/* Schwebender MENÜ-Button für alle Standard-/Party-/Casino-Spiele */}
        {!isFullScreenGame && !isGameOver && (
          <>
            <button
              type="button"
              onClick={() => setIsGameMenuOpen(true)}
              aria-label="Spielmenü öffnen"
              className={`fixed top-[max(0.65rem,calc(env(safe-area-inset-top,0px)+0.35rem))] left-[max(0.65rem,calc(env(safe-area-inset-left,0px)+0.35rem))] z-40 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] tracking-wider uppercase shadow-lg backdrop-blur-md transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer ${
                isRoulette || isTexasHoldem
                  ? 'border-[#D4AF37]/75 bg-[#240A05]/90 font-serif font-bold text-amber-100 hover:border-[#FDE047]'
                  : isStadtLandFluss || isDrawAndGuess
                      ? 'border-[#1E3A8A]/35 bg-[#FAF6EE]/92 font-serif font-bold text-[#1E293B] hover:border-[#1E3A8A]'
                      : 'border-white/20 bg-[#0B1120]/85 font-arcade text-white hover:border-[#FBBF24]'
              }`}
            >
              <Menu className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
              <span>MENÜ</span>
            </button>

            {isGameMenuOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={gameMenuHeadingId}
                onClick={() => setIsGameMenuOpen(false)}
                className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#090A0F]/95 p-5 sm:p-8 backdrop-blur-2xl select-none animate-fade-in"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="my-auto mx-auto flex w-full max-w-sm flex-col items-center gap-6 text-center"
                >
                  <div className="flex w-full flex-col items-center gap-2.5 border-b border-white/10 pb-5">
                    <span className="text-xs font-semibold tracking-[0.2em] text-white/60 uppercase tabular-nums">
                      RAUMCODE: {lobby.code}
                    </span>
                    <h2
                      id={gameMenuHeadingId}
                      className="font-arcade text-2xl sm:text-3xl tracking-wider text-white uppercase"
                    >
                      {gameTitle || lobby.name || 'SPIELMENÜ'}
                    </h2>
                    <span aria-hidden="true" className="h-[3px] w-12 rounded-full bg-[#E50914]" />
                    <HeaderStatusOverlay
                      lobby={lobby}
                      currentUserId={currentUser.id}
                      message={errorMsg}
                      showWhenConnected
                      onExitExpired={onLeave}
                    />
                  </div>

                  <div className="flex w-full flex-col gap-3">
                    <OpenButton
                      size="lg"
                      variant="primary"
                      fullWidth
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
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      <span>SPIEL VERLASSEN</span>
                    </OpenButton>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Schwebender EXIT-Button im Vollbild-Gold-Miner */}
        {isGoldMiner && !isGameOver && (
          <button
            type="button"
            onClick={onLeave}
            aria-label="Spiel verlassen"
            className={`font-goldminer fixed z-40 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D97706]/70 bg-[#0B1120]/95 px-3.5 py-2 text-sm text-[#FDE68A] shadow-lg backdrop-blur-md transition-colors hover:border-[#FBBF24] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer ${
              lobby.isTvMode || !myPlayer?.isHost
                ? 'top-[max(0.7rem,calc(env(safe-area-inset-top)+0.45rem))] left-[max(0.75rem,calc(env(safe-area-inset-left)+0.5rem))]'
                : 'bottom-[max(1rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] left-[max(1rem,calc(env(safe-area-inset-left,0px)+0.75rem))]'
            }`}
          >
            <ArrowLeft className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
            <span>EXIT</span>
          </button>
        )}

        {/* Schwebender EXIT-Button oben rechts im Vollbild-Zombie-Controller */}
        {isZombieSurvival && !isGameOver && (
          <button
            type="button"
            onClick={onLeave}
            aria-label="Spiel verlassen"
            className="font-arcade fixed top-[max(0.65rem,calc(env(safe-area-inset-top)+0.35rem))] right-[max(1.5rem,calc(env(safe-area-inset-right)+1rem))] left-auto z-40 self-end w-fit inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 border-t-2 border-t-[#EF4444] bg-[#0B1120]/95 px-3.5 py-2 text-xs tracking-wider text-[#FCA5A5] uppercase shadow-lg backdrop-blur-md transition-colors hover:border-[#EF4444] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] cursor-pointer"
          >
            <GiExitDoor className="h-4 w-4 text-[#EF4444]" aria-hidden="true" />
            <span>EXIT</span>
          </button>
        )}

        {/* 2. MITTE: OFFENE ERGEBNIS-BÜHNE ODER SPIELFELD */}
        {isGameOver ? (
          <main className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col overflow-y-auto px-2 py-2 sm:py-4 landscape:py-1">
            <div className="my-auto mx-auto flex w-full flex-col items-center gap-3.5 sm:gap-5 landscape:gap-2.5 text-center animate-fade-in">
              <div className="border-b-2 border-[#F59E0B] px-3 pb-1">
                <h2 className="font-arcade text-xl sm:text-4xl landscape:text-lg tracking-wider text-white uppercase">
                  {isWinner ? (
                    <>
                      SIEG<span className="text-[#34D399]">!</span>
                    </>
                  ) : isDraw ? (
                    'UNENTSCHIEDEN!'
                  ) : (
                    'SPIEL BEENDET'
                  )}
                </h2>
              </div>

              {hasScores && (
                <div className="w-full max-w-lg">
                  <MatchPodium
                    players={activePlayers}
                    scores={gameState?.scores}
                    currentUserId={currentUser.id}
                    isMoneyGame={isMoneyGame}
                    size="compact"
                  />
                </div>
              )}

              <div className="grid w-full max-w-md grid-cols-2 gap-2 sm:gap-3">
                <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-2 sm:px-4 sm:py-3 landscape:py-1.5">
                  <span className="font-arcade text-[10px] sm:text-[11px] tracking-wider text-[#94A3B8] uppercase">
                    {isMoneyGame ? 'ENDGUTHABEN' : 'PUNKTE'}
                  </span>
                  <span className="font-arcade mt-0.5 sm:mt-1 text-lg sm:text-2xl landscape:text-base text-[#FDE68A] tabular-nums">
                    {isMoneyGame
                      ? `${Math.round(gameState?.scores?.[currentUser.id] ?? 0).toLocaleString('de-DE')} €`
                      : String(gameState?.scores?.[currentUser.id] ?? (isWinner ? 1 : 0))}
                  </span>
                </div>

                <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-2 sm:px-4 sm:py-3 landscape:py-1.5">
                  <span className="font-arcade text-[10px] sm:text-[11px] tracking-wider text-[#94A3B8] uppercase">
                    {isDrawAndGuess && gameState?.secretWord ? 'GESUCHTES WORT' : 'REVANCHE'}
                  </span>
                  <span className="font-arcade mt-0.5 sm:mt-1 text-sm sm:text-xl landscape:text-sm text-white truncate max-w-full tabular-nums">
                    {isDrawAndGuess && gameState?.secretWord
                      ? gameState.secretWord
                      : `${lobby.rematchVotes.length}/${activePlayers.length} BEREIT`}
                  </span>
                </div>
              </div>

              <div className="flex w-full max-w-md flex-col-reverse sm:flex-row landscape:flex-row items-center gap-2.5 sm:gap-3">
                <OpenButton
                  size="lg"
                  variant="rose"
                  onClick={onLeave}
                  className="min-h-[48px] h-12 w-full sm:flex-1 landscape:flex-1"
                >
                  ZURÜCK ZUM MENÜ
                </OpenButton>
                {!lobby.isSimulated && !lobby.isTvMode && isHost && (
                  <OpenButton
                    size="lg"
                    variant="secondary"
                    disabled={isConnectionBlocked}
                    onClick={handleReturnToLobby}
                    className="min-h-[48px] h-12 w-full sm:flex-1 landscape:flex-1"
                  >
                    IN DIE LOBBY
                  </OpenButton>
                )}
                <OpenButton
                  fullWidth
                  size="lg"
                  variant="primary"
                  disabled={hasVotedRematch || isConnectionBlocked}
                  onClick={handleRematch}
                  className="min-h-[48px] h-12 sm:flex-1 landscape:flex-1"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{hasVotedRematch ? 'WARTE...' : 'REVANCHE'}</span>
                </OpenButton>
              </div>
            </div>
          </main>
        ) : (
          <main
            className={`mx-auto flex w-full flex-1 min-h-0 flex-col overflow-hidden ${
              isFullScreenGame || isRoulette || isTexasHoldem || isStadtLandFluss || isDrawAndGuess
                ? 'p-0'
                : 'game-landscape-main items-center py-1.5 sm:py-3'
            }`}
          >
            {BoardComponent && myPlayer ? (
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
                  myPlayer={myPlayer}
                  opponent={opponent}
                  allPlayers={activePlayers}
                  isMyTurn={isMyTurn}
                  isGameOver={isGameOver}
                  onMove={handleSendMove}
                  disabled={isSubmitting || isConnectionBlocked || isLobbyPaused}
                  isTvMode={lobby.isTvMode}
                />
              </Suspense>
            ) : (
              <div className="flex flex-col items-center gap-3 py-8">
                <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" />
                <span className="font-arcade text-sm text-[#CBD5E1] uppercase">
                  SPIELFELD WIRD GELADEN...
                </span>
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
}
