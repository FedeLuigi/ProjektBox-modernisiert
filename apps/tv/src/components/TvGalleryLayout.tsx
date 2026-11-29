import { useMemo, useState } from 'react';
import { Clock, Heart, Search, Tv, Users, X } from 'lucide-react';
import type { NavSection } from '@projektbox/shared/types';
import {
  ACCENT_PALETTES,
  GamePreviewArtwork,
  SECTION_ITEMS,
  type Game,
} from '@projektbox/ui';

export interface TvGalleryLayoutProps {
  games: Game[];
  favoriteIds: string[];
  activeSection: NavSection;
  searchQuery: string;
  filterCounts: Partial<Record<NavSection, number>>;
  onLaunchTvGame: (game: Game) => void;
  onToggleFavorite: (gameId: string) => void;
  onSelectSection: (sec: NavSection) => void;
  onSearchChange: (q: string) => void;
}

const TV_FILTER_LABELS: Record<NavSection, string> = {
  all: 'ALLE',
  duel: 'DUELL',
  party: 'PARTY',
  favorites: 'FAVORITEN',
  recent: 'ZULETZT',
};

export function TvGalleryLayout({
  games,
  favoriteIds,
  activeSection,
  searchQuery,
  filterCounts,
  onLaunchTvGame,
  onToggleFavorite,
  onSelectSection,
  onSearchChange,
}: TvGalleryLayoutProps) {
  const [spotlightGameId, setSpotlightGameId] = useState<string | null>(null);

  const spotlightGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.find((game) => game.id === spotlightGameId) ?? games[0];
  }, [games, spotlightGameId]);

  const spotlightPalette = spotlightGame ? ACCENT_PALETTES[spotlightGame.accent] : null;
  const isSpotlightFavorite = spotlightGame ? favoriteIds.includes(spotlightGame.id) : false;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 min-h-0 flex-col gap-4 lg:gap-5 px-4 sm:px-6 lg:px-10 pt-2 pb-4 lg:pb-6">
      {/* Ruhige Konsolen-Leiste: Filter-Tabs links, Suchfeld rechts auf einer Achse */}
      <div className="flex w-full shrink-0 items-center justify-between gap-4">
        <nav
          aria-label="Spielefilter"
          className="no-scrollbar flex min-w-0 items-center gap-2 lg:gap-4 overflow-x-auto p-1"
        >
          {SECTION_ITEMS.map((item) => {
            const active = activeSection === item.id;
            const count = filterCounts[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectSection(item.id)}
                className={`font-arcade relative shrink-0 rounded-lg px-2.5 py-2 text-sm lg:text-base tracking-wider uppercase transition-colors duration-150 cursor-pointer ${
                  active ? 'text-[#FDE68A]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <span>{TV_FILTER_LABELS[item.id]}</span>
                {count > 0 && (
                  <span className="ml-1.5 text-xs lg:text-sm tabular-nums opacity-80">
                    ({count})
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 bottom-0.5 left-2 h-[3px] rounded-full bg-[#F59E0B] shadow-[0_0_12px_#F59E0B]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="tv-search-box flex h-11 w-60 lg:w-72 xl:w-80 shrink-0 items-center rounded-xl border border-white/18 bg-white/[0.04] px-3.5 transition-all">
          <Search className="mr-2.5 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="SPIEL FINDEN..."
            aria-label="Spiele durchsuchen"
            data-tv-search-input="true"
            className="font-arcade w-full min-w-0 border-0 bg-transparent text-sm text-white placeholder:text-white/45 uppercase focus:outline-none"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Suche löschen"
              className="ml-1.5 rounded-md p-1 text-white/70 transition-colors hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {games.length === 0 || !spotlightGame ? (
        <div className="my-auto flex flex-col items-center justify-center gap-4 py-12 text-center">
          <p className="font-arcade text-xl text-[#E2E8F0] uppercase">
            KEIN SPIEL GEFUNDEN
          </p>
          <button
            type="button"
            data-tv-autofocus="true"
            onClick={() => {
              onSelectSection('all');
              onSearchChange('');
            }}
            className="font-arcade h-12 rounded-xl border border-[#F59E0B]/60 bg-[#F59E0B]/15 px-6 text-sm tracking-wider text-[#FDE68A] uppercase transition-[transform,background-color] duration-150 hover:bg-[#F59E0B]/25 active:scale-[0.98] cursor-pointer"
          >
            ALLE SPIELE ZEIGEN
          </button>
        </div>
      ) : (
        <>
          {/* Luftiges Hero-Spotlight (Open Design – ohne Kastenrahmen) */}
          <section
            aria-label="Ausgewähltes Spiel"
            className="relative grid shrink-0 grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10 py-1 lg:py-2"
          >
            <div className="flex min-w-0 flex-col items-start gap-2.5 lg:col-span-6 lg:gap-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs lg:text-sm font-semibold tracking-[0.16em] text-[#94A3B8] uppercase">
                <span style={{ color: spotlightPalette?.topBorder || '#FBBF24' }}>
                  {spotlightGame.gameType === 'duel' ? 'DUELL-MODUS' : 'PARTY-MODUS'}
                </span>
                <span className="text-white/30" aria-hidden="true">
                  /
                </span>
                <span className="text-[#CBD5E1]">{spotlightGame.category}</span>
              </div>

              <h1 className="font-arcade text-3xl lg:text-4xl xl:text-5xl tracking-wide text-white uppercase leading-[1.06]">
                {spotlightGame.title}
              </h1>

              <p className="max-w-xl text-sm lg:text-base xl:text-lg leading-relaxed text-[#CBD5E1] line-clamp-2">
                {spotlightGame.description}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-sm lg:text-base font-medium text-[#E2E8F0]">
                <span className="inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  <span>{spotlightGame.players}</span>
                </span>
                <span className="text-white/30" aria-hidden="true">
                  •
                </span>
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#7DD3FC]" aria-hidden="true" />
                  <span>{spotlightGame.duration}</span>
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-tv-autofocus="true"
                  onClick={() => onLaunchTvGame(spotlightGame)}
                  className="font-arcade inline-flex h-12 lg:h-13 items-center gap-2.5 rounded-xl bg-[#F59E0B] px-6 lg:px-7 text-sm lg:text-base tracking-wider text-[#0B1120] uppercase shadow-[0_10px_28px_rgba(245,158,11,0.3)] transition-[transform,background-color,box-shadow] duration-150 ease-out hover:bg-[#FBBF24] active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
                >
                  <Tv className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>RAUM ÖFFNEN</span>
                </button>

                <button
                  type="button"
                  aria-pressed={isSpotlightFavorite}
                  aria-label={
                    isSpotlightFavorite
                      ? `Favorit entfernen: ${spotlightGame.title}`
                      : `Favorit hinzufügen: ${spotlightGame.title}`
                  }
                  onClick={() => onToggleFavorite(spotlightGame.id)}
                  className={`font-arcade inline-flex h-12 lg:h-13 min-w-12 items-center gap-2 rounded-xl border px-4 lg:px-5 text-sm lg:text-base tracking-wider uppercase transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${
                    isSpotlightFavorite
                      ? 'border-rose-400/65 bg-rose-500/20 text-[#FECDD3] hover:bg-rose-500/30'
                      : 'border-white/20 bg-white/[0.06] text-[#F8FAFC] hover:bg-white/[0.12]'
                  }`}
                >
                  <Heart
                    className={`h-5 w-5 shrink-0 ${isSpotlightFavorite ? 'fill-current text-rose-400' : ''}`}
                    aria-hidden="true"
                  />
                  <span>FAVORIT</span>
                </button>
              </div>
            </div>

            <div className="relative flex justify-end lg:col-span-6">
              <div
                aria-hidden="true"
                style={{
                  background: spotlightPalette
                    ? `radial-gradient(circle at 60% 50%, ${spotlightPalette.bg}55 0%, transparent 70%)`
                    : undefined,
                }}
                className="pointer-events-none absolute -inset-4 blur-2xl opacity-75"
              />
              <div className="relative aspect-[16/9] w-full max-w-[440px] xl:max-w-[540px] 2xl:max-w-[600px] overflow-hidden rounded-2xl">
                <GamePreviewArtwork
                  gameId={spotlightGame.id}
                  variant="hero"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#0B1120_0%,transparent_18%,transparent_88%,#0B1120_100%),linear-gradient(180deg,rgba(11,17,32,0.32)_0%,transparent_24%,transparent_72%,#0B1120_100%)]"
                />
              </div>
            </div>
          </section>

          {/* Konsolen-Spieleleiste */}
          <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto p-1.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4 lg:gap-5 p-1.5">
              {games.map((game) => {
                const isSelected = spotlightGame.id === game.id;
                return (
                  <div key={game.id} className="flex flex-col gap-2">
                    <button
                      type="button"
                      data-tv-card="true"
                      aria-label={`${game.title} – Raum öffnen`}
                      onFocus={() => setSpotlightGameId(game.id)}
                      onMouseEnter={() => setSpotlightGameId(game.id)}
                      onClick={() => onLaunchTvGame(game)}
                      className={`relative aspect-[16/10] w-full overflow-hidden rounded-2xl border-2 bg-[#0F172A]/60 text-left shadow-[0_12px_26px_rgba(0,0,0,0.4)] transition-[transform,border-color,box-shadow] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${
                        isSelected ? 'border-white/55' : 'border-white/15 hover:border-white/40'
                      }`}
                    >
                      <GamePreviewArtwork
                        gameId={game.id}
                        variant="card"
                        className="h-full w-full object-cover"
                      />
                    </button>

                    <span
                      className={`font-arcade px-0.5 text-sm xl:text-base tracking-wide uppercase leading-snug line-clamp-1 transition-colors ${
                        isSelected ? 'text-white' : 'text-[#CBD5E1]'
                      }`}
                    >
                      {game.title}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
