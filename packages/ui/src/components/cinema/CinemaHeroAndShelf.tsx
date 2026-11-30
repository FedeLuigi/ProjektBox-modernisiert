import { useMemo, useRef, useState } from 'react';
import { Bot, Clock, Heart, Play, QrCode, Search, Tv, Users, X } from 'lucide-react';
import type { NavSection } from '@projektbox/shared/types';
import type { Game } from '../../data/games';
import { GamePreviewArtwork } from '../GamePreviewArtwork';

export interface CinemaHeroAndShelfProps {
  mode: 'tv' | 'smartphone';
  games: Game[];
  allGamesCount?: number;
  favoriteIds: string[];
  activeSection: NavSection;
  searchQuery: string;
  filterCounts: Partial<Record<NavSection, number>>;
  selectedGameId?: string;
  onSelectGameId?: (gameId: string) => void;
  onPlayGame: (game: Game) => void;
  onPlayBots?: (game: Game) => void;
  onOpenTvJoin?: () => void;
  onToggleFavorite: (gameId: string) => void;
  onSelectSection: (sec: NavSection) => void;
  onSearchChange: (q: string) => void;
  onResetFilters?: () => void;
}

const FILTER_TABS: { id: NavSection; label: string }[] = [
  { id: 'all', label: 'ALLE' },
  { id: 'duel', label: 'DUELL' },
  { id: 'party', label: 'PARTY' },
  { id: 'favorites', label: 'FAVORITEN' },
  { id: 'recent', label: 'ZULETZT' },
];

/**
 * Einheitliches Netflix-Games Startmenü für TV und Smartphone:
 * Ruhige Filter-Tabs mit Cinema-Rot-Unterstrich, kompakte Suche,
 * optionales Smartphone Quick-Connect Banner, atmosphärische Hero-Stage
 * und einheitliches 16:9 Kino-Poster-Regal.
 */
export function CinemaHeroAndShelf({
  mode,
  games,
  allGamesCount,
  favoriteIds,
  activeSection,
  searchQuery,
  filterCounts,
  selectedGameId,
  onSelectGameId,
  onPlayGame,
  onPlayBots,
  onOpenTvJoin,
  onToggleFavorite,
  onSelectSection,
  onSearchChange,
  onResetFilters,
}: CinemaHeroAndShelfProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveSelectedId = selectedGameId ?? internalSelectedId;

  const heroGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.find((g) => g.id === effectiveSelectedId) ?? games[0];
  }, [games, effectiveSelectedId]);

  const handleSelectGame = (gameId: string) => {
    setInternalSelectedId(gameId);
    onSelectGameId?.(gameId);
  };

  const handleReset = () => {
    if (onResetFilters) {
      onResetFilters();
      return;
    }
    onSelectSection('all');
    onSearchChange('');
  };

  const isHeroFavorite = heroGame ? favoriteIds.includes(heroGame.id) : false;
  const totalCountHint = allGamesCount ?? filterCounts.all;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 min-h-0 flex-col gap-3 sm:gap-4 landscape:gap-2 px-[max(14px,env(safe-area-inset-left,0px))] pr-[max(14px,env(safe-area-inset-right,0px))] sm:px-6 lg:px-10 pb-[max(14px,env(safe-area-inset-bottom,0px))] landscape:pb-[max(8px,env(safe-area-inset-bottom,0px))]">
      {/* 1. Filter-Tabs & kompakte Suche */}
      <div className="flex w-full shrink-0 flex-nowrap items-center justify-between gap-2 sm:gap-4">
        <nav
          aria-label="Spielefilter"
          className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-1 sm:gap-2.5 lg:gap-4 overflow-x-auto py-0.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = activeSection === tab.id;
            const count = tab.id === 'all' ? (filterCounts.all ?? totalCountHint) : filterCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectSection(tab.id)}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-2.5 sm:px-3 text-xs sm:text-sm lg:text-base font-semibold tracking-wider uppercase whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer ${
                  active ? 'text-white' : 'text-white/55 hover:text-white/90'
                }`}
              >
                <span>{tab.label}</span>
                {typeof count === 'number' && count > 0 && (
                  <span className="text-[11px] sm:text-xs tabular-nums text-white/45">
                    {count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 bottom-1 left-2.5 h-[3px] rounded-full bg-[#E50914]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Suchfeld: Auf Smartphone optional kompakt klappbar, auf Desktop/TV direkt sichtbar */}
        {mode === 'smartphone' && !isSearchExpanded && searchQuery.length === 0 ? (
          <button
            type="button"
            onClick={() => {
              setIsSearchExpanded(true);
              requestAnimationFrame(() => searchInputRef.current?.focus());
            }}
            aria-label="Suche öffnen"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white/85 transition-colors hover:bg-white/[0.16] hover:text-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer sm:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}

        <div
          className={`tv-search-box min-h-[44px] shrink-0 items-center rounded-full border border-white/15 bg-white/[0.07] px-3.5 transition-colors focus-within:border-white/45 focus-within:bg-white/[0.1] ${
            mode === 'smartphone' && !isSearchExpanded && searchQuery.length === 0
              ? 'hidden sm:flex sm:w-56 md:w-64'
              : 'flex w-44 min-[420px]:w-52 sm:w-60 lg:w-72'
          }`}
        >
          <Search className="mr-2 h-4 w-4 shrink-0 text-white/55" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onBlur={() => {
              if (mode === 'smartphone' && searchQuery.length === 0) {
                setIsSearchExpanded(false);
              }
            }}
            placeholder="SPIEL FINDEN..."
            aria-label="Spiele durchsuchen"
            data-tv-search-input={mode === 'tv' ? 'true' : undefined}
            className="w-full min-w-0 border-0 bg-transparent text-xs sm:text-sm font-medium tracking-wide text-white placeholder:text-white/45 uppercase focus:outline-none"
          />
          {(searchQuery.length > 0 || (mode === 'smartphone' && isSearchExpanded)) && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (searchQuery.length > 0) {
                  onSearchChange('');
                } else {
                  setIsSearchExpanded(false);
                }
              }}
              aria-label={searchQuery.length > 0 ? 'Suche löschen' : 'Suche schließen'}
              className="-mr-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/65 hover:text-white focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Optionales Smartphone Quick-Connect Banner (im Landscape bereits im Header) */}
      {mode === 'smartphone' && onOpenTvJoin && (
        <div className="flex landscape:hidden w-full shrink-0 items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E50914]/18 text-[#FF5A63]">
              <Tv className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 truncate text-xs sm:text-sm font-medium text-white/90">
              <span className="font-semibold tracking-wide text-white uppercase">AM TV SPIELEN</span>
              <span className="hidden min-[440px]:inline text-white/55">
                {' '}• QR / CODE EINGEBEN & FREUNDEN BEITRETEN
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTvJoin}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-xs sm:text-sm font-semibold tracking-wide text-[#090A0F] uppercase transition-colors hover:bg-white/92 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>BEITRETEN</span>
          </button>
        </div>
      )}

      {games.length === 0 || !heroGame ? (
        <div className="my-auto flex flex-col items-center justify-center gap-4 py-10 text-center">
          <p className="font-arcade text-lg sm:text-2xl tracking-wide text-white/90 uppercase">
            {activeSection === 'favorites'
              ? 'NOCH KEINE FAVORITEN MARKIERT'
              : activeSection === 'recent'
                ? 'NOCH KEIN SPIEL ZULETZT GESPIELT'
                : 'KEIN SPIEL GEFUNDEN'}
          </p>
          <button
            type="button"
            data-tv-autofocus={mode === 'tv' ? 'true' : undefined}
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white px-6 text-xs sm:text-sm font-semibold tracking-wider text-[#090A0F] uppercase transition-colors hover:bg-white/92 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
          >
            ALLE SPIELE ZEIGEN
          </button>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col justify-between gap-3 sm:gap-5 landscape:overflow-y-auto landscape:no-scrollbar landscape:justify-start landscape:gap-3">
          {/* 3. Netflix Hero Stage (TV & Smartphone) */}
          <section
            aria-label={`Ausgewähltes Spiel: ${heroGame.title}`}
            className="relative grid shrink-0 grid-cols-1 lg:grid-cols-12 items-center gap-4 lg:gap-8 overflow-hidden rounded-3xl bg-[#090A0F] landscape:grid-cols-12 landscape:gap-4"
          >
            {/* Atmosphärisches 16:9 Artwork rechts (und Hintergrund-Atmosphäre auf Mobile Portrait) */}
            <div className="relative order-1 lg:order-2 lg:col-span-7 landscape:order-2 landscape:col-span-6 flex justify-end">
              <div className="relative aspect-[16/9] max-h-[210px] sm:max-h-[280px] lg:max-h-[340px] landscape:max-h-[156px] w-full overflow-hidden rounded-2xl">
                <GamePreviewArtwork
                  gameId={heroGame.id}
                  variant="hero"
                  className="h-full w-full object-cover"
                />
                {/* Nahtloser Radial-Gradient-Übergang ins #090A0F Kino-Schwarz */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse 88% 82% at 62% 48%, transparent 28%, rgba(9, 10, 15, 0.72) 74%, #090A0F 100%), linear-gradient(90deg, #090A0F 0%, transparent 24%, transparent 86%, #090A0F 100%), linear-gradient(180deg, rgba(9, 10, 15, 0.28) 0%, transparent 25%, transparent 68%, #090A0F 100%)',
                  }}
                />
              </div>
            </div>

            {/* Links: Kategorie-Tag, großer Titel, Beschreibung & Cinema-CTAs */}
            <div className="relative z-10 order-2 lg:order-1 lg:col-span-5 landscape:order-1 landscape:col-span-6 flex min-w-0 flex-col items-start gap-2 sm:gap-3 landscape:gap-1.5 py-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-semibold tracking-[0.16em] text-white/65 uppercase">
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E50914]" />
                  {heroGame.gameType === 'duel' ? 'DUELL' : 'PARTY'}
                </span>
                <span aria-hidden="true" className="text-white/30">
                  •
                </span>
                <span>{heroGame.category}</span>
                <span aria-hidden="true" className="text-white/30">
                  •
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-white/75" aria-hidden="true" />
                  <span>{heroGame.players}</span>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-white/55">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{heroGame.duration}</span>
                </span>
              </div>

              <h1 className="font-arcade text-2xl sm:text-4xl lg:text-5xl landscape:text-xl leading-[1.04] tracking-wide text-white uppercase">
                {heroGame.title}
              </h1>

              <p className="max-w-xl text-xs sm:text-sm lg:text-base leading-relaxed text-white/72 line-clamp-2 landscape:line-clamp-1">
                {heroGame.description}
              </p>

              <div className="mt-1 flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  data-tv-autofocus={mode === 'tv' ? 'true' : undefined}
                  onClick={() => onPlayGame(heroGame)}
                  className="inline-flex min-h-[44px] lg:min-h-[48px] items-center justify-center gap-2 rounded-full bg-white px-5 sm:px-7 text-xs sm:text-sm lg:text-base font-semibold tracking-wide text-[#090A0F] uppercase transition-colors hover:bg-white/92 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
                >
                  <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                  <span>SPIELEN</span>
                </button>

                {onPlayBots && (
                  <button
                    type="button"
                    onClick={() => onPlayBots(heroGame)}
                    className="inline-flex min-h-[44px] lg:min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.09] px-4 sm:px-5 text-xs sm:text-sm lg:text-base font-semibold tracking-wide text-white uppercase transition-colors hover:bg-white/[0.17] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
                  >
                    <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>MIT BOTS</span>
                  </button>
                )}

                <button
                  type="button"
                  aria-pressed={isHeroFavorite}
                  aria-label={
                    isHeroFavorite
                      ? `Favorit entfernen: ${heroGame.title}`
                      : `Favorit hinzufügen: ${heroGame.title}`
                  }
                  onClick={() => onToggleFavorite(heroGame.id)}
                  className={`inline-flex min-h-[44px] min-w-[44px] lg:min-h-[48px] lg:min-w-[48px] items-center justify-center rounded-full border transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer ${
                    isHeroFavorite
                      ? 'border-[#E50914]/70 bg-[#E50914]/22 text-[#FF6B73] hover:bg-[#E50914]/32'
                      : 'border-white/15 bg-white/[0.09] text-white/85 hover:bg-white/[0.17] hover:text-white'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 sm:h-5 sm:w-5 ${isHeroFavorite ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </section>

          {/* 4. Einheitliches Spiele-Regal (16:9 Kino-Poster-Karten) */}
          <section
            aria-label="Spiele-Regal"
            className="flex shrink-0 flex-col justify-end landscape:pb-2"
          >
            <div
              className={
                mode === 'tv'
                  ? 'no-scrollbar flex flex-nowrap items-stretch gap-4 overflow-x-auto overflow-y-hidden p-2'
                  : 'no-scrollbar flex flex-nowrap items-stretch gap-3 overflow-x-auto overflow-y-hidden p-1.5 landscape:grid landscape:grid-cols-2 landscape:gap-3 landscape:overflow-x-hidden landscape:overflow-y-auto'
              }
            >
              {games.map((game) => {
                const isSelected = heroGame.id === game.id;
                return (
                  <div
                    key={game.id}
                    className={`group relative aspect-[16/9] overflow-hidden rounded-2xl bg-[#11131D] transition-[transform,box-shadow] duration-150 ${
                      mode === 'tv'
                        ? 'w-[220px] lg:w-[250px] xl:w-[270px] shrink-0'
                        : 'w-[215px] sm:w-[240px] shrink-0 landscape:w-full'
                    } ${
                      isSelected
                        ? 'ring-2 ring-white shadow-[0_12px_28px_rgba(0,0,0,0.65)]'
                        : 'ring-1 ring-white/12 hover:ring-white/40'
                    }`}
                  >
                    <button
                      type="button"
                      data-tv-card={mode === 'tv' ? 'true' : undefined}
                      aria-label={
                        mode === 'tv'
                          ? `${game.title} spielen`
                          : `${game.title} im Hero auswählen`
                      }
                      aria-pressed={mode === 'smartphone' ? isSelected : undefined}
                      onFocus={() => handleSelectGame(game.id)}
                      onMouseEnter={() => handleSelectGame(game.id)}
                      onClick={() => {
                        if (mode === 'tv') {
                          onPlayGame(game);
                        } else {
                          handleSelectGame(game.id);
                        }
                      }}
                      className="relative block h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <GamePreviewArtwork
                        gameId={game.id}
                        variant="card"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090A0F]/95 via-[#090A0F]/35 to-transparent"
                      />
                      <div
                        className={`absolute right-3 bottom-2.5 left-3 flex flex-col gap-0.5 ${
                          mode === 'smartphone' ? 'pr-12' : ''
                        }`}
                      >
                        <span className="font-arcade truncate text-sm sm:text-base tracking-wide text-white uppercase leading-tight">
                          {game.title}
                        </span>
                        <span className="text-[11px] font-medium tracking-wide text-white/70 uppercase">
                          {game.players}
                        </span>
                      </div>
                    </button>

                    {/* Smartphone: Direkte Play-Overlay-Pill ohne verschachtelten Button */}
                    {mode === 'smartphone' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayGame(game);
                        }}
                        aria-label={`${game.title} direkt starten`}
                        className="absolute right-2.5 bottom-2.5 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white text-[#090A0F] shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
                      >
                        <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default CinemaHeroAndShelf;
