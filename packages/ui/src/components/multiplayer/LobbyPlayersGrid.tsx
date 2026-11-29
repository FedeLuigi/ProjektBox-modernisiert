import { Check, Crown, Loader2, WifiOff } from 'lucide-react';
import { Avatar } from '../Avatar';
import type { Player } from '../../types/multiplayer';

export interface LobbyPlayersGridProps {
  players: Player[];
  maxPlayers: number;
  minPlayers: number;
  readyCount: number;
  currentUserId?: string;
  avatarSize?: number;
  showWaitingSlots?: boolean;
  emptyText?: string;
  onEditMe?: () => void;
  canTransferHost?: boolean;
  onTransferHost?: (playerId: string) => void;
}

/**
 * Offenes, kartenfreies 4-Spalten-Raster für verbundene Lobby-Spieler
 * im #0B1120 Obsidian-Slate Open-Design.
 */
export function LobbyPlayersGrid({
  players,
  maxPlayers,
  minPlayers,
  readyCount,
  currentUserId,
  avatarSize = 60,
  showWaitingSlots = false,
  emptyText = 'WARTE AUF SPIELER...',
  onEditMe,
  canTransferHost = false,
  onTransferHost,
}: LobbyPlayersGridProps) {
  const targetReadyTotal = Math.max(minPlayers, players.length);
  const missingPlayersCount = showWaitingSlots
    ? Math.max(0, minPlayers - players.length)
    : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between px-1">
        <span className="font-arcade text-xs sm:text-sm text-[#CBD5E1] uppercase tracking-wider">
          VERBUNDENE SPIELER ({players.length}/{maxPlayers})
        </span>
        <span className="font-arcade text-xs sm:text-sm text-[#34D399] uppercase tracking-wider tabular-nums">
          {readyCount}/{targetReadyTotal} BEREIT
        </span>
      </div>

      {players.length === 0 && missingPlayersCount === 0 ? (
        <div className="py-8 text-center font-arcade text-sm text-[#94A3B8] uppercase">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-7 py-1">
          {players.map((p, idx) => {
            const isMe = Boolean(currentUserId && p.id === currentUserId);
            const isInteractive = isMe && Boolean(onEditMe);
            const isOffline = p.connectionState === 'offline';
            const isBot = Boolean(p.isBot || p.id.startsWith('bot-'));
            const showTransferHost = Boolean(
              canTransferHost &&
                onTransferHost &&
                !p.isHost &&
                !p.isTvScreen &&
                !isBot &&
                !isOffline
            );

            return (
              <div
                key={p.id || idx}
                role={isInteractive ? 'button' : undefined}
                tabIndex={isInteractive ? 0 : undefined}
                onClick={isInteractive ? onEditMe : undefined}
                onKeyDown={
                  isInteractive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onEditMe?.();
                        }
                      }
                    : undefined
                }
                title={isInteractive ? 'Klicken, um Name und Avatar anzupassen' : undefined}
                className={`flex flex-col items-center gap-2 text-center min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FBBF24] ${
                  isInteractive ? 'cursor-pointer group' : ''
                }`}
              >
                <div
                  className={`relative rounded-full transition-all duration-200 ${
                    isOffline
                      ? 'opacity-40 grayscale ring-2 ring-white/10'
                      : p.isReady
                        ? 'ring-[3px] ring-[#34D399] shadow-[0_0_16px_rgba(52,211,153,0.42)]'
                        : 'opacity-65 ring-2 ring-white/15'
                  } ${isInteractive ? 'group-hover:scale-105' : ''}`}
                >
                  <Avatar config={p.avatar} size={avatarSize} />

                  {p.isReady && !isOffline && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-[#10B981] text-white ring-2 ring-[#0B1120]"
                    >
                      <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[3]" />
                    </span>
                  )}

                  {p.isHost && (
                    <span
                      aria-hidden="true"
                      title="Host dieser Lobby"
                      className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#F59E0B] text-[#0B1120] ring-2 ring-[#0B1120]"
                    >
                      <Crown className="h-3 w-3 fill-current" />
                    </span>
                  )}
                </div>

                <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
                  <span
                    className={`font-arcade w-full truncate text-[11px] sm:text-xs uppercase tracking-wide ${
                      isOffline ? 'text-[#94A3B8]' : p.isReady ? 'text-white' : 'text-white/75'
                    }`}
                  >
                    {p.name}
                    {isMe ? ' (DU)' : ''}
                  </span>

                  {isOffline ? (
                    <span className="font-arcade inline-flex items-center gap-1 text-[9px] sm:text-[10px] tracking-wider text-[#94A3B8] uppercase">
                      <WifiOff className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>OFFLINE</span>
                    </span>
                  ) : p.isHost ? (
                    <span className="font-arcade inline-flex items-center gap-1 text-[9px] sm:text-[10px] tracking-wider text-[#FBBF24] uppercase">
                      <Crown className="h-2.5 w-2.5 shrink-0 fill-current" aria-hidden="true" />
                      <span>HOST</span>
                    </span>
                  ) : p.isReady ? (
                    <span className="font-arcade inline-flex items-center gap-1 text-[9px] sm:text-[10px] tracking-wider text-[#34D399] uppercase">
                      <Check className="h-2.5 w-2.5 shrink-0 stroke-[3]" aria-hidden="true" />
                      <span>BEREIT</span>
                    </span>
                  ) : null}
                </div>

                {showTransferHost && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTransferHost?.(p.id);
                    }}
                    aria-label={`HOST an ${p.name} übergeben`}
                    className="font-arcade inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[10px] tracking-wider text-[#FDE68A] uppercase transition-colors hover:border-[#F59E0B]/60 hover:bg-[#F59E0B]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] active:scale-95 cursor-pointer"
                  >
                    <Crown className="h-3 w-3 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                    <span>HOST</span>
                  </button>
                )}
              </div>
            );
          })}

          {Array.from({ length: missingPlayersCount }).map((_, slotIdx) => (
            <div
              key={`open-slot-${slotIdx}`}
              className="flex flex-col items-center gap-2 text-center opacity-50"
            >
              <div
                style={{ width: avatarSize, height: avatarSize }}
                className="flex items-center justify-center rounded-full border-2 border-dashed border-white/25 bg-white/[0.03]"
              >
                <Loader2 className="h-5 w-5 animate-spin text-[#94A3B8]" />
              </div>
              <span className="font-arcade w-full truncate text-[10px] sm:text-xs text-[#94A3B8] uppercase">
                FREI
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
