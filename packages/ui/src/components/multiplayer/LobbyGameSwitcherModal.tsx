import { useEffect, useId, useState } from 'react';
import { ArrowLeft, Check, Loader2, Lock, Users } from 'lucide-react';
import { getAllGames } from '../../data/games';
import { GamePreviewArtwork } from '../GamePreviewArtwork';

export interface LobbyGameSwitcherModalProps {
  isOpen: boolean;
  currentGameId: string;
  activeGuestCount: number;
  onSelectGame: (gameId: string) => void | Promise<void>;
  onClose: () => void;
}

/**
 * Vollbild-Spielwechsler für aktive Lobbys im #0B1120 Obsidian-Slate Open-Design.
 */
export function LobbyGameSwitcherModal({
  isOpen,
  currentGameId,
  activeGuestCount,
  onSelectGame,
  onClose,
}: LobbyGameSwitcherModalProps) {
  const headingId = useId();
  const [selectingGameId, setSelectingGameId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSelectingGameId(null);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        if (!selectingGameId) {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose, selectingGameId]);

  if (!isOpen) return null;

  const games = getAllGames();
  const firstSelectableGameId = games.find((g) => activeGuestCount <= g.maxPlayers)?.id;

  const handleSelect = async (gameId: string) => {
    if (selectingGameId) return;
    setSelectingGameId(gameId);
    try {
      await onSelectGame(gameId);
    } finally {
      setSelectingGameId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      onClick={() => {
        if (!selectingGameId) onClose();
      }}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0B1120]/94 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(28px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-md select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex flex-1 min-h-0 w-full max-w-6xl flex-col gap-6 sm:gap-8"
      >
        <div className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={Boolean(selectingGameId)}
            data-tv-autofocus={!firstSelectableGameId ? 'true' : undefined}
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs lg:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <span className="font-arcade inline-flex items-center gap-1.5 text-xs tracking-wider text-[#94A3B8] uppercase tabular-nums">
            <Users className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
            <span>{activeGuestCount} SPIELER IN DER LOBBY</span>
          </span>
        </div>

        <div className="mx-auto flex w-full flex-col items-center gap-2 text-center shrink-0">
          <div className="border-b-2 border-[#F59E0B] px-5 pb-1.5">
            <h1
              id={headingId}
              className="font-arcade text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white uppercase"
            >
              SPIEL WECHSELN
            </h1>
          </div>
        </div>

        <div className="my-auto grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 pb-4">
          {games.map((game) => {
            const isCurrent = game.id === currentGameId;
            const isLocked = activeGuestCount > game.maxPlayers;
            const isBusy = selectingGameId === game.id;
            const isDisabled = isLocked || Boolean(selectingGameId);

            return (
              <button
                key={game.id}
                type="button"
                disabled={isDisabled}
                data-tv-autofocus={game.id === firstSelectableGameId ? 'true' : undefined}
                onClick={() => void handleSelect(game.id)}
                className={`group flex flex-col gap-3 rounded-2xl border p-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
                  isLocked
                    ? 'border-white/10 bg-white/[0.02] opacity-55 cursor-not-allowed'
                    : isCurrent
                      ? 'border-[#F59E0B]/70 bg-white/[0.07] hover:bg-white/[0.1] cursor-pointer active:scale-[0.98]'
                      : 'border-white/12 bg-white/[0.04] hover:border-white/30 hover:bg-white/[0.08] cursor-pointer active:scale-[0.98]'
                }`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/12 bg-[#0B1120]">
                  <GamePreviewArtwork
                    gameId={game.id}
                    variant="card"
                    className={`h-full w-full object-cover transition-transform duration-300 ${
                      isLocked ? 'grayscale opacity-70' : 'group-hover:scale-105'
                    }`}
                  />

                  {isCurrent && (
                    <span className="font-arcade absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg border border-[#6EE7B7]/45 bg-[#10B981]/90 px-2.5 py-1 text-[10px] tracking-wider text-white uppercase shadow-md">
                      <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                      <span>AKTIV</span>
                    </span>
                  )}

                  {isLocked && (
                    <span className="font-arcade absolute inset-x-2.5 bottom-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#FDA4AF]/45 bg-[#0B1120]/90 px-2.5 py-1.5 text-[10px] sm:text-[11px] tracking-wider text-[#FECDD3] uppercase backdrop-blur-sm">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#FDA4AF]" aria-hidden="true" />
                      <span>MAX. {game.maxPlayers} SPIELER</span>
                    </span>
                  )}

                  {isBusy && (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#0B1120]/65 backdrop-blur-[2px]">
                      <Loader2 className="h-7 w-7 animate-spin text-[#FBBF24]" aria-hidden="true" />
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between gap-1.5 px-1 pb-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-arcade text-sm sm:text-base tracking-wide text-white uppercase leading-snug">
                      {game.title}
                    </h2>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-arcade inline-flex items-center gap-1.5 text-[11px] tracking-wider text-[#FBBF24] uppercase tabular-nums">
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {game.minPlayers}–{game.maxPlayers} SPIELER
                      </span>
                    </span>
                    <span className="font-arcade text-[10px] tracking-wider text-[#94A3B8] uppercase">
                      {game.category}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
