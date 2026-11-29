import { Bot, Settings, Trophy, Tv, User, UserCheck } from 'lucide-react';

export interface TvHeaderProps {
  hasActiveLobby?: boolean;
  isGuest?: boolean;
  accountName?: string | null;
  onOpenSimulation: () => void;
  onOpenActiveLobby?: () => void;
  onOpenLeaderboard: () => void;
  onOpenAccount: () => void;
  onOpenSettings: () => void;
}

export function TvHeader({
  hasActiveLobby = false,
  isGuest = true,
  accountName,
  onOpenSimulation,
  onOpenActiveLobby,
  onOpenLeaderboard,
  onOpenAccount,
  onOpenSettings,
}: TvHeaderProps) {
  return (
    <div className="mx-auto w-full max-w-[1600px] shrink-0 px-4 sm:px-6 lg:px-10">
      <header className="relative z-30 flex w-full flex-wrap items-center justify-between gap-4 lg:gap-6 py-2.5 sm:py-3">
        <div className="flex h-11 min-w-0 shrink-0 items-center gap-3.5">
          <span className="font-arcade truncate text-xl sm:text-2xl lg:text-3xl tracking-wider text-white uppercase">
            PROJEKT <span className="text-[#FBBF24]">BOX</span>
          </span>
          <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-xs font-semibold tracking-[0.18em] text-[#FDE68A] uppercase">
            <Tv className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
            <span>TV</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3">
          {hasActiveLobby && onOpenActiveLobby && (
            <button
              type="button"
              onClick={onOpenActiveLobby}
              className="font-arcade inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/18 px-4 text-xs sm:text-sm tracking-wider text-[#A7F3D0] uppercase transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-emerald-500/28 active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
            >
              <Tv className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
              <span className="whitespace-nowrap">TV-RAUM ÖFFNEN</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSimulation}
            className="font-arcade inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/14 px-4 text-xs sm:text-sm tracking-wider text-[#E0F2FE] uppercase transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-sky-500/24 active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
          >
            <Bot className="h-4 w-4 shrink-0 text-[#7DD3FC]" aria-hidden="true" />
            <span className="whitespace-nowrap">BOT-TEST</span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="font-arcade inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/14 px-4 text-xs sm:text-sm tracking-wider text-[#FDE68A] uppercase transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-amber-500/24 active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
          >
            <Trophy className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            <span className="whitespace-nowrap">RANGLISTE</span>
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            title={
              !isGuest && accountName
                ? `Angemeldet als ${accountName} – Konto öffnen`
                : 'Konto & Anmeldung öffnen'
            }
            className={`font-arcade inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-xs sm:text-sm tracking-wider uppercase transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${
              isGuest
                ? 'border-white/15 bg-white/[0.06] text-[#F8FAFC] hover:bg-white/[0.14]'
                : 'border-emerald-400/45 bg-emerald-500/18 text-[#A7F3D0] hover:bg-emerald-500/28'
            }`}
          >
            {isGuest ? (
              <User className="h-4 w-4 shrink-0 text-[#CBD5E1]" aria-hidden="true" />
            ) : (
              <UserCheck className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{isGuest ? 'GAST / KONTO' : 'KONTO'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Optionen öffnen"
            className="font-arcade inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs sm:text-sm tracking-wider text-[#F8FAFC] uppercase transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-white/[0.14] active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
          >
            <Settings className="h-4 w-4 shrink-0 text-[#CBD5E1]" aria-hidden="true" />
            <span className="whitespace-nowrap">OPTIONEN</span>
          </button>
        </div>
      </header>
    </div>
  );
}
