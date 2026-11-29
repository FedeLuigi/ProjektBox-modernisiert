import { Bot, QrCode, Settings } from 'lucide-react';
import { PlayerAvatarButton, type AvatarConfig } from '@projektbox/ui';

export interface MainMenuHeaderProps {
  avatar?: AvatarConfig;
  hasActiveLobby?: boolean;
  hasAppUpdate?: boolean;
  onOpenProfile: () => void;
  onOpenSimulation?: () => void;
  onOpenTvJoin: () => void;
  onOpenActiveLobby?: () => void;
  onOpenSettings: () => void;
}

/**
 * Luftige Konsolen-Kopfzeile im Open-Design:
 * Avatar + PROJEKT BOX links • optionaler Bot-Shortcut (ab Tablet), CODE / QR & OPTIONEN rechts.
 */
export function MainMenuHeader({
  avatar,
  hasActiveLobby = false,
  hasAppUpdate = false,
  onOpenProfile,
  onOpenSimulation,
  onOpenTvJoin,
  onOpenActiveLobby,
  onOpenSettings,
}: MainMenuHeaderProps) {
  return (
    <div className="mx-auto w-full max-w-6xl shrink-0 px-1.5 sm:px-3">
      <header className="tablet-header landscape-top-bar relative z-30 flex min-h-11 w-full flex-nowrap items-center justify-between gap-2 sm:gap-3 border-b border-white/12 py-1.5 landscape:py-1">
        {/* Links: Avatar (klickbar -> Profil/Avatar) + kompakter Brand (im Landscape verborgen) */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="shrink-0 rounded-full ring-1 ring-white/20 shadow-[0_4px_14px_rgba(0,0,0,0.35)] [&_button]:min-h-[44px] [&_button]:min-w-[44px]">
            <PlayerAvatarButton avatar={avatar} onClick={onOpenProfile} />
          </div>

          <div className="landscape-hide-logo landscape:hidden! min-w-0 border-b-2 border-[#F59E0B] px-0.5 pb-0.5 select-none">
            <span className="font-arcade block truncate text-sm sm:text-base lg:text-xl tracking-wider text-white uppercase drop-shadow-[0_2px_10px_rgba(15,23,42,0.75)]">
              PROJEKT <span className="text-[#FBBF24]">BOX</span>
            </span>
          </div>
        </div>

        {/* Rechts: Optionaler Tablet-Shortcut, CODE / QR (oder LOBBY ÖFFNEN) & OPTIONEN */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {onOpenSimulation && (
            <button
              type="button"
              onClick={onOpenSimulation}
              title="Mit Bots testen"
              className="font-arcade hidden md:inline-flex landscape:hidden! min-h-[44px] items-center gap-1.5 rounded-xl border border-[#38BDF8]/50 bg-[#0284C7]/12 px-3 text-xs tracking-wider text-[#BAE6FD] uppercase transition-all hover:bg-[#0284C7]/22 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
            >
              <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">MIT BOTS</span>
            </button>
          )}

          <button
            type="button"
            onClick={hasActiveLobby && onOpenActiveLobby ? onOpenActiveLobby : onOpenTvJoin}
            title={
              hasActiveLobby
                ? 'Zur laufenden Lobby zurückkehren'
                : 'Lobby per Code oder QR-Code beitreten'
            }
            className={`font-arcade inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 sm:px-3.5 text-xs tracking-wider uppercase transition-all cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
              hasActiveLobby
                ? 'border-[#34D399]/60 bg-[#10B981]/15 text-[#6EE7B7] hover:bg-[#10B981]/25'
                : 'border-[#F59E0B]/55 bg-transparent text-[#FDE68A] hover:bg-[#F59E0B]/15'
            }`}
          >
            {hasActiveLobby ? (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399] animate-pulse"
              />
            ) : (
              <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {hasActiveLobby ? 'LOBBY ÖFFNEN' : 'CODE / QR'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title={
              hasAppUpdate
                ? 'Optionen & Einstellungen öffnen (App-Update verfügbar)'
                : 'Optionen & Einstellungen öffnen'
            }
            aria-label={hasAppUpdate ? 'Optionen – App-Update verfügbar' : 'Optionen'}
            className="font-arcade relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-transparent px-2.5 sm:px-3 text-xs tracking-wider text-white/85 uppercase transition-all hover:bg-white/10 hover:text-white cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline whitespace-nowrap">OPTIONEN</span>
            {hasAppUpdate && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#F59E0B] ring-2 ring-[#0B1120]"
              />
            )}
          </button>
        </div>
      </header>
    </div>
  );
}
