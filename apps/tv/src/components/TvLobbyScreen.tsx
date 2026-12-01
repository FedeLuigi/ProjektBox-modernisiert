import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Gamepad2,
  Globe,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  Tv,
} from 'lucide-react';
import type { Lobby } from '@projektbox/shared/types';
import {
  GAMES,
  HeaderStatusOverlay,
  LobbyGameSwitcherModal,
  LobbyOptionsModal,
  LobbyPlayersGrid,
  OpenButton,
  getLobbyJoinUrl,
  renderQrCodeToCanvas,
  socketService,
  subscribeServerInfoReady,
  useUserProfile,
  type Game,
} from '@projektbox/ui';
import { TvGameView } from './TvGameView';

interface TvLobbyScreenProps {
  game: Game;
  initialLobby?: Lobby | null;
  onLobbyChange?: (lobby: Lobby | null) => void;
  onMinimize?: (lobby: Lobby | null) => void;
  onClose: () => void;
}

export function TvLobbyScreen({
  game,
  initialLobby,
  onLobbyChange,
  onMinimize,
  onClose,
}: TvLobbyScreenProps) {
  const [currentLobby, setCurrentLobby] = useState<Lobby | null>(initialLobby || null);
  const [isInGame, setIsInGame] = useState(
    Boolean(initialLobby?.status === 'in_progress' || initialLobby?.status === 'paused')
  );
  const [isCreating, setIsCreating] = useState(!initialLobby);
  const [isStarting, setIsStarting] = useState(false);
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [isSwitchingGame, setIsSwitchingGame] = useState(false);
  const [isUpdatingBot, setIsUpdatingBot] = useState(false);
  const [isConnectionBlocked, setIsConnectionBlocked] = useState(() =>
    socketService.isActionBlocked()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isGameSwitcherOpen, setIsGameSwitcherOpen] = useState(false);
  const [previewGameId, setPreviewGameId] = useState<string | null>(null);
  const [, setServerInfoTick] = useState(0);

  const headingId = useId();
  const lobbyRootRef = useRef<HTMLDivElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasAutoCreatedRef = useRef(false);
  const wasInnerModalOpenRef = useRef(false);
  const lastFocusedBeforeModalRef = useRef<HTMLElement | null>(null);
  const currentUser = useUserProfile();

  const createTvLobby = useCallback(async () => {
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const created = await socketService.createLobby(
        `${game.title} TV`,
        true,
        game.id,
        true
      );
      setCurrentLobby(created);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'TV-Lobby konnte nicht erstellt werden.'
      );
    } finally {
      setIsCreating(false);
    }
  }, [game.id, game.title]);

  useEffect(() => {
    if (initialLobby) {
      setCurrentLobby(initialLobby);
      setIsCreating(false);
      if (initialLobby.status === 'in_progress' || initialLobby.status === 'paused') {
        setIsInGame(true);
      }
    }
  }, [initialLobby]);

  useEffect(() => {
    if (initialLobby || hasAutoCreatedRef.current) return;
    hasAutoCreatedRef.current = true;
    void createTvLobby();
  }, [createTvLobby, initialLobby]);

  useEffect(() => {
    onLobbyChange?.(currentLobby);
  }, [currentLobby, onLobbyChange]);

  useEffect(() => {
    const unsubMeta = socketService.onConnectionMetaChange(() => {
      setIsConnectionBlocked(socketService.isActionBlocked());
    });
    const unsubStarted = socketService.onGameStarted(({ lobby: updatedLobby }) => {
      setIsOptionsOpen(false);
      setIsGameSwitcherOpen(false);
      setCurrentLobby(updatedLobby);
      setIsInGame(true);
    });
    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updatedLobby, message }) => {
      setCurrentLobby((prev) => (prev ? { ...prev, ...updatedLobby } : updatedLobby));
      if (updatedLobby.status === 'in_progress' || updatedLobby.status === 'paused') {
        setIsOptionsOpen(false);
        setIsGameSwitcherOpen(false);
        setIsInGame(true);
      } else if (updatedLobby.status === 'waiting') {
        setIsInGame(false);
        setIsStarting(false);
      }
      if (message) setErrorMsg(message);
    });
    const unsubSync = socketService.onStateSync(({ lobby: syncedLobby }) => {
      setCurrentLobby(syncedLobby);
      if (syncedLobby.status === 'in_progress' || syncedLobby.status === 'paused') {
        setIsOptionsOpen(false);
        setIsGameSwitcherOpen(false);
        setIsInGame(true);
      } else if (syncedLobby.status === 'waiting') {
        setIsInGame(false);
        setIsStarting(false);
      }
    });
    const unsubDiscon = socketService.onPlayerDisconnected(({ playerName }) => {
      setErrorMsg(`${playerName} hat die Verbindung verloren.`);
    });
    const unsubOffline = socketService.onPlayerOffline(({ playerName }) => {
      setErrorMsg(`${playerName} ist ausgeschieden.`);
    });
    const unsubExpired = socketService.onLobbyExpired(() => {
      setErrorMsg('Dieser TV-Raum ist abgelaufen.');
    });
    const unsubClosed = socketService.onLobbyClosed(() => {
      setCurrentLobby(null);
      onLobbyChange?.(null);
      onClose();
    });
    const unsubBrowseSync = socketService.onTvBrowseSync(({ lobbyId, gameId }) => {
      setPreviewGameId((prev) => {
        if (currentLobby?.id && currentLobby.id !== lobbyId) return prev;
        return gameId;
      });
    });

    return () => {
      unsubMeta();
      unsubStarted();
      unsubUpdated();
      unsubSync();
      unsubDiscon();
      unsubOffline();
      unsubExpired();
      unsubClosed();
      unsubBrowseSync();
    };
  }, []);

  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(null), 4000);
    return () => clearTimeout(t);
  }, [errorMsg]);

  useEffect(() => {
    return subscribeServerInfoReady(() => setServerInfoTick((n) => n + 1));
  }, []);

  const joinUrl = currentLobby ? getLobbyJoinUrl(currentLobby.code) : '';

  useEffect(() => {
    if (qrCanvasRef.current && joinUrl) {
      renderQrCodeToCanvas(qrCanvasRef.current, joinUrl, 720).catch(console.error);
    }
  }, [joinUrl, currentLobby?.code]);

  const hasInnerModal = isOptionsOpen || isGameSwitcherOpen;

  // TV-Fokus sauber in das geöffnete Modal setzen und nach Schließen wiederherstellen
  useEffect(() => {
    if (isInGame) return;

    if (hasInnerModal) {
      if (!wasInnerModalOpenRef.current) {
        const active = document.activeElement;
        lastFocusedBeforeModalRef.current = active instanceof HTMLElement ? active : null;
        wasInnerModalOpenRef.current = true;
      }

      const timer = window.setTimeout(() => {
        const dialogs = Array.from(
          document.querySelectorAll<HTMLElement>('[role="dialog"][data-tv-scope="modal"]')
        ).filter((el) => !el.closest('[inert]') && !el.closest('[aria-hidden="true"]'));
        const topDialog = dialogs[dialogs.length - 1];
        if (!topDialog) return;

        const target =
          topDialog.querySelector<HTMLElement>('[data-tv-autofocus="true"]:not([disabled])') ||
          topDialog.querySelector<HTMLElement>('button:not([disabled])');
        target?.focus({ preventScroll: true });
      }, 40);

      return () => window.clearTimeout(timer);
    }

    if (wasInnerModalOpenRef.current) {
      wasInnerModalOpenRef.current = false;
      const prev = lastFocusedBeforeModalRef.current;
      lastFocusedBeforeModalRef.current = null;

      const timer = window.setTimeout(() => {
        if (prev && prev.isConnected && !(prev as HTMLButtonElement).disabled) {
          prev.focus({ preventScroll: true });
          return;
        }
        const fallback =
          lobbyRootRef.current?.querySelector<HTMLElement>(
            '[data-tv-autofocus="true"]:not([disabled])'
          ) || lobbyRootRef.current?.querySelector<HTMLElement>('button:not([disabled])');
        fallback?.focus({ preventScroll: true });
      }, 30);

      return () => window.clearTimeout(timer);
    }
  }, [hasInnerModal, isInGame]);

  // Escape / TV-Zurück schließt zuerst offene Lobby-Modals, bevor die TV-Lobby minimiert wird
  useEffect(() => {
    if (isInGame || !hasInnerModal) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isTextInput =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
      const isBack =
        e.key === 'Escape' ||
        e.key === 'GoBack' ||
        e.key === 'BrowserBack' ||
        e.keyCode === 27 ||
        e.keyCode === 10009 ||
        e.keyCode === 461 ||
        ((e.key === 'Backspace' || e.keyCode === 8) && !isTextInput);

      if (!isBack) return;
      e.preventDefault();
      e.stopPropagation();

      if (isGameSwitcherOpen && !isSwitchingGame) {
        setIsGameSwitcherOpen(false);
      } else if (isOptionsOpen) {
        setIsOptionsOpen(false);
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [hasInnerModal, isGameSwitcherOpen, isInGame, isOptionsOpen, isSwitchingGame]);

  const handleLeaveLobby = async () => {
    if (currentLobby) {
      await socketService.leaveLobby();
    }
    setCurrentLobby(null);
    onLobbyChange?.(null);
    onClose();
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
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Bot konnte nicht hinzugefügt werden.');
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
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Teilnehmer konnte nicht entfernt werden.'
      );
    }
  };

  const handleBack = () => {
    if (onMinimize && currentLobby) {
      onMinimize(currentLobby);
      return;
    }
    void handleLeaveLobby();
  };

  const handleUpdateSettings = async (newSettings: Record<string, unknown>) => {
    try {
      await socketService.updateLobbySettings(newSettings);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Optionen konnten nicht aktualisiert werden.'
      );
    }
  };

  const handleToggleVisibility = async () => {
    if (!currentLobby || isUpdatingVisibility || currentLobby.isSimulated) return;
    setIsUpdatingVisibility(true);
    setErrorMsg(null);
    try {
      const updated = await socketService.setLobbyVisibility(!currentLobby.isPrivate);
      setCurrentLobby(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sichtbarkeit konnte nicht geändert werden.'
      );
    } finally {
      setIsUpdatingVisibility(false);
    }
  };

  const handleSwitchGame = async (gameId: string) => {
    if (!currentLobby || isSwitchingGame) return;
    if (gameId === currentLobby.gameId) {
      setIsGameSwitcherOpen(false);
      return;
    }
    setIsSwitchingGame(true);
    setErrorMsg(null);
    try {
      const updated = await socketService.switchLobbyGame(gameId);
      setCurrentLobby(updated);
      setIsGameSwitcherOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Spiel konnte nicht gewechselt werden.');
    } finally {
      setIsSwitchingGame(false);
    }
  };

  const handleStartGame = async () => {
    if (!currentLobby || isStarting) return;
    setIsStarting(true);
    try {
      await socketService.startLobby();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Spiel konnte nicht gestartet werden.');
      setIsStarting(false);
    }
  };

  const activeGame =
    (previewGameId && GAMES.find((g) => g.id === previewGameId)) ||
    (currentLobby?.gameId && GAMES.find((g) => g.id === currentLobby.gameId)) ||
    game;

  if (isInGame && currentLobby) {
    const canMinimizeActiveGame =
      !currentLobby.isSimulated &&
      Boolean(onMinimize) &&
      (currentLobby.status === 'in_progress' || currentLobby.status === 'paused');

    return (
      <TvGameView
        lobby={currentLobby}
        gameTitle={activeGame.title}
        onLeave={canMinimizeActiveGame ? handleBack : handleLeaveLobby}
      />
    );
  }

  const activePlayers = currentLobby
    ? currentLobby.players.filter((p) => !p.isTvScreen && p.connectionState !== 'offline')
    : [];
  const humanPlayers = activePlayers.filter((p) => !p.isBot);
  const remoteHostPlayer = humanPlayers.find((p) => p.isHost) || humanPlayers[0];
  const hasRemoteHost = humanPlayers.length > 0;
  const minPlayers = currentLobby?.minPlayers ?? activeGame.minPlayers;
  const maxPlayers = currentLobby?.maxPlayers ?? activeGame.maxPlayers;
  const readyCount = activePlayers.filter((p) => p.isReady).length;
  const canStart =
    Boolean(currentLobby) &&
    activePlayers.length >= minPlayers &&
    activePlayers.length <= maxPlayers;

  const canManageLobbyControls = Boolean(
    currentLobby && currentLobby.status === 'waiting' && !currentLobby.isSimulated && !hasRemoteHost
  );
  const isPairingOnly = Boolean(
    currentLobby && !hasRemoteHost && activePlayers.length === 0 && !currentLobby.isSimulated
  );

  return (
    <div
      ref={lobbyRootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      className="fixed inset-0 z-50 flex w-full flex-col overflow-hidden bg-[#090A0F] text-white select-none animate-fade-in"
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
        inert={hasInnerModal}
        aria-hidden={hasInnerModal}
        className={`safe-screen relative z-10 mx-auto flex flex-1 min-h-0 w-full max-w-[1600px] flex-col justify-between px-6 lg:px-10 py-4 ${
          hasInnerModal ? 'pointer-events-none' : ''
        }`}
      >
        {/* Einheitliche Cinema-Kopfzeile (im Pairing-Modus minimal, sonst volle Stage-Bar) */}
        {isPairingOnly ? (
          <header className="relative flex w-full shrink-0 items-center justify-between gap-3 py-1">
            <span className="font-arcade text-lg lg:text-2xl tracking-wider text-white uppercase select-none">
              PROJEKT <span className="text-[#E50914]">BOX</span>
            </span>

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex min-h-[44px] h-10 shrink-0 items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 text-xs font-semibold tracking-wider text-white/65 uppercase transition-colors hover:bg-white/[0.12] hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>AM GERÄT SPIELEN</span>
            </button>
          </header>
        ) : (
          <header className="relative flex w-full shrink-0 items-center justify-between gap-3 border-b border-white/10 pb-3.5">
            <div className="flex shrink-0 items-center justify-start gap-2.5">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3.5 lg:px-4 text-xs sm:text-sm font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ZURÜCK</span>
              </button>

              {currentLobby && (
                <button
                  type="button"
                  onClick={() => void handleCloseLobby()}
                  className="inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-full border border-[#E50914]/45 bg-[#E50914]/15 px-3.5 lg:px-4 text-xs sm:text-sm font-semibold tracking-wider text-rose-200 uppercase transition-colors hover:bg-[#E50914]/28 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline lg:hidden">SCHLIESSEN</span>
                  <span className="hidden lg:inline">LOBBY SCHLIESSEN</span>
                </button>
              )}
            </div>

            <div className="flex min-w-0 flex-col items-center justify-center gap-1 px-2 text-center">
              <h1
                id={headingId}
                className="font-arcade inline-flex max-w-full items-center gap-2 truncate text-lg lg:text-2xl tracking-wider text-white uppercase"
              >
                <Tv className="h-5 w-5 shrink-0 text-[#E50914]" aria-hidden="true" />
                <span className="truncate">{activeGame.title}</span>
              </h1>
              <span aria-hidden="true" className="h-[2px] w-12 rounded-full bg-[#E50914]" />
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2.5">
              <HeaderStatusOverlay
                lobby={currentLobby}
                currentUserId={currentUser.id}
                message={errorMsg}
                showWhenConnected
                onExitExpired={() => void handleLeaveLobby()}
              />
              {currentLobby && (
                <button
                  type="button"
                  onClick={() => setIsOptionsOpen(true)}
                  className="inline-flex min-h-[44px] h-11 shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs sm:text-sm font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-white/80" aria-hidden="true" />
                  <span>OPTIONEN</span>
                </button>
              )}
            </div>
          </header>
        )}

        {/* Hauptbühne */}
        <main className="flex flex-1 min-h-0 w-full flex-col overflow-y-auto px-2 py-4 lg:py-6">
          {!currentLobby ? (
            <div className="my-auto flex flex-col items-center gap-5 text-center">
              {isCreating ? (
                <>
                  <Loader2 className="h-12 w-12 animate-spin text-[#FBBF24]" aria-hidden="true" />
                  <span className="font-arcade text-lg lg:text-xl tracking-wider text-[#CBD5E1] uppercase">
                    TV-RAUM WIRD ERSTELLT...
                  </span>
                </>
              ) : (
                <>
                  <span className="font-arcade text-lg lg:text-xl tracking-wider text-[#FECDD3] uppercase">
                    TV-RAUM KONNTE NICHT ERSTELLT WERDEN
                  </span>
                  <OpenButton
                    size="lg"
                    variant="outline-amber"
                    data-tv-autofocus="true"
                    onClick={() => void createTvLobby()}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>ERNEUT VERSUCHEN</span>
                  </OpenButton>
                </>
              )}
            </div>
          ) : isPairingOnly ? (
            <div className="my-auto mx-auto flex flex-col items-center justify-center gap-7 text-center">
              <div className="relative p-3.5 animate-tv-qr-bracket">
                <div
                  aria-hidden="true"
                  className="animate-tv-qr-halo pointer-events-none absolute -inset-6 rounded-3xl bg-[radial-gradient(circle,rgba(229,9,20,0.34)_0%,transparent_70%)] blur-xl"
                />
                <span aria-hidden="true" className="absolute top-0 left-0 h-8 w-8 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#E50914]" />
                <span aria-hidden="true" className="absolute top-0 right-0 h-8 w-8 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#E50914]" />
                <span aria-hidden="true" className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#E50914]" />
                <span aria-hidden="true" className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-[3px] border-r-[3px] border-[#E50914]" />

                <div className="animate-tv-qr-assemble relative overflow-hidden rounded-2xl bg-white p-5 lg:p-6 shadow-[0_24px_70px_rgba(229,9,20,0.24)]">
                  <canvas
                    ref={qrCanvasRef}
                    data-join-url={joinUrl}
                    aria-label={`QR-Code zum Beitreten: ${joinUrl}`}
                    className="block h-[clamp(220px,42vh,360px)] w-[clamp(220px,42vh,360px)]"
                  />
                  <div
                    aria-hidden="true"
                    className="animate-tv-qr-scanline pointer-events-none absolute right-4 left-4 h-[2px] rounded-full bg-[#E50914]/60 shadow-[0_0_12px_rgba(229,9,20,0.7)]"
                  />
                </div>
              </div>

              <div className="animate-tv-scan-label flex flex-col items-center gap-2">
                <h1
                  id={headingId}
                  className="font-arcade animate-tv-scan-shimmer text-3xl sm:text-4xl lg:text-5xl tracking-[0.18em] uppercase"
                >
                  SCANNE MICH
                </h1>
                <span className="font-arcade text-sm lg:text-base tracking-[0.3em] text-white/45 uppercase tabular-nums">
                  {currentLobby.code}
                </span>
              </div>
            </div>
          ) : (
            <div className="my-auto mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-2 items-center gap-10 lg:gap-16">
              {/* Links: Kontrastreiches QR-Feld + 5-stelliger Raumcode ohne Kästen-Verschachtelung */}
              <div className="flex flex-col items-center gap-5 text-center">
                <div className="rounded-2xl bg-white p-4 lg:p-5 shadow-[0_20px_50px_rgba(2,6,23,0.55)]">
                  <canvas
                    ref={qrCanvasRef}
                    data-join-url={joinUrl}
                    aria-label={`QR-Code zum Beitreten: ${joinUrl}`}
                    className="block h-[clamp(190px,38vh,360px)] w-[clamp(190px,38vh,360px)]"
                  />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-xs lg:text-sm font-semibold tracking-[0.24em] text-white/55 uppercase">
                    RAUMCODE
                  </span>
                  <span className="font-arcade border-b-2 border-[#E50914] px-4 pb-1 text-4xl lg:text-5xl tracking-[0.24em] pl-[calc(1rem+0.24em)] text-white uppercase tabular-nums">
                    {currentLobby.code}
                  </span>
                </div>
              </div>

              {/* Rechts: Pairing-Guide (solange kein Handy verbunden) oder Live-Spieler-Bühne */}
              <div className="flex flex-col gap-7">
                {!hasRemoteHost && activePlayers.length === 0 ? (
                  <div className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-6 lg:p-8">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#E50914] animate-pulse" />
                      <span className="font-arcade text-sm lg:text-base tracking-wider text-white uppercase">
                        WARTE AUF HANDY-FERNBEDIENUNG
                      </span>
                    </div>
                    <ol className="flex flex-col gap-3.5 text-sm lg:text-base text-white/80">
                      <li className="flex items-start gap-3">
                        <span className="font-arcade flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#090A0F]">
                          1
                        </span>
                        <span>QR-Code mit der Smartphone-Kamera scannen oder Code eingeben.</span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-arcade flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white">
                          2
                        </span>
                        <span>Das erste verbundene Handy wird automatisch Host &amp; Fernbedienung.</span>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="font-arcade flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white">
                          3
                        </span>
                        <span>Spiel am Handy auswählen, Freunde einladen &amp; direkt starten.</span>
                      </li>
                    </ol>
                  </div>
                ) : (
                  <LobbyPlayersGrid
                    players={activePlayers}
                    maxPlayers={maxPlayers}
                    minPlayers={minPlayers}
                    readyCount={readyCount}
                    avatarSize={68}
                    canKickPlayers={canManageLobbyControls}
                    onKickPlayer={(pid) => void handleKickPlayer(pid)}
                  />
                )}

                {hasRemoteHost ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
                      <span className="font-arcade truncate text-xs lg:text-sm tracking-wider text-emerald-200 uppercase">
                        FERNBEDIENUNG: {remoteHostPlayer?.name || 'HANDY'}
                      </span>
                    </div>
                    <span className="text-xs text-white/65 shrink-0">
                      Steuerung über Smartphone aktiv
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3.5 border-t border-white/12 pt-6">
                    {canManageLobbyControls && (
                      <div className="grid grid-cols-3 gap-2.5">
                        <OpenButton
                          size="lg"
                          variant="secondary"
                          disabled={isConnectionBlocked || isSwitchingGame}
                          onClick={() => setIsGameSwitcherOpen(true)}
                          className="h-12 text-xs lg:text-sm"
                        >
                          <Gamepad2 className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                          <span>SPIEL</span>
                        </OpenButton>

                        <OpenButton
                          size="lg"
                          variant="secondary"
                          disabled={isConnectionBlocked || isUpdatingBot || activePlayers.length >= maxPlayers}
                          onClick={() => void handleAddBot()}
                          className="h-12 text-xs lg:text-sm"
                        >
                          {isUpdatingBot ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                          ) : (
                            <Bot className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                          )}
                          <span>+ BOT</span>
                        </OpenButton>

                        <OpenButton
                          size="lg"
                          variant={currentLobby.isPrivate ? 'secondary' : 'outline-amber'}
                          aria-pressed={!currentLobby.isPrivate}
                          aria-label={
                            currentLobby.isPrivate
                              ? 'Raum-Sichtbarkeit: Privat. Aktivieren für Öffentlich'
                              : 'Raum-Sichtbarkeit: Öffentlich. Aktivieren für Privat'
                          }
                          disabled={isConnectionBlocked || isUpdatingVisibility}
                          onClick={() => void handleToggleVisibility()}
                          className="h-12 text-xs lg:text-sm"
                        >
                          {isUpdatingVisibility ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                          ) : currentLobby.isPrivate ? (
                            <Lock className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                          ) : (
                            <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>{currentLobby.isPrivate ? 'PRIVAT' : 'OFFEN'}</span>
                        </OpenButton>
                      </div>
                    )}

                    <OpenButton
                      fullWidth
                      size="lg"
                      variant="primary"
                      data-tv-autofocus="true"
                      disabled={!canStart || isStarting || isConnectionBlocked}
                      onClick={() => void handleStartGame()}
                      className="h-14 text-base lg:text-lg"
                    >
                      {activePlayers.length < minPlayers
                        ? `WARTE AUF SPIELER (${activePlayers.length}/${minPlayers})`
                        : 'SPIEL STARTEN'}
                    </OpenButton>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {currentLobby && (
        <LobbyOptionsModal
          isOpen={isOptionsOpen}
          gameTitle={activeGame.title}
          gameId={activeGame.id}
          settings={currentLobby.settings}
          isHost={true}
          onUpdate={(s) => void handleUpdateSettings(s)}
          onClose={() => setIsOptionsOpen(false)}
        />
      )}

      {canManageLobbyControls && currentLobby && (
        <LobbyGameSwitcherModal
          isOpen={isGameSwitcherOpen}
          currentGameId={activeGame.id}
          activeGuestCount={activePlayers.length}
          onSelectGame={handleSwitchGame}
          onClose={() => setIsGameSwitcherOpen(false)}
        />
      )}
    </div>
  );
}
