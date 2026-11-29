import { Bot, LogIn, Settings, Trophy, UserCheck } from 'lucide-react';
import { PlayerAvatarButton, type AvatarConfig } from '@projektbox/ui';

export interface MainMenuHeaderProps {
  avatar?: AvatarConfig;
  playerName?: string;
  hasActiveLobby?: boolean;
  hasAppUpdate?: boolean;
  isGuestAccount?: boolean;
  onOpenProfile?: () => void;
  onOpenAccount: () => void;
  onOpenLeaderboard: () => void;
  onOpenSimulation?: () => void;
  onOpenTvJoin: () => void;
  onOpenActiveLobby?: () => void;
  onOpenSettings: () => void;
}

/**
 * Luftige Konsolen-Kopfzeile im Open-Design:
 * Avatar (öffnet Konto & Profil) + PROJEKT BOX (im Landscape inkl. Nutzername) links •
 * optionaler Bot-Shortcut, aktiver Lobby-Status, Konto-Shortcut (ab Tablet), RANGLISTE & OPTIONEN rechts.
 */
export function MainMenuHeader({
  avatar,
  playerName,
  hasActiveLobby = false,
  hasAppUpdate = false,
  isGuestAccount = true,
  onOpenAccount,
  onOpenLeaderboard,
  onOpenSimulation,
  onOpenTvJoin,
  onOpenActiveLobby,
  onOpenSettings,
}: MainMenuHeaderProps) {
  return (
    <div className="mx-auto w-full max-w-6xl shrink-0 px-1.5 sm:px-3">
      <header className="tablet-header landscape-top-bar relative z-30 flex min-h-11 w-full flex-nowrap items-center justify-between gap-2 sm:gap-3 border-b border-white/12 py-1.5 landscape:py-1">
        {/* Links: Avatar (klickbar -> Konto & Profil) + Wortmarke (auch im Landscape ausgewogen) */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div
            className={`shrink-0 rounded-full ring-1 shadow-[0_4px_14px_rgba(0,0,0,0.35)] [&_button]:min-h-[44px] [&_button]:min-w-[44px] ${
              !isGuestAccount ? 'ring-[#34D399]/75' : 'ring-white/30'
            }`}
          >
            <PlayerAvatarButton avatar={avatar} onClick={onOpenAccount} />
          </div>

          <div className="min-w-0 border-b-2 border-[#F59E0B] px-0.5 pb-0.5 select-none">
            <span className="font-arcade block truncate text-sm sm:text-base landscape:text-sm lg:text-xl tracking-wider text-white uppercase drop-shadow-[0_2px_10px_rgba(15,23,42,0.75)]">
              PROJEKT <span className="text-[#FBBF24]">BOX</span>
            </span>
          </div>

          {playerName && (
            <span className="hidden landscape:inline-block max-w-[140px] truncate border-l border-white/15 pl-2.5 text-xs font-medium tracking-wide text-[#CBD5E1] select-none">
              {playerName}
            </span>
          )}
        </div>

        {/* Rechts: Optionaler Tablet-Shortcut, aktiver Lobby-Status, Konto (ab md), RANGLISTE & OPTIONEN */}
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

          {hasActiveLobby && (
            <button
              type="button"
              onClick={onOpenActiveLobby ?? onOpenTvJoin}
              title="Zur laufenden Lobby zurückkehren"
              className="font-arcade inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#34D399]/60 bg-[#10B981]/15 px-2.5 sm:px-3.5 text-xs tracking-wider text-[#6EE7B7] uppercase transition-all hover:bg-[#10B981]/25 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399]"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399] animate-pulse"
              />
              <span className="whitespace-nowrap">
                LOBBY <span className="hidden sm:inline">ÖFFNEN</span>
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAccount}
            title={
              isGuestAccount
                ? 'Anmelden oder Spielerkonto erstellen'
                : 'Mein Spielerkonto öffnen'
            }
            className={`font-arcade hidden md:inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs tracking-wider uppercase transition-all cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 ${
              isGuestAccount
                ? 'border-white/20 bg-transparent text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline-white'
                : 'border-[#34D399]/50 bg-[#10B981]/12 text-[#A7F3D0] hover:bg-[#10B981]/22 focus-visible:outline-[#34D399]'
            }`}
          >
            {isGuestAccount ? (
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{isGuestAccount ? 'ANMELDEN' : 'KONTO'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            title="Rangliste & Statistik öffnen"
            aria-label="Rangliste & Statistik"
            className="font-arcade inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-2.5 md:px-3 text-xs tracking-wider text-[#FDE68A] uppercase transition-all hover:bg-[#F59E0B]/20 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24]"
          >
            <Trophy className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            <span className="hidden md:inline whitespace-nowrap">RANGLISTE</span>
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
            <span
              className={`${
                hasActiveLobby ? 'hidden lg:inline' : 'inline'
              } whitespace-nowrap`}
            >
              OPTIONEN
            </span>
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
