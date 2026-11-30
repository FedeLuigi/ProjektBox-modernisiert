import { Bot, QrCode, Settings, Tv, User } from 'lucide-react';
import { Avatar, type AvatarConfig } from '../Avatar';

export interface CinemaTopBarProps {
  mode: 'tv' | 'smartphone';
  avatar?: AvatarConfig;
  playerName?: string;
  hasActiveLobby?: boolean;
  hasAppUpdate?: boolean;
  onOpenProfile?: () => void;
  onOpenActiveLobby?: () => void;
  onOpenTvJoin?: () => void;
  onOpenSimulation?: () => void;
  onOpenSettings: () => void;
}

const FROSTED_PILL_BASE =
  'min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.09] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold tracking-wide text-white uppercase whitespace-nowrap transition-colors hover:bg-white/[0.17] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer';

/**
 * Einheitliche Cinema-Kopfzeile für TV & Smartphone mit identischen Pill-Höhen
 * und garantiert einzeiliger Darstellung ohne Umbruch auf schmalen Viewports.
 */
export function CinemaTopBar({
  mode,
  avatar,
  playerName,
  hasActiveLobby = false,
  hasAppUpdate = false,
  onOpenProfile,
  onOpenActiveLobby,
  onOpenTvJoin,
  onOpenSimulation,
  onOpenSettings,
}: CinemaTopBarProps) {
  return (
    <div className="mx-auto w-full max-w-[1600px] shrink-0 pt-[max(10px,env(safe-area-inset-top,0px))] pb-1.5 sm:pb-2 pl-[max(14px,env(safe-area-inset-left,0px))] pr-[max(14px,env(safe-area-inset-right,0px))] sm:pl-[max(24px,env(safe-area-inset-left,0px))] sm:pr-[max(24px,env(safe-area-inset-right,0px))] lg:pl-[max(40px,env(safe-area-inset-left,0px))] lg:pr-[max(40px,env(safe-area-inset-right,0px))]">
      <header className="relative z-30 flex w-full flex-nowrap items-center justify-between gap-2 sm:gap-4 py-1">
        {/* Linke Seite: Brand + TV-Chip (TV) oder Profil-Chip (Smartphone) */}
        <div className="flex min-w-0 flex-nowrap items-center gap-2.5 sm:gap-3.5">
          <span className="font-arcade shrink-0 text-lg sm:text-2xl lg:text-3xl tracking-wider text-white uppercase select-none">
            PROJEKT <span className="text-[#E50914]">BOX</span>
          </span>

          {mode === 'tv' ? (
            <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 text-[11px] font-semibold tracking-[0.16em] text-white/85 uppercase select-none">
              <Tv className="h-3.5 w-3.5 text-[#E50914]" aria-hidden="true" />
              <span>TV</span>
            </span>
          ) : (
            onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label={playerName ? `Profil anpassen: ${playerName}` : 'Profil & Avatar anpassen'}
                className="inline-flex min-h-[44px] min-w-[44px] max-w-[150px] sm:max-w-[220px] shrink items-center gap-2 rounded-full border border-white/15 bg-white/[0.09] p-1.5 sm:pr-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.17] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
              >
                {avatar ? (
                  <Avatar config={avatar} size={30} className="shrink-0" />
                ) : (
                  <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                {playerName && (
                  <span className="hidden min-[380px]:inline truncate text-xs sm:text-sm font-semibold text-white/95">
                    {playerName}
                  </span>
                )}
              </button>
            )
          )}
        </div>

        {/* Rechte Seite: Ruhige Frosted-Pills, einzeilig */}
        <div className="flex shrink-0 flex-nowrap items-center justify-end gap-1.5 sm:gap-2.5">
          {hasActiveLobby && onOpenActiveLobby && (
            <button
              type="button"
              onClick={onOpenActiveLobby}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold tracking-wide text-emerald-200 uppercase whitespace-nowrap transition-colors hover:bg-emerald-500/30 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]"
              />
              <span className="sm:hidden">LOBBY</span>
              <span className="hidden sm:inline">LOBBY AKTIV</span>
            </button>
          )}

          {mode === 'smartphone' && !hasActiveLobby && onOpenTvJoin && (
            <button
              type="button"
              onClick={onOpenTvJoin}
              className={`${FROSTED_PILL_BASE} hidden sm:inline-flex`}
            >
              <QrCode className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
              <span>MIT TV SPIELEN</span>
            </button>
          )}

          {onOpenSimulation && (
            <button
              type="button"
              onClick={onOpenSimulation}
              aria-label="Mit Bots spielen"
              className={`${FROSTED_PILL_BASE} inline-flex max-sm:min-w-[44px] max-sm:px-3`}
            >
              <Bot className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
              <span className="hidden sm:inline">MIT BOTS</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={hasAppUpdate ? 'Einstellungen (Update verfügbar)' : 'Einstellungen'}
            className={`${FROSTED_PILL_BASE} relative inline-flex max-sm:min-w-[44px] max-sm:px-3`}
          >
            <Settings className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
            <span className="hidden sm:inline">EINSTELLUNGEN</span>
            {hasAppUpdate && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 sm:static h-2 w-2 shrink-0 rounded-full bg-[#E50914] shadow-[0_0_8px_#E50914]"
              />
            )}
          </button>
        </div>
      </header>
    </div>
  );
}

export default CinemaTopBar;
