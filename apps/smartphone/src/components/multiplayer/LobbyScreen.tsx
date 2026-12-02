import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Gamepad2,
  Globe,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import type { Lobby } from '@projektbox/shared/types';
import {
  AvatarCustomizerModal,
  GAMES,
  HeaderStatusOverlay,
  LobbyGameSwitcherModal,
  LobbyOptionsModal,
  LobbyPlayersGrid,
  OpenButton,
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
  const [isTogglingVisibility, setIsTogglingVisibility] = useState(false);
  const [isTransferringHost, setIsTransferringHost] = useState(false);
  const [isUpdatingBot, setIsUpdatingBot] = useState(false);
  const [isConnectionBlocked, setIsConnectionBlocked] = useState(() =>
    socketService.isActionBlocked()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isGameSwitcherOpen, setIsGameSwitcherOpen] = useState(false);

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

    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updatedLobby, message }) => {
      setCurrentLobby((prev) => (prev ? { ...prev, ...updatedLobby } : updatedLobby));
      if (updatedLobby.status === 'in_progress' || updatedLobby.status === 'paused') {
        setIsInGame(true);
      } else if (updatedLobby.status === 'waiting') {
        setIsInGame(false);
        setIsStarting(false);
      }
      if (message) setStatusMsg(message);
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

    const unsubDiscon = socketService.onPlayerDisconnected(({ playerName }) => {
      setErrorMsg(`${playerName} hat die Verbindung verloren (60s Wiederverbindungsfrist).`);
    });

    const unsubOffline = socketService.onPlayerOffline(({ playerName }) => {
      setErrorMsg(`${playerName} ist ausgeschieden (Reconnect-Frist abgelaufen).`);
    });

    const unsubHost = socketService.onHostChanged(({ newHostName, lobby: updatedLobby }) => {
      if (updatedLobby) {
        setCurrentLobby((prev) => (prev ? { ...prev, ...updatedLobby } : updatedLobby));
      }
      setStatusMsg(`${newHostName} wurde als neuer Host bestimmt.`);
    });

    const unsubExpired = socketService.onLobbyExpired(() => {
      setErrorMsg('Diese Lobby ist abgelaufen.');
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
      unsubDiscon();
      unsubOffline();
      unsubHost();
      unsubExpired();
      unsubClosed();
    };
  }, [gameId]);

  useEffect(() => {
    if (!errorMsg) return;
    const timer = setTimeout(() => setErrorMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [errorMsg]);

  useEffect(() => {
    if (!statusMsg) return;
    const timer = setTimeout(() => setStatusMsg(null), 3200);
    return () => clearTimeout(timer);
  }, [statusMsg]);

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

  const setQrCanvasRef = useCallback(
    (node: HTMLCanvasElement | null) => {
      qrCanvasRef.current = node;
      if (node && joinUrl) {
        renderQrCodeToCanvas(node, joinUrl, 480).catch(console.error);
      }
    },
    [joinUrl]
  );

  useEffect(() => {
    if (qrCanvasRef.current && joinUrl) {
      renderQrCodeToCanvas(qrCanvasRef.current, joinUrl, 480).catch(console.error);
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

  const handleToggleVisibility = async () => {
    if (!currentLobby || isTogglingVisibility || isConnectionBlocked) return;
    setIsTogglingVisibility(true);
    setErrorMsg(null);
    try {
      const nextIsPrivate = !currentLobby.isPrivate;
      const updated = await socketService.setLobbyVisibility(nextIsPrivate);
      setCurrentLobby(updated);
      setStatusMsg(nextIsPrivate ? 'Raum ist jetzt privat.' : 'Raum ist jetzt öffentlich.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sichtbarkeit konnte nicht geändert werden.');
    } finally {
      setIsTogglingVisibility(false);
    }
  };

  const handleTransferHost = async (targetPlayerId: string) => {
    if (!currentLobby || isTransferringHost || isConnectionBlocked) return;
    setIsTransferringHost(true);
    setErrorMsg(null);
    try {
      const updated = await socketService.transferHost(targetPlayerId);
      setCurrentLobby(updated);
      const nextHost = updated.players.find((p) => p.id === updated.hostId);
      setStatusMsg(
        nextHost ? `${nextHost.name} ist jetzt Host.` : 'Host-Rolle wurde übertragen.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Host-Rolle konnte nicht übertragen werden.');
    } finally {
      setIsTransferringHost(false);
    }
  };

  const handleSwitchGame = async (nextGameId: string) => {
    if (!currentLobby) return;
    if (nextGameId === currentLobby.gameId) {
      setIsGameSwitcherOpen(false);
      return;
    }
    setErrorMsg(null);
    try {
      const updated = await socketService.switchLobbyGame(nextGameId);
      setCurrentLobby(updated);
      setIsGameSwitcherOpen(false);
      const nextTitle = GAMES.find((g) => g.id === nextGameId)?.title || nextGameId;
      setStatusMsg(`Spiel gewechselt: ${nextTitle}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Spiel konnte nicht gewechselt werden.');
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

  const hasNestedModal = isAvatarModalOpen || isOptionsOpen || isGameSwitcherOpen;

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
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <div className="flex flex-col items-center gap-1">
          <h1 className="lobby-landscape-title font-arcade text-xl sm:text-3xl lg:text-[38px] leading-tight tracking-wider text-white uppercase">
            {activeGame.title}
          </h1>
          <span aria-hidden="true" className="h-[2px] w-12 rounded-full bg-[#E50914]" />
        </div>

        {canManageLobby && (
          <button
            type="button"
            onClick={() => setIsGameSwitcherOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Gamepad2 className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
            <span>SPIEL WECHSELN</span>
          </button>
        )}
      </div>
    </div>
  );

  const inviteBlock = currentLobby ? (
    <div className="flex w-full flex-col items-center gap-3 landscape:gap-2 text-center">
      <div className="rounded-2xl border border-white/15 bg-white p-2.5 sm:p-3.5 landscape:p-2 shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
        <canvas
          ref={setQrCanvasRef}
          aria-label={`QR-Code für Lobby ${currentLobby.code}`}
          className="block h-44 w-44 sm:h-56 sm:w-56 landscape:h-[clamp(124px,36dvh,184px)] landscape:w-[clamp(124px,36dvh,184px)]"
        />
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

        {canManageLobby ? (
          <button
            type="button"
            disabled={isTogglingVisibility || isConnectionBlocked}
            aria-pressed={!currentLobby.isPrivate}
            onClick={() => void handleToggleVisibility()}
            title={
              currentLobby.isPrivate
                ? 'Raum für alle öffentlich machen'
                : 'Raum wieder auf privat stellen'
            }
            className={`font-arcade inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs tracking-wider uppercase transition-colors disabled:opacity-50 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24] ${
              currentLobby.isPrivate
                ? 'border-white/20 bg-white/[0.05] text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                : 'border-[#34D399]/55 bg-[#10B981]/14 text-[#6EE7B7] hover:bg-[#10B981]/24'
            }`}
          >
            {currentLobby.isPrivate ? (
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{currentLobby.isPrivate ? 'PRIVAT' : 'ÖFFENTLICH'}</span>
          </button>
        ) : (
          <span className="font-arcade inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs tracking-wider text-[#94A3B8] uppercase">
            {currentLobby.isPrivate ? (
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
            ) : (
              <Globe className="h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{currentLobby.isPrivate ? 'PRIVATER RAUM' : 'ÖFFENTLICHER RAUM'}</span>
          </span>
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
        {/* Einheitliche Cinema-Kopfzeile */}
        <header className="tablet-header relative flex w-full shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2 landscape:pb-1">
          <div className="flex items-center gap-2 shrink-0">
            {!isTvControlledGuest && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold tracking-wider text-white uppercase transition-all hover:bg-white/[0.16] cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ZURÜCK</span>
              </button>
            )}

            {currentLobby && (
              <button
                type="button"
                onClick={() => void (canManageLobby ? handleCloseLobby() : handleLeaveLobby())}
                title={canManageLobby ? 'Lobby für alle schließen' : 'Lobby endgültig verlassen'}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-[#E50914]/45 bg-[#E50914]/15 px-3.5 text-xs font-semibold tracking-wider text-rose-200 uppercase transition-all hover:bg-[#E50914]/28 hover:text-white cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{canManageLobby ? 'SCHLIESSEN' : 'VERLASSEN'}</span>
              </button>
            )}
          </div>

          <div className="lobby-landscape-header-title hidden min-w-0">
            <div className="flex min-w-0 items-center justify-center gap-2.5">
              <div className="min-w-0 border-b-2 border-[#E50914] px-1 pb-0.5 select-none">
                <span className="font-arcade block truncate text-sm sm:text-base tracking-wider text-white uppercase">
                  {activeGame.title}
                </span>
              </div>

              {canManageLobby && (
                <button
                  type="button"
                  onClick={() => setIsGameSwitcherOpen(true)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Gamepad2 className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
                  <span>SPIEL WECHSELN</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-2">
            {statusMsg && !errorMsg && (
              <div
                aria-live="polite"
                className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#34D399]/45 bg-[#10B981]/15 px-3 py-1 text-[11px] font-bold tracking-wider text-[#A7F3D0] uppercase animate-fade-in min-w-0 max-w-[220px]"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
                <span className="truncate">{statusMsg}</span>
              </div>
            )}

            <HeaderStatusOverlay
              lobby={currentLobby}
              currentUserId={currentUser.id}
              message={errorMsg}
              showWhenConnected
              onExitExpired={() => void handleLeaveLobby()}
            />
          </div>
        </header>

        {statusMsg && !errorMsg && (
          <div
            aria-live="polite"
            className="sm:hidden shrink-0 border-b border-[#34D399]/30 bg-[#10B981]/10 px-3 py-1.5 text-center font-arcade text-[11px] tracking-wider text-[#A7F3D0] uppercase"
          >
            {statusMsg}
          </div>
        )}

        <main className="tablet-screen-main lobby-landscape-main flex flex-1 min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden py-3 sm:py-4">
          {!currentLobby ? (
            <div className="my-auto flex flex-col items-center justify-center gap-4 text-center">
              {isCreating ? (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-[#FBBF24]" aria-hidden="true" />
                  <span className="font-arcade text-sm tracking-wider text-[#CBD5E1] uppercase">
                    LOBBY WIRD ERSTELLT...
                  </span>
                </>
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
              <div className="lobby-landscape-grid my-auto grid w-full grid-cols-1 md:grid-cols-2 items-center gap-6 md:gap-10">
                <div className="lobby-landscape-left flex flex-col items-center gap-4">
                  {titleBlock}
                  {inviteBlock}
                </div>

                <div className="lobby-landscape-right flex flex-col gap-4">{playersBlock}</div>
              </div>

              {/* Fußzeile: + BOT, OPTIONEN, WEITER ZU DEN SPIELEN (TV-Host) & Primäraktion >= 48px */}
              <div className="lobby-landscape-footer flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:gap-3 pt-1">
                {canManageLobby && (
                  <OpenButton
                    size="lg"
                    variant="secondary"
                    disabled={isConnectionBlocked || isUpdatingBot || activePlayers.length >= maxPlayers}
                    onClick={() => void handleAddBot()}
                    aria-label="Bot hinzufügen"
                    className="min-h-[48px] h-12 shrink-0 px-3 sm:px-3.5"
                  >
                    {isUpdatingBot ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <Bot className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">+ BOT</span>
                  </OpenButton>
                )}

                {!isTvControlledGuest && (
                  <OpenButton
                    size="lg"
                    variant="secondary"
                    onClick={() => setIsOptionsOpen(true)}
                    className="min-h-[48px] h-12 shrink-0 px-3.5 sm:px-4"
                  >
                    <SlidersHorizontal
                      className="h-4 w-4 shrink-0 text-[#FBBF24]"
                      aria-hidden="true"
                    />
                    <span>OPTIONEN</span>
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

      {currentLobby && !isTvControlledGuest && (
        <LobbyOptionsModal
          isOpen={isOptionsOpen}
          gameTitle={activeGame.title}
          gameId={currentLobby.gameId}
          settings={currentLobby.settings}
          isHost={canEditSettings}
          onUpdate={handleUpdateSettings}
          onClose={() => setIsOptionsOpen(false)}
        />
      )}

      {currentLobby && canManageLobby && (
        <LobbyGameSwitcherModal
          isOpen={isGameSwitcherOpen}
          currentGameId={currentLobby.gameId}
          activeGuestCount={activePlayers.length}
          onSelectGame={handleSwitchGame}
          onClose={() => setIsGameSwitcherOpen(false)}
        />
      )}
    </div>
  );
}
