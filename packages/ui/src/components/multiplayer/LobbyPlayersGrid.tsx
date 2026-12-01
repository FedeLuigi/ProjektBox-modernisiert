import { Check, Crown, Loader2, UserX, WifiOff } from 'lucide-react';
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
  canKickPlayers?: boolean;
  onKickPlayer?: (playerId: string) => void;
}

/**
 * Offenes, kartenfreies 4-Spalten-Raster für verbundene Lobby-Spieler
 * im #090A0F Cinema-Design.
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
  canKickPlayers = false,
  onKickPlayer,
}: LobbyPlayersGridProps) {
  const targetReadyTotal = Math.max(minPlayers, players.length);
  const missingPlayersCount = showWaitingSlots
    ? Math.max(0, minPlayers - players.length)
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="font-arcade text-xs sm:text-sm text-white/75 uppercase tracking-wider tabular-nums">
          VERBUNDENE SPIELER ({players.length}/{maxPlayers})
        </span>
        <span className="font-arcade text-xs sm:text-sm text-emerald-400 uppercase tracking-wider tabular-nums">
          {readyCount}/{targetReadyTotal} BEREIT
        </span>
      </div>

      {players.length === 0 && missingPlayersCount === 0 ? (
        <div className="py-8 text-center font-arcade text-sm text-white/50 uppercase">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-7 p-1.5">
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
                className={`flex flex-col items-center gap-2 text-center min-w-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  isInteractive ? 'cursor-pointer group' : ''
                }`}
              >
                <div
                  className={`relative rounded-full ring-2 ring-[#090A0F] transition-all duration-200 ${
                    isOffline
                      ? 'opacity-40 grayscale shadow-[0_0_0_2px_rgba(255,255,255,0.12)]'
                      : p.isReady
                        ? 'shadow-[0_0_0_2px_#34D399,0_0_18px_rgba(52,211,153,0.38)]'
                        : 'opacity-75 shadow-[0_0_0_2px_rgba(255,255,255,0.16)]'
                  } ${isInteractive ? 'group-hover:scale-105' : ''}`}
                >
                  <Avatar config={p.avatar} size={avatarSize} />

                  {p.isReady && !isOffline && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[#090A0F]"
                    >
                      <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5 stroke-[3]" />
                    </span>
                  )}

                  {p.isHost && (
                    <span
                      aria-hidden="true"
                      title="Host dieser Lobby"
                      className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#E50914] text-white ring-2 ring-[#090A0F]"
                    >
                      <Crown className="h-3 w-3 fill-current" />
                    </span>
                  )}
                </div>

                <div className="flex w-full min-w-0 flex-col items-center gap-1">
                  <span
                    className={`font-arcade w-full truncate text-[11px] sm:text-xs uppercase tracking-wide ${
                      isOffline ? 'text-white/45' : p.isReady ? 'text-white' : 'text-white/80'
                    }`}
                  >
                    {p.name}
                    {isMe ? ' (DU)' : ''}
                  </span>

                  {isOffline ? (
                    <span className="font-arcade inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[9px] sm:text-[10px] tracking-wider text-white/50 uppercase">
                      <WifiOff className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      <span>OFFLINE</span>
                    </span>
                  ) : p.isHost ? (
                    <span className="font-arcade inline-flex items-center gap-1 rounded-full border border-[#E50914]/40 bg-[#E50914]/20 px-2.5 py-0.5 text-[9px] sm:text-[10px] tracking-wider text-white uppercase">
                      <Crown className="h-2.5 w-2.5 shrink-0 fill-current text-[#E50914]" aria-hidden="true" />
                      <span>HOST</span>
                    </span>
                  ) : p.isReady ? (
                    <span className="font-arcade inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/18 px-2.5 py-0.5 text-[9px] sm:text-[10px] tracking-wider text-emerald-300 uppercase">
                      <Check className="h-2.5 w-2.5 shrink-0 stroke-[3]" aria-hidden="true" />
                      <span>BEREIT</span>
                    </span>
                  ) : (
                    <span className="font-arcade inline-flex items-center rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[9px] sm:text-[10px] tracking-wider text-white/55 uppercase">
                      WARTET
                    </span>
                  )}
                </div>

                {(showTransferHost || (canKickPlayers && onKickPlayer && !isMe && !p.isHost && !p.isTvScreen)) && (
                  <div className="flex items-center justify-center gap-1.5">
                    {showTransferHost && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTransferHost?.(p.id);
                        }}
                        aria-label={`HOST an ${p.name} übergeben`}
                        className="font-arcade inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-[10px] tracking-wider text-white uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95 cursor-pointer"
                      >
                        <Crown className="h-3 w-3 shrink-0 text-[#E50914]" aria-hidden="true" />
                        <span>HOST</span>
                      </button>
                    )}
                    {canKickPlayers && onKickPlayer && !isMe && !p.isHost && !p.isTvScreen && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onKickPlayer(p.id);
                        }}
                        aria-label={`${p.name} entfernen`}
                        title={`${p.name} entfernen`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 hover:bg-[#E50914]/30 text-white/75 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95 cursor-pointer"
                      >
                        <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                  </div>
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
                className="flex items-center justify-center rounded-full border border-dashed border-white/20 bg-white/[0.03] ring-2 ring-[#090A0F]"
              >
                <Loader2 className="h-5 w-5 animate-spin text-white/50" />
              </div>
              <span className="font-arcade w-full truncate text-[10px] sm:text-xs text-white/45 uppercase">
                FREI
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
