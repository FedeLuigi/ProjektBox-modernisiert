import { useEffect, useRef, useState } from 'react';
import { Bot, Heart, Play, QrCode, Search, X } from 'lucide-react';
import type { NavSection } from '@projektbox/shared/types';
import {
  ACCENT_PALETTES,
  GamePreviewArtwork,
  SECTION_ITEMS,
  type Game,
} from '@projektbox/ui';

export interface OpenGalleryLayoutProps {
  games: Game[];
  favoriteIds: string[];
  activeSection: NavSection;
  searchQuery: string;
  filterCounts: Partial<Record<NavSection, number>>;
  onSelectGame: (gameId: string) => void;
  onLaunchGame: (game: Game, tvMode: boolean) => void;
  onToggleFavorite: (gameId: string) => void;
  onSelectSection: (sec: NavSection) => void;
  onSearchChange: (q: string) => void;
  hasActiveLobby?: boolean;
  onOpenActiveLobby?: () => void;
  onOpenTvJoin?: () => void;
  onOpenSimulation?: () => void;
}

function OpenEmptyState({
  activeSection,
  onReset,
}: {
  activeSection: NavSection;
  onReset: () => void;
}) {
  return (
    <div className="my-auto flex flex-col items-center justify-center gap-3 px-4 py-8 text-center">
      <p className="font-arcade text-sm sm:text-base tracking-wider text-[#E2E8F0] uppercase [text-wrap:balance]">
        {activeSection === 'favorites'
          ? 'NOCH KEINE FAVORITEN MARKIERT'
          : activeSection === 'recent'
            ? 'NOCH KEIN SPIEL ZULETZT GESPIELT'
            : 'KEIN SPIEL FÜR DIESE SUCHE GEFUNDEN'}
      </p>
      <button
        type="button"
        onClick={onReset}
        className="font-arcade inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F59E0B]/60 bg-transparent px-5 py-2 text-xs tracking-wider text-[#FDE68A] uppercase transition hover:bg-[#F59E0B]/15 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24]"
      >
        ALLE SPIELE ZEIGEN
      </button>
    </div>
  );
}

/**
 * Adaptive Suchleiste auf Höhe der Filter-Tabs:
 * Zeigt bei ausreichendem Platz das vollständige Eingabefeld und schrumpft bei Platzmangel
 * automatisch zu einem kompakten Such-Icon (>= 44x44 px Touch-Ziel).
 */
function AdaptiveSearchBar({
  searchQuery,
  onSearchChange,
  isCompact,
}: {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isCompact: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const showFullInput = !isCompact || isExpanded || searchQuery.length > 0;

  const handleExpand = () => {
    setIsExpanded(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const handleClearOrCollapse = () => {
    if (searchQuery.length > 0) {
      onSearchChange('');
      if (isCompact) {
        setIsExpanded(false);
      } else {
        inputRef.current?.focus();
      }
      return;
    }
    setIsExpanded(false);
  };

  if (!showFullInput) {
    return (
      <button
        type="button"
        onClick={handleExpand}
        title="Spiele durchsuchen"
        aria-label="Suche öffnen"
        className="flex min-h-[44px] min-w-[44px] landscape:min-h-[40px] landscape:min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-[#94A3B8] transition-colors hover:border-[#38BDF8]/60 hover:text-white cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  }

  return (
    <div
      className={`flex min-h-[44px] landscape:min-h-[40px] shrink-0 items-center border-b-2 border-white/25 transition-all focus-within:border-[#38BDF8] ${
        isCompact ? 'w-full min-[540px]:w-48' : 'w-48 lg:w-56'
      }`}
    >
      <Search className="mr-2 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        onBlur={() => {
          if (isCompact && searchQuery.length === 0) {
            setIsExpanded(false);
          }
        }}
        placeholder="SPIEL FINDEN..."
        aria-label="Spiele durchsuchen"
        className="font-arcade w-full min-w-0 bg-transparent text-xs text-white placeholder:text-white/45 uppercase focus:outline-none"
      />
      {(searchQuery.length > 0 || isCompact) && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClearOrCollapse}
          aria-label={searchQuery.length > 0 ? 'Suche löschen' : 'Suche schließen'}
          className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center text-white/65 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Moderne Open-Design Mobile Party-Konsole:
 * Direkte Schnellstart-Leiste, klare Filter-Tabs mit adaptiver Suche und luftige Spiele-Galerie
 * (Hochformat mit 16:9 Artwork, Querformat als kompakte 2-Spalten-Karten).
 */
export function OpenGalleryLayout({
  games,
  favoriteIds,
  activeSection,
  searchQuery,
  filterCounts,
  onSelectGame,
  onLaunchGame,
  onToggleFavorite,
  onSelectSection,
  onSearchChange,
  hasActiveLobby = false,
  onOpenActiveLobby,
  onOpenTvJoin,
  onOpenSimulation,
}: OpenGalleryLayoutProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 720 : false
  );

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      const nextCompact = width < 660;
      setIsCompact((prev) => (prev === nextCompact ? prev : nextCompact));
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const showJoinAction = Boolean(onOpenTvJoin || (hasActiveLobby && onOpenActiveLobby));
  const showQuickStart = showJoinAction || Boolean(onOpenSimulation);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 flex-col gap-2.5 landscape:gap-1.5 px-1.5 sm:px-3 pt-2.5 landscape:pt-1">
      {/* Schnellstart-Leiste direkt im Hauptbereich (ohne verschachtelte Kästen oder Erklärtexte) */}
      {showQuickStart && (
        <div className="flex w-full shrink-0 flex-wrap min-[340px]:flex-nowrap items-stretch gap-2 sm:gap-3 landscape:gap-2 [&>button]:min-w-0 [&>button]:flex-1">
          {showJoinAction && (
            <button
              type="button"
              onClick={hasActiveLobby && onOpenActiveLobby ? onOpenActiveLobby : onOpenTvJoin}
              className={`font-arcade inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2 text-[11px] min-[400px]:text-xs sm:text-sm tracking-wide uppercase transition-all cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
                hasActiveLobby
                  ? 'border-[#34D399]/60 bg-[#10B981]/14 text-[#6EE7B7] hover:bg-[#10B981]/22'
                  : 'border-[#F59E0B]/55 bg-[#F59E0B]/12 text-[#FDE68A] hover:bg-[#F59E0B]/20'
              }`}
            >
              {hasActiveLobby ? (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399] animate-pulse"
                />
              ) : (
                <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="leading-tight text-center">
                {hasActiveLobby ? 'AKTIVE LOBBY ÖFFNEN' : 'RÄUME & CODE'}
              </span>
            </button>
          )}

          {onOpenSimulation && (
            <button
              type="button"
              onClick={onOpenSimulation}
              className="font-arcade inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#38BDF8]/50 bg-[#0284C7]/12 px-3 sm:px-4 py-2 text-[11px] min-[400px]:text-xs sm:text-sm tracking-wide text-[#BAE6FD] uppercase transition-all hover:bg-[#0284C7]/20 cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
            >
              <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="leading-tight text-center">MIT BOTS TESTEN</span>
            </button>
          )}
        </div>
      )}

      {/* Filter-Tabs links (einzeilig ohne Umbruch) & adaptive Suchleiste rechts auf klarer Baseline */}
      <div
        ref={barRef}
        className="flex w-full shrink-0 flex-wrap min-[540px]:flex-nowrap items-center justify-between gap-x-2.5 gap-y-1 sm:gap-3"
      >
        <nav
          aria-label="Spielefilter"
          className="no-scrollbar flex min-w-0 flex-1 flex-nowrap items-center gap-x-3 sm:gap-x-4 lg:gap-x-5 overflow-x-auto px-0.5"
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
                className={`font-arcade relative inline-flex min-h-[44px] landscape:min-h-[40px] shrink-0 items-center whitespace-nowrap text-[11px] sm:text-xs lg:text-sm tracking-wide uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
                  active ? 'text-[#FDE68A]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <span>{item.shortLabel}</span>
                {count > 0 && <span className="ml-1 tabular-nums opacity-75">({count})</span>}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-1 left-0 h-[3px] rounded-full bg-[#F59E0B] shadow-[0_0_10px_#F59E0B]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <AdaptiveSearchBar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          isCompact={isCompact}
        />
      </div>

      {games.length === 0 ? (
        <OpenEmptyState
          activeSection={activeSection}
          onReset={() => {
            onSelectSection('all');
            onSearchChange('');
          }}
        />
      ) : (
        <div className="no-scrollbar flex-1 min-h-0 overflow-y-auto scroll-pb-4 py-1.5 sm:py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 landscape:grid-cols-2 gap-6 sm:gap-7 landscape:gap-3 pb-4 landscape:pb-2">
            {games.map((game) => {
              const isFav = favoriteIds.includes(game.id);
              const palette = ACCENT_PALETTES[game.accent];

              return (
                <article
                  key={game.id}
                  className="group flex flex-col gap-2.5 landscape:flex-row landscape:items-center landscape:gap-2.5 landscape:rounded-2xl landscape:border landscape:border-white/10 landscape:bg-white/[0.03] landscape:p-2"
                >
                  {/* Sauberes Artwork ohne Overlay-Pills */}
                  <button
                    type="button"
                    onClick={() => onSelectGame(game.id)}
                    aria-label={`${game.title} öffnen`}
                    className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-2xl border border-white/15 shadow-[0_12px_28px_rgba(0,0,0,0.4)] transition-transform duration-200 group-hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] landscape:w-24 min-[780px]:landscape:w-28 landscape:aspect-[16/10] landscape:rounded-xl landscape:shadow-none landscape:group-hover:translate-y-0"
                  >
                    <GamePreviewArtwork
                      gameId={game.id}
                      variant="card"
                      className="h-full w-full object-cover"
                    />
                  </button>

                  {/* Spieltitel, Beschreibung, Meta & direkte Touch-Aktionen */}
                  <div className="flex min-w-0 flex-1 flex-col gap-2 landscape:flex-row landscape:items-center landscape:justify-between landscape:gap-2">
                    <div className="min-w-0 flex-1 px-0.5 landscape:px-0">
                      <h3 className="font-arcade text-base sm:text-lg landscape:text-xs min-[780px]:landscape:text-sm tracking-wide text-white uppercase leading-tight [text-wrap:balance] line-clamp-1 landscape:line-clamp-2">
                        {game.title}
                      </h3>
                      <p className="mt-0.5 text-xs sm:text-sm text-[#94A3B8] line-clamp-2 [text-wrap:pretty] landscape:hidden">
                        {game.description}
                      </p>
                      <p className="mt-0.5 hidden text-[11px] font-medium text-[#CBD5E1]/80 truncate landscape:block">
                        {game.players} • {game.duration}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-0.5 landscape:justify-end landscape:px-0 landscape:shrink-0">
                      <span className="text-xs font-medium text-[#CBD5E1]/85 truncate landscape:hidden">
                        {game.players} • {game.duration}
                      </span>

                      <div className="flex shrink-0 items-center gap-2 landscape:gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLaunchGame(game, false)}
                          style={{
                            backgroundColor: palette.bg,
                            borderColor: palette.topBorder,
                          }}
                          aria-label={`Spielen: ${game.title}`}
                          className="font-arcade inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-4 landscape:px-2.5 text-xs tracking-wider text-white uppercase shadow-[0_6px_18px_rgba(0,0,0,0.35)] transition-transform hover:scale-[1.03] active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                          <span className="landscape:hidden min-[760px]:landscape:inline">
                            SPIELEN
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleFavorite(game.id)}
                          aria-label={`${game.title} als Favorit ${isFav ? 'entfernen' : 'markieren'}`}
                          aria-pressed={isFav}
                          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDA4AF] ${
                            isFav
                              ? 'border-[#FDA4AF]/80 bg-[#E11D48]/85 text-white shadow-[0_4px_14px_rgba(225,29,72,0.35)]'
                              : 'border-white/20 bg-white/[0.04] text-white/80 hover:border-white/35 hover:text-white'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
