import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Crown,
  Gamepad2,
  LogOut,
  Pencil,
  RefreshCw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import type { Lobby } from '@projektbox/shared/types';
import {
  Avatar,
  AvatarCustomizerModal,
  GAMES,
  LobbyOptionsModal,
  LobbyPlayersGrid,
  OpenButton,
  QrCodeLoader,
  SelfieCaptureModal,
  generateSimpleLobbyName,
  getLobbyJoinUrl,
  renderQrCodeToCanvas,
  saveUserProfile,
  socketService,
  useUserProfile,
  type Game,
} from '@projektbox/ui';
import { MultiplayerGameView } from './MultiplayerGameView';

interface LobbyScreenProps {
  game: Game;
  onClose: () => void;
  onMinimize?: (lobby: Lobby | null) => void;
  onLobbyChange?: (lobby: Lobby | null) => void;
  initialLobby?: Lobby | null;
  initialTvMode?: boolean;
}

export function LobbyScreen({
  game,
  onClose,
  onMinimize,
  onLobbyChange,
  initialLobby,
}: LobbyScreenProps) {
  const [currentLobby, setCurrentLobby] = useState<Lobby | null>(initialLobby || null);
  const [isInGame, setIsInGame] = useState(
    Boolean(initialLobby?.status === 'in_progress' || initialLobby?.status === 'paused')
  );
  const [isCreating, setIsCreating] = useState(!initialLobby);
  const [isStarting, setIsStarting] = useState(false);
  const [isTransferringHost, setIsTransferringHost] = useState(false);
  const [isUpdatingBot, setIsUpdatingBot] = useState(false);
  const [isConnectionBlocked, setIsConnectionBlocked] = useState(() =>
    socketService.isActionBlocked()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [isSelfieModalOpen, setIsSelfieModalOpen] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isQrReady, setIsQrReady] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasAutoCreatedRef = useRef(false);

  const currentUser = useUserProfile();
  const gameId = game.id;
  const activeGame =
    (currentLobby?.gameId && GAMES.find((g) => g.id === currentLobby.gameId)) || game;

  const createFreshLobby = useCallback(async () => {
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const created = await socketService.createLobby(
        generateSimpleLobbyName(false),
        true,
        gameId,
        false
      );
      setCurrentLobby(created);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Lobby konnte nicht erstellt werden.');
    } finally {
      setIsCreating(false);
    }
  }, [gameId]);

  // Synchronisiere initialLobby, falls über Deep-Link oder Session-Wiederherstellung geladen
  useEffect(() => {
    if (initialLobby) {
      setCurrentLobby(initialLobby);
      setIsCreating(false);
      if (initialLobby.status === 'in_progress' || initialLobby.status === 'paused') {
        setIsInGame(true);
      }
    }
  }, [initialLobby]);

  // Erstellt die Smartphone-Lobby beim Öffnen direkt automatisch
  useEffect(() => {
    if (initialLobby || hasAutoCreatedRef.current) return;
    hasAutoCreatedRef.current = true;
    void createFreshLobby();
  }, [createFreshLobby, initialLobby]);

  useEffect(() => {
    onLobbyChange?.(currentLobby);
  }, [currentLobby, onLobbyChange]);

  useEffect(() => {
    const unsubMeta = socketService.onConnectionMetaChange(() => {
      setIsConnectionBlocked(socketService.isActionBlocked());
    });

    const unsubStarted = socketService.onGameStarted(({ lobby: updatedLobby }) => {
      setCurrentLobby(updatedLobby);
      setIsInGame(true);
    });

    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updatedLobby }) => {
      setCurrentLobby((prev) => (prev ? { ...prev, ...updatedLobby } : updatedLobby));
      if (updatedLobby.status === 'in_progress' || updatedLobby.status === 'paused') {
        setIsInGame(true);
      } else if (updatedLobby.status === 'waiting') {
        setIsInGame(false);
        setIsStarting(false);
      }
    });

    const unsubSync = socketService.onStateSync(({ lobby: syncedLobby }) => {
      setCurrentLobby(syncedLobby);
      if (syncedLobby.status === 'in_progress' || syncedLobby.status === 'paused') {
        setIsInGame(true);
      } else if (syncedLobby.status === 'waiting') {
        setIsInGame(false);
        setIsStarting(false);
      }
    });

    const unsubHost = socketService.onHostChanged(({ lobby: updatedLobby }) => {
      if (updatedLobby) {
        setCurrentLobby((prev) => (prev ? { ...prev, ...updatedLobby } : updatedLobby));
      }
    });

    const unsubClosed = socketService.onLobbyClosed(() => {
      setCurrentLobby(null);
      onLobbyChange?.(null);
      onClose();
    });

    return () => {
      unsubMeta();
      unsubStarted();
      unsubUpdated();
      unsubSync();
      unsubHost();
      unsubClosed();
    };
  }, [gameId]);

  useEffect(() => {
    if (!errorMsg) return;
    const timer = setTimeout(() => setErrorMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [errorMsg]);

  useEffect(() => {
    if (!isAvatarModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        setIsAvatarModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isAvatarModalOpen]);

  const joinUrl = currentLobby ? getLobbyJoinUrl(currentLobby.code) : '';

  useEffect(() => {
    setIsQrReady(false);
  }, [joinUrl]);

  const setQrCanvasRef = useCallback(
    (node: HTMLCanvasElement | null) => {
      qrCanvasRef.current = node;
      if (node && joinUrl) {
        renderQrCodeToCanvas(node, joinUrl, 480)
          .then(() => setIsQrReady(true))
          .catch((err) => {
            console.error(err);
            setIsQrReady(true);
          });
      }
    },
    [joinUrl]
  );

  useEffect(() => {
    if (qrCanvasRef.current && joinUrl) {
      renderQrCodeToCanvas(qrCanvasRef.current, joinUrl, 480)
        .then(() => setIsQrReady(true))
        .catch((err) => {
          console.error(err);
          setIsQrReady(true);
        });
    }
  }, [joinUrl, currentLobby?.code]);

  const handleBack = () => {
    if (onMinimize && currentLobby) {
      onMinimize(currentLobby);
      return;
    }
    void handleLeaveLobby();
  };

  const handleLeaveLobby = async () => {
    if (currentLobby) {
      await socketService.leaveLobby();
    }
    setCurrentLobby(null);
    onLobbyChange?.(null);
    onClose();
  };

  const handleLeaveGame = async () => {
    await socketService.leaveLobby();
    setIsInGame(false);
    setCurrentLobby(null);
    hasAutoCreatedRef.current = false;
    onLobbyChange?.(null);
    onClose();
  };

  const handleCopyCode = async () => {
    if (!currentLobby) return;
    try {
      await navigator.clipboard?.writeText(currentLobby.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setErrorMsg('Code konnte nicht kopiert werden.');
    }
  };

  const handleShareLobby = async () => {
    if (!currentLobby || !joinUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `ProjektBox – ${activeGame.title}`,
          text: `Tritt meiner ${activeGame.title}-Lobby bei! Code: ${currentLobby.code}`,
          url: joinUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard?.writeText(joinUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setErrorMsg('Link konnte nicht kopiert werden.');
    }
  };

  const handleTransferHost = async (targetPlayerId: string) => {
    if (!currentLobby || isTransferringHost || isConnectionBlocked) return;
    setIsTransferringHost(true);
    setErrorMsg(null);
    try {
      const updated = await socketService.transferHost(targetPlayerId);
      setCurrentLobby(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Host-Rolle konnte nicht übertragen werden.');
    } finally {
      setIsTransferringHost(false);
    }
  };

  const handleToggleReady = async () => {
    try {
      await socketService.toggleReady();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Bereit-Status konnte nicht geändert werden.');
    }
  };

  const handleStartGame = async () => {
    if (!currentLobby || isStarting) return;
    setIsStarting(true);
    try {
      await socketService.startLobby();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Spiel konnte nicht gestartet werden.');
      setIsStarting(false);
    }
  };

  const handleUpdateSettings = async (newSettings: Record<string, any>) => {
    try {
      await socketService.updateLobbySettings(newSettings);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Einstellungen konnten nicht aktualisiert werden.');
    }
  };

  const handleCloseLobby = async () => {
    if (!currentLobby) {
      onClose();
      return;
    }
    try {
      await socketService.closeLobby();
    } catch {
      await socketService.leaveLobby();
    }
    setCurrentLobby(null);
    onLobbyChange?.(null);
    onClose();
  };

  const handleAddBot = async () => {
    if (!currentLobby || isUpdatingBot) return;
    setIsUpdatingBot(true);
    setErrorMsg(null);
    try {
      const updated = await socketService.addBot();
      setCurrentLobby(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Bot konnte nicht hinzugefügt werden.');
    } finally {
      setIsUpdatingBot(false);
    }
  };

  const handleKickPlayer = async (targetPlayerId: string) => {
    if (!currentLobby) return;
    setErrorMsg(null);
    try {
      const updated = await socketService.kickPlayer(targetPlayerId);
      setCurrentLobby(updated);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Teilnehmer konnte nicht entfernt werden.');
    }
  };

  const myRawPlayer = currentLobby?.players.find((p) => p.id === currentUser.id);
  const isTvScreenHost = Boolean(currentLobby?.isTvMode && myRawPlayer?.isTvScreen);

  if (isInGame && currentLobby) {
    const canMinimizeActiveGame =
      !currentLobby.isSimulated &&
      Boolean(onMinimize) &&
      (currentLobby.status === 'in_progress' || currentLobby.status === 'paused');

    return (
      <MultiplayerGameView
        lobby={currentLobby}
        gameTitle={activeGame.title}
        onLeave={canMinimizeActiveGame ? handleBack : handleLeaveGame}
      />
    );
  }

  const activePlayers = currentLobby
    ? currentLobby.players.filter((p) => !p.isTvScreen && p.connectionState !== 'offline')
    : [];

  const myPlayer = activePlayers.find((p) => p.id === currentUser.id) || myRawPlayer;

  const isHost = myPlayer?.isHost ?? false;
  const isTvControlledGuest = Boolean(currentLobby?.isTvMode && !isHost && !isTvScreenHost);
  const isReady = myPlayer?.isReady ?? false;

  const minPlayers = currentLobby?.minPlayers ?? 2;
  const maxPlayers = currentLobby?.maxPlayers ?? 8;
  const readyCount = activePlayers.filter((p) => p.isReady).length;

  const canStart =
    Boolean(currentLobby) &&
    activePlayers.length >= minPlayers &&
    activePlayers.length <= maxPlayers;

  const canStartGame = isHost || isTvScreenHost;
  const canEditSettings = isHost || isTvScreenHost;
  const canManageLobby = Boolean(
    currentLobby &&
      isHost &&
      !currentLobby.isSimulated &&
      currentLobby.status === 'waiting'
  );

  const hasNestedModal = isAvatarModalOpen || isSelfieModalOpen || isOptionsOpen;

  const actionButton = canStartGame ? (
    <OpenButton
      fullWidth
      size="lg"
      variant="primary"
      disabled={!canStart || isStarting || isConnectionBlocked}
      onClick={handleStartGame}
      className="min-h-[48px] h-12"
    >
      {activePlayers.length < minPlayers
        ? `WARTE (${activePlayers.length}/${minPlayers})`
        : 'SPIEL STARTEN'}
    </OpenButton>
  ) : !isReady ? (
    <OpenButton
      fullWidth
      size="lg"
      variant="primary"
      disabled={isConnectionBlocked}
      onClick={handleToggleReady}
      className="min-h-[48px] h-12"
    >
      BEREIT
    </OpenButton>
  ) : (
    <OpenButton
      fullWidth
      size="lg"
      variant="secondary"
      disabled={isConnectionBlocked}
      onClick={handleToggleReady}
      className="min-h-[48px] h-12"
    >
      BEREIT ✓
    </OpenButton>
  );

  const titleBlock = (
    <div className="lobby-landscape-hide-title flex flex-col items-center gap-2 text-center">
      <div className="flex flex-col items-center gap-1">
        <h1 className="lobby-landscape-title font-arcade text-xl sm:text-3xl lg:text-[38px] leading-tight tracking-wider text-white uppercase">
          {activeGame.title}
        </h1>
        <span aria-hidden="true" className="h-[2px] w-12 rounded-full bg-[#E50914]" />
      </div>
    </div>
  );

  const inviteBlock = currentLobby ? (
    <div className="flex w-full flex-col items-center gap-3 landscape:gap-2 text-center">
      <div
        className={`relative rounded-2xl p-2.5 sm:p-3.5 landscape:p-2 transition-colors duration-200 ${
          isQrReady
            ? 'border border-white/15 bg-white shadow-[0_18px_40px_rgba(0,0,0,0.45)]'
            : ''
        }`}
      >
        <canvas
          ref={setQrCanvasRef}
          aria-label={`QR-Code für Lobby ${currentLobby.code}`}
          className={`block h-44 w-44 sm:h-56 sm:w-56 landscape:h-[clamp(124px,36dvh,184px)] landscape:w-[clamp(124px,36dvh,184px)] transition-opacity duration-200 ${
            isQrReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {!isQrReady && (
          <div className="absolute inset-0 flex items-center justify-center">
            <QrCodeLoader variant="smartphone" />
          </div>
        )}
      </div>

      {/* Raumcode, Teilen & Sichtbarkeit offen direkt unter dem QR-Code */}
      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleCopyCode}
          title="Lobby-Code kopieren"
          aria-label={copiedCode ? 'Raumcode kopiert' : `Raumcode ${currentLobby.code} kopieren`}
          className="font-arcade inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#F59E0B]/55 bg-[#F59E0B]/12 px-3.5 text-lg sm:text-xl landscape:text-base tracking-[0.2em] text-[#FDE68A] uppercase transition-colors hover:bg-[#F59E0B]/22 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24]"
        >
          <span>{copiedCode ? 'KOPIERT' : currentLobby.code}</span>
          {copiedCode ? (
            <Check className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
          )}
        </button>

        {!currentLobby.isTvMode && (
          <OpenButton
            size="md"
            variant={copiedLink ? 'primary' : 'secondary'}
            onClick={() => void handleShareLobby()}
            className="min-h-[44px]"
          >
            {copiedLink ? (
              <>
                <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                <span>KOPIERT</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>TEILEN</span>
              </>
            )}
          </OpenButton>
        )}
      </div>
    </div>
  ) : null;

  const playersBlock = currentLobby ? (
    <div className="w-full max-w-md mx-auto">
      <LobbyPlayersGrid
        players={activePlayers}
        maxPlayers={maxPlayers}
        minPlayers={minPlayers}
        readyCount={readyCount}
        currentUserId={currentUser.id}
        avatarSize={56}
        showWaitingSlots={!currentLobby.isTvMode}
        onEditMe={() => setIsAvatarModalOpen(true)}
        canTransferHost={canManageLobby}
        onTransferHost={(pid) => void handleTransferHost(pid)}
        canKickPlayers={canManageLobby}
        onKickPlayer={(pid) => void handleKickPlayer(pid)}
      />
    </div>
  ) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activeGame.title} Lobby`}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-hidden overflow-x-hidden bg-[#090A0F] text-white select-none animate-fade-in"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 45% at 25% 0%, rgba(229, 9, 20, 0.12) 0%, transparent 70%)',
        }}
      />

      <div
        inert={hasNestedModal}
        aria-hidden={hasNestedModal}
        className={`lobby-landscape-shell relative z-10 mx-auto flex flex-1 min-h-0 w-full max-w-[1440px] flex-col justify-between ${
          hasNestedModal ? 'pointer-events-none' : ''
        }`}
      >
        <main className="tablet-screen-main lobby-landscape-main flex flex-1 min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden py-3 sm:py-4">
          {!currentLobby ? (
            <div className="my-auto flex flex-col items-center justify-center gap-4 text-center">
              {isCreating ? (
                <QrCodeLoader variant="smartphone" showLabel />
              ) : (
                <>
                  <span className="font-arcade text-sm tracking-wider text-[#FECDD3] uppercase">
                    LOBBY KONNTE NICHT GESTARTET WERDEN
                  </span>
                  <OpenButton
                    size="md"
                    variant="outline-amber"
                    onClick={() => void createFreshLobby()}
                    className="min-h-[44px]"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>ERNEUT VERSUCHEN</span>
                  </OpenButton>
                </>
              )}
            </div>
          ) : (
            <div className="lobby-landscape-wrap flex flex-1 min-h-0 w-full flex-col justify-between gap-4 sm:gap-6">
              {/* Titel mittig ganz oben im Open-Design */}
              <div className="shrink-0 pt-1 sm:pt-2">{titleBlock}</div>

              {currentLobby.isTvMode ? (
                <div className="my-auto flex w-full flex-col items-center justify-center gap-6 py-4 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-emerald-300 uppercase">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>AM TV VERBUNDEN</span>
                    </span>
                    <h2 className="font-arcade text-2xl sm:text-3xl tracking-wider text-white uppercase">
                      DU BIST DABEI
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsAvatarModalOpen(true)}
                    aria-label="Eigenen Avatar bearbeiten"
                    className="group relative rounded-full p-1 transition-transform hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white cursor-pointer"
                  >
                    <div
                      className={`relative rounded-full ring-2 ring-[#090A0F] transition-shadow ${
                        isReady
                          ? 'shadow-[0_0_0_3px_#34D399,0_0_26px_rgba(52,211,153,0.4)]'
                          : 'shadow-[0_0_0_2px_rgba(255,255,255,0.2),0_16px_40px_rgba(0,0,0,0.5)]'
                      }`}
                    >
                      <Avatar config={currentUser.avatar} size={116} />

                      {isHost && (
                        <span
                          aria-hidden="true"
                          title="Host dieser Lobby"
                          className="absolute -top-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-[#E50914] text-white ring-2 ring-[#090A0F]"
                        >
                          <Crown className="h-4 w-4 fill-current" />
                        </span>
                      )}

                      {isReady && !isHost && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[#090A0F]"
                        >
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>

                  <span className="font-arcade max-w-[260px] truncate text-sm sm:text-base tracking-wider text-white uppercase">
                    {myPlayer?.name || currentUser.name}
                  </span>

                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <OpenButton
                      size="md"
                      variant="secondary"
                      onClick={() => setIsAvatarModalOpen(true)}
                      className="min-h-[44px]"
                    >
                      <Pencil className="h-4 w-4 shrink-0 text-white/85" aria-hidden="true" />
                      <span>AVATAR BEARBEITEN</span>
                    </OpenButton>

                    <OpenButton
                      size="md"
                      variant="secondary"
                      onClick={() => setIsSelfieModalOpen(true)}
                      className="min-h-[44px]"
                    >
                      <Camera className="h-4 w-4 shrink-0 text-[#E50914]" aria-hidden="true" />
                      <span>SELFIE</span>
                    </OpenButton>
                  </div>
                </div>
              ) : (
                <div className="lobby-landscape-grid flex-1 min-h-0 grid w-full grid-cols-1 md:grid-cols-2 items-center content-evenly gap-8 md:gap-12 overflow-y-auto no-scrollbar py-2">
                  <div className="lobby-landscape-left flex flex-col items-center justify-center gap-4">
                    {inviteBlock}
                  </div>

                  <div className="lobby-landscape-right flex flex-col justify-center gap-4">
                    {playersBlock}
                  </div>
                </div>
              )}

              {/* Fußzeile: SCHLIESSEN/VERLASSEN, + BOT, OPTIONEN, ZU DEN SPIELEN & Primäraktion >= 48px */}
              <div className="lobby-landscape-footer flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-3 pt-1">
                {currentLobby && (
                  <OpenButton
                    size="lg"
                    variant="rose"
                    onClick={() => void (canManageLobby ? handleCloseLobby() : handleLeaveLobby())}
                    aria-label={canManageLobby ? 'Lobby für alle schließen' : 'Lobby verlassen'}
                    title={canManageLobby ? 'Lobby für alle schließen' : 'Lobby verlassen'}
                    className="min-h-[48px] h-12 shrink-0 px-3 sm:px-3.5"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </OpenButton>
                )}

                {!isTvControlledGuest && (
                  <OpenButton
                    size="lg"
                    variant="secondary"
                    onClick={() => setIsOptionsOpen(true)}
                    aria-label="Optionen"
                    title="Optionen"
                    className="min-h-[48px] h-12 shrink-0 px-3 sm:px-4"
                  >
                    <SlidersHorizontal
                      className="h-4 w-4 shrink-0 text-[#FBBF24]"
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">OPTIONEN</span>
                  </OpenButton>
                )}

                {currentLobby.isTvMode && isHost && onMinimize && (
                  <OpenButton
                    size="lg"
                    variant="secondary"
                    onClick={handleBack}
                    className="min-h-[48px] h-12 shrink-0 px-3.5 sm:px-4"
                  >
                    <Gamepad2 className="h-4 w-4 shrink-0 text-white/85" aria-hidden="true" />
                    <span>ZU DEN SPIELEN</span>
                  </OpenButton>
                )}

                <div className="flex-1 sm:flex-none sm:w-64 landscape:flex-none landscape:w-60">
                  {actionButton}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Profil- & Avatar-Modal direkt aus der Lobby */}
      {isAvatarModalOpen && (
        <AvatarCustomizerModal
          onClose={() => setIsAvatarModalOpen(false)}
          config={currentUser.avatar}
          name={currentUser.name}
          onSave={({ avatar, name }) => {
            saveUserProfile({ avatar, name });
          }}
        />
      )}

      {isSelfieModalOpen && (
        <SelfieCaptureModal
          onCancel={() => setIsSelfieModalOpen(false)}
          onCapture={(imageDataUrl) => {
            saveUserProfile({
              avatar: {
                ...currentUser.avatar,
                base: 'selfie',
                customImage: imageDataUrl,
                customId: undefined,
              },
            });
            setIsSelfieModalOpen(false);
          }}
        />
      )}

      {currentLobby && !isTvControlledGuest && (
        <LobbyOptionsModal
          isOpen={isOptionsOpen}
          gameTitle={activeGame.title}
          gameId={currentLobby.gameId}
          settings={currentLobby.settings}
          isHost={canEditSettings}
          canManageBots={canManageLobby}
          botCount={activePlayers.filter((p) => p.isBot).length}
          playerCount={activePlayers.length}
          maxPlayers={maxPlayers}
          isUpdatingBot={isUpdatingBot}
          onAddBot={() => void handleAddBot()}
          onUpdate={handleUpdateSettings}
          onClose={() => setIsOptionsOpen(false)}
        />
      )}
    </div>
  );
}
