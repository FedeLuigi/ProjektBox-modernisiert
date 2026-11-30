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
 * Vollbild-Spielwechsler für aktive Lobbys im #090A0F Cinema-Design.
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
      className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#090A0F]/95 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(28px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-2xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex flex-1 min-h-0 w-full max-w-6xl flex-col gap-5 sm:gap-7"
      >
        {/* Einheitliche Cinema-Kopfzeile */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={Boolean(selectingGameId)}
            data-tv-autofocus={!firstSelectableGameId ? 'true' : undefined}
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs lg:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <span className="font-arcade inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1 text-[10px] sm:text-xs tracking-wider text-white/75 uppercase tabular-nums">
            <Users className="h-3.5 w-3.5 shrink-0 text-[#E50914]" aria-hidden="true" />
            <span>{activeGuestCount} SPIELER IN DER LOBBY</span>
          </span>
        </div>

        <div className="mx-auto flex w-full flex-col items-center text-center shrink-0">
          <h1
            id={headingId}
            className="font-arcade text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white uppercase"
          >
            SPIEL WECHSELN
          </h1>
          <div className="mt-2 h-[3px] w-20 rounded-full bg-[#E50914]" aria-hidden="true" />
        </div>

        {/* 16:9 Cinema-Poster-Karten */}
        <div className="my-auto grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 p-1 pb-4">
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
                className={`group relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-[#12141D] text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  isLocked
                    ? 'border border-white/10 opacity-45 cursor-not-allowed shadow-none'
                    : isCurrent
                      ? 'border-2 border-white ring-2 ring-white/25 shadow-[0_14px_36px_rgba(255,255,255,0.12)] hover:scale-[1.015] cursor-pointer active:scale-[0.985]'
                      : 'border border-white/15 shadow-[0_14px_36px_rgba(0,0,0,0.55)] hover:border-white/60 hover:scale-[1.015] cursor-pointer active:scale-[0.985]'
                }`}
              >
                <GamePreviewArtwork
                  gameId={game.id}
                  variant="card"
                  className={`absolute inset-0 h-full w-full object-cover transition-transform duration-300 ${
                    isLocked ? 'grayscale opacity-70' : 'group-hover:scale-105'
                  }`}
                />

                {/* Dunkler Cinema-Scrim */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#090A0F] via-[#090A0F]/65 to-[#090A0F]/15"
                />

                {/* Kategorie oben links */}
                <span className="font-arcade absolute top-3 left-3.5 rounded-full border border-white/15 bg-[#090A0F]/75 px-2.5 py-0.5 text-[10px] tracking-wider text-white/85 uppercase backdrop-blur-sm">
                  {game.category}
                </span>

                {/* AKTIV-Pill oben rechts */}
                {isCurrent && (
                  <span className="font-arcade absolute top-3 right-3.5 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#090A0F] uppercase shadow-md">
                    <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                    <span>AKTIV</span>
                  </span>
                )}

                {/* Gesperrt-Hinweis oben rechts */}
                {isLocked && (
                  <span className="font-arcade absolute top-3 right-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#E50914]/50 bg-[#090A0F]/90 px-2.5 py-1 text-[10px] tracking-wider text-[#FCA5A5] uppercase backdrop-blur-sm">
                    <Lock className="h-3 w-3 shrink-0 text-[#E50914]" aria-hidden="true" />
                    <span>MAX. {game.maxPlayers} SPIELER</span>
                  </span>
                )}

                {/* Ladezustand */}
                {isBusy && (
                  <span className="absolute inset-0 z-20 flex items-center justify-center bg-[#090A0F]/70 backdrop-blur-[2px]">
                    <Loader2 className="h-7 w-7 animate-spin text-white" aria-hidden="true" />
                  </span>
                )}

                {/* Untere Info-Zeile */}
                <div className="relative z-10 flex h-full w-full items-end justify-between gap-2.5 p-3.5 sm:p-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-arcade truncate text-sm sm:text-base tracking-wide text-white uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                      {game.title}
                    </h2>
                    <p className="font-arcade mt-0.5 inline-flex items-center gap-1.5 truncate text-[11px] tracking-wider text-white/75 uppercase tabular-nums">
                      <Users className="h-3.5 w-3.5 shrink-0 text-white/75" aria-hidden="true" />
                      <span>
                        {game.minPlayers}–{game.maxPlayers} SPIELER
                      </span>
                    </p>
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
