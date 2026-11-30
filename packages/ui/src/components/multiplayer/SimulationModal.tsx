import { useEffect, useId, useState } from 'react';
import { ArrowLeft, Bot, Loader2, Play, Smartphone, Tv } from 'lucide-react';
import { GAMES, type Game } from '../../data/games';
import { GamePreviewArtwork } from '../GamePreviewArtwork';

interface SimulationModalProps {
  isOpen: boolean;
  isStarting?: boolean;
  startingGameId?: string | null;
  errorMessage?: string | null;
  defaultTvMode?: boolean;
  tvOnly?: boolean;
  onClose: () => void;
  onStartSimulation: (game: Game, isTvMode: boolean, botCount: number) => void;
}

const BOT_COUNT_OPTIONS = [1, 2, 3, 4] as const;

export function SimulationModal({
  isOpen,
  isStarting = false,
  startingGameId = null,
  errorMessage = null,
  defaultTvMode = false,
  tvOnly = false,
  onClose,
  onStartSimulation,
}: SimulationModalProps) {
  const headingId = useId();
  const [isTvMode, setIsTvMode] = useState(defaultTvMode || tvOnly);
  const [botCount, setBotCount] = useState(2);

  const effectiveTvMode = tvOnly || isTvMode;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        if (!isStarting) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isStarting, onClose]);

  if (!isOpen) return null;

  const getEffectiveBotCount = (game: Game) => {
    const minBots = effectiveTvMode ? Math.max(2, game.minPlayers) : Math.max(1, game.minPlayers - 1);
    const maxBots = effectiveTvMode ? game.maxPlayers : Math.max(1, game.maxPlayers - 1);
    return Math.min(maxBots, Math.max(minBots, botCount));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      onClick={() => {
        if (!isStarting) onClose();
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
            disabled={isStarting}
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs sm:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50 cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <span className="font-arcade inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1 text-[10px] sm:text-xs tracking-wider text-white/75 uppercase">
            <Bot className="h-3.5 w-3.5 shrink-0 text-[#E50914]" aria-hidden="true" />
            <span>SOFORT SPIELBEREIT</span>
          </span>
        </div>

        {/* Titel + kompakte einzeilige Pill-Auswahl */}
        <div className="mx-auto flex w-full flex-col items-center gap-4 text-center shrink-0">
          <div className="flex flex-col items-center">
            <h1
              id={headingId}
              className="font-arcade text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white uppercase"
            >
              SCHNELLSTART MIT BOTS
            </h1>
            <div className="mt-2 h-[3px] w-20 rounded-full bg-[#E50914]" aria-hidden="true" />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="font-arcade w-full max-w-xl rounded-2xl border border-[#E50914]/50 bg-[#E50914]/15 px-4 py-2.5 text-center text-xs tracking-wider text-white uppercase"
            >
              {errorMessage}
            </div>
          )}

          {/* Einzeilige Pill-Auswahl: Gerät + Bot-Anzahl */}
          <div className="flex w-full max-w-full flex-wrap sm:flex-nowrap items-center justify-center gap-2 sm:gap-3 p-1">
            {!tvOnly && (
              <div
                role="group"
                aria-label="Geräteansicht"
                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1"
              >
                {[
                  { tv: false, label: 'HANDY', Icon: Smartphone },
                  { tv: true, label: 'TV', Icon: Tv },
                ].map(({ tv, label, Icon }) => {
                  const active = effectiveTvMode === tv;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={isStarting}
                      aria-pressed={active}
                      onClick={() => {
                        setIsTvMode(tv);
                        if (tv && botCount < 2) setBotCount(2);
                      }}
                      className={`font-arcade inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-xs tracking-wider uppercase transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                        active
                          ? 'bg-white text-[#090A0F] font-semibold shadow-sm'
                          : 'bg-white/[0.08] text-white/80 hover:bg-white/[0.16] hover:text-white'
                      } disabled:opacity-45 cursor-pointer active:scale-95`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              role="group"
              aria-label="Anzahl der Bots"
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1"
            >
              {BOT_COUNT_OPTIONS.map((count) => {
                const active = botCount === count;
                const disabledCount = isStarting || (effectiveTvMode && count < 2);
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={disabledCount}
                    aria-pressed={active}
                    onClick={() => setBotCount(count)}
                    className={`font-arcade inline-flex min-h-[44px] items-center justify-center rounded-full px-3 sm:px-4 text-xs tracking-wider uppercase tabular-nums transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      active
                        ? 'bg-white text-[#090A0F] font-semibold shadow-sm'
                        : 'bg-white/[0.08] text-white/80 hover:bg-white/[0.16] hover:text-white'
                    } ${disabledCount ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer active:scale-95'}`}
                  >
                    {count} {count === 1 ? 'BOT' : 'BOTS'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 16:9 Cinema-Poster-Karten für alle 6 Spiele */}
        <div className="my-auto grid w-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 p-1 pb-4">
          {GAMES.map((game, index) => {
            const effectiveBots = getEffectiveBotCount(game);
            const isThisStarting = isStarting && startingGameId === game.id;
            const participantSummary = effectiveTvMode
              ? `${effectiveBots} BOTS • TV-MODUS`
              : `DU + ${effectiveBots} ${effectiveBots === 1 ? 'BOT' : 'BOTS'}`;

            return (
              <button
                key={game.id}
                type="button"
                data-tv-autofocus={index === 0 ? 'true' : undefined}
                disabled={isStarting}
                onClick={() => onStartSimulation(game, effectiveTvMode, effectiveBots)}
                className="group relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#12141D] text-left shadow-[0_14px_36px_rgba(0,0,0,0.55)] transition-all duration-200 hover:border-white/60 hover:scale-[1.015] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60 disabled:hover:scale-100 cursor-pointer active:scale-[0.985]"
              >
                <GamePreviewArtwork
                  gameId={game.id}
                  variant="card"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {/* Dunkler Cinema-Scrim */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#090A0F] via-[#090A0F]/65 to-[#090A0F]/15"
                />

                {/* Kategorie-Tag oben links */}
                <span className="font-arcade absolute top-3 left-3.5 rounded-full border border-white/15 bg-[#090A0F]/75 px-2.5 py-0.5 text-[10px] tracking-wider text-white/85 uppercase backdrop-blur-sm">
                  {game.category}
                </span>

                {/* Untere Info-Zeile + weiße STARTEN-Pill */}
                <div className="relative z-10 flex h-full w-full items-end justify-between gap-2.5 p-3.5 sm:p-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-arcade truncate text-sm sm:text-base tracking-wide text-white uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                      {game.title}
                    </h2>
                    <p className="font-arcade mt-0.5 truncate text-[11px] tracking-wider text-white/75 uppercase tabular-nums">
                      {participantSummary}
                    </p>
                  </div>

                  <span className="font-arcade inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-[#090A0F] uppercase shadow-lg transition-transform duration-150 group-hover:scale-105">
                    {isThisStarting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                    <span>{isThisStarting ? 'LÄDT...' : 'STARTEN'}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
