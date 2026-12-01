import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Lobby, NavSection } from '@projektbox/shared/types';
import {
  AvatarCustomizerModal,
  CinemaHeroAndShelf,
  CinemaTopBar,
  GAMES,
  IslandBackground,
  SettingsSheet,
  SimulationModal,
  SplashScreen,
  STORAGE_KEYS,
  getFavoriteGameIds,
  getRecentGames,
  installGlobalAudioHandlers,
  parseLobbyCode,
  recordGamePlayed,
  saveFavoriteGameIds,
  saveUserProfile,
  socketService,
  syncBackgroundMusic,
  useUserProfile,
  type Game,
  type RecentGameEntry,
} from '@projektbox/ui';
import { LobbyScreen } from './components/multiplayer/LobbyScreen';
import { TvJoinModal } from './components/multiplayer/TvJoinModal';
import { usePwaUpdate } from './utils/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const userProfile = useUserProfile();

  const initialDeepLinkCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return parseLobbyCode(window.location.href);
  }, []);

  const [showSplash, setShowSplash] = useState(() => !initialDeepLinkCode);
  const [isMenuPrepared, setIsMenuPrepared] = useState(() => Boolean(initialDeepLinkCode));
  const { hasUpdate, applyUpdate } = usePwaUpdate();

  const [isJoiningDeepLink, setIsJoiningDeepLink] = useState(Boolean(initialDeepLinkCode));
  const [showSimulationModal, setShowSimulationModal] = useState(false);
  const [isStartingSimulation, setIsStartingSimulation] = useState(false);
  const [startingSimulationGameId, setStartingSimulationGameId] = useState<string | null>(null);
  const [simulationError, setSimulationError] = useState<string | null>(null);
  const [showTvJoinModal, setShowTvJoinModal] = useState(false);
  const [tvJoinInitialTab, setTvJoinInitialTab] = useState<'rooms' | 'code' | 'qr'>('rooms');
  const [tvJoinError, setTvJoinError] = useState<string | null>(null);
  const [isJoiningLobby, setIsJoiningLobby] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteGameIds());
  const [recentEntries, setRecentEntries] = useState<RecentGameEntry[]>(() => getRecentGames());

  const [multiplayerGame, setMultiplayerGame] = useState<Game | null>(null);
  const [deepLinkLobby, setDeepLinkLobby] = useState<Lobby | null>(null);
  const [activeLobby, setActiveLobby] = useState<Lobby | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SOUND_ENABLED);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [vibrationEnabled, setVibrationEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VIBRATION_ENABLED);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const recentPlayedMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of recentEntries) {
      map.set(item.gameId, item.playedAt);
    }
    return map;
  }, [recentEntries]);

  const games = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = GAMES.filter((game) => {
      if (activeSection === 'duel' && game.gameType !== 'duel') return false;
      if (activeSection === 'party' && game.gameType !== 'party') return false;
      if (activeSection === 'favorites' && !favoriteIds.includes(game.id)) return false;
      if (activeSection === 'recent' && !recentPlayedMap.has(game.id)) return false;

      if (query.length > 0) {
        const haystack = [
          game.title,
          game.subtitle,
          game.description,
          game.category,
          game.gameTypeLabel,
          game.players,
          ...game.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    if (activeSection === 'recent') {
      return [...filtered].sort(
        (a, b) => (recentPlayedMap.get(b.id) || 0) - (recentPlayedMap.get(a.id) || 0)
      );
    }
    return filtered;
  }, [activeSection, favoriteIds, recentPlayedMap, searchQuery]);

  const triggerHaptic = useCallback(() => {
    if (!vibrationEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(10);
      }
    } catch {
      // ignore
    }
  }, [vibrationEnabled]);

  const handleToggleSound = (enabled: boolean) => {
    triggerHaptic();
    setSoundEnabled(enabled);
    try {
      localStorage.setItem(STORAGE_KEYS.SOUND_ENABLED, String(enabled));
    } catch {
      // ignore
    }
    syncBackgroundMusic(enabled);
  };

  useEffect(() => installGlobalAudioHandlers(), []);

  const handleToggleVibration = (enabled: boolean) => {
    if (enabled) {
      try {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate(15);
        }
      } catch {
        // ignore
      }
    }
    setVibrationEnabled(enabled);
    try {
      localStorage.setItem(STORAGE_KEYS.VIBRATION_ENABLED, String(enabled));
    } catch {
      // ignore
    }
  };

  const handleToggleFavorite = useCallback(
    (gameId: string) => {
      triggerHaptic();
      setFavoriteIds((prev) => {
        const next = prev.includes(gameId)
          ? prev.filter((id) => id !== gameId)
          : [...prev, gameId];
        saveFavoriteGameIds(next);
        return next;
      });
    },
    [triggerHaptic]
  );

  const handleLaunchGame = useCallback(
    async (game: Game, _tvMode = false) => {
      if (!game) return;
      triggerHaptic();
      setRecentEntries(recordGamePlayed(game.id));

      if (activeLobby && !activeLobby.isSimulated && activeLobby.gameId === game.id) {
        setDeepLinkLobby(activeLobby);
        setMultiplayerGame(game);
        return;
      }

      if (
        activeLobby &&
        !activeLobby.isSimulated &&
        activeLobby.status === 'waiting' &&
        activeLobby.hostId === userProfile.id
      ) {
        try {
          const switched = await socketService.switchLobbyGame(game.id);
          setActiveLobby(switched);
          setDeepLinkLobby(switched);
          setMultiplayerGame(game);
          return;
        } catch (err) {
          console.warn('Spielwechsel in bestehender Lobby fehlgeschlagen:', err);
        }
      }

      if (activeLobby) {
        void socketService.leaveLobby();
        setActiveLobby(null);
      }
      setDeepLinkLobby(null);
      setMultiplayerGame(game);
    },
    [triggerHaptic, activeLobby, userProfile.id]
  );

  const handleOpenActiveLobby = useCallback(() => {
    if (!activeLobby) return;
    triggerHaptic();
    const matchedGame = GAMES.find((g) => g.id === activeLobby.gameId) || GAMES[0];
    setDeepLinkLobby(activeLobby);
    setMultiplayerGame(matchedGame);
  }, [activeLobby, triggerHaptic]);

  const handleSelectSection = useCallback(
    (sec: NavSection) => {
      triggerHaptic();
      setActiveSection(sec);
    },
    [triggerHaptic]
  );

  const filterCounts = useMemo<Partial<Record<NavSection, number>>>(
    () => ({ favorites: favoriteIds.length, recent: recentEntries.length }),
    [favoriteIds.length, recentEntries.length]
  );

  const handleSplashPrepareExit = useCallback(() => {
    setIsMenuPrepared(true);
  }, []);

  const handleSplashFinish = useCallback(() => {
    setIsMenuPrepared(true);
    setShowSplash(false);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') setDeferredPrompt(null);
  };

  const joinByCode = useCallback(async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;

    setIsJoiningLobby(true);
    setTvJoinError(null);
    try {
      const lobby = await socketService.joinLobby(cleanCode);
      const matchedGame = GAMES.find((g) => g.id === lobby.gameId) || GAMES[0];
      setRecentEntries(recordGamePlayed(matchedGame.id));
      setDeepLinkLobby(lobby);
      setActiveLobby(lobby);
      setMultiplayerGame(matchedGame);
      setShowTvJoinModal(false);
      setIsJoiningDeepLink(false);
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (err: any) {
      console.warn('Lobby-Beitritt fehlgeschlagen:', err);
      setTvJoinError(err.message || 'Lobby konnte nicht gefunden werden.');
      setIsJoiningDeepLink(false);
      setShowTvJoinModal(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    } finally {
      setIsJoiningLobby(false);
    }
  }, []);

  const handleStartSimulation = useCallback(
    async (game: Game, tvMode: boolean, botCount: number) => {
      if (isStartingSimulation) return;
      triggerHaptic();
      setIsStartingSimulation(true);
      setStartingSimulationGameId(game.id);
      setSimulationError(null);
      try {
        const simLobby = await socketService.simulateGame(game.id, tvMode, botCount);
        setRecentEntries(recordGamePlayed(game.id));
        setActiveLobby(simLobby);
        setDeepLinkLobby(simLobby);
        setMultiplayerGame(game);
        setShowSimulationModal(false);
      } catch (err: any) {
        setSimulationError(err.message || 'Simulation konnte nicht gestartet werden.');
      } finally {
        setIsStartingSimulation(false);
        setStartingSimulationGameId(null);
      }
    },
    [isStartingSimulation, triggerHaptic]
  );

  const hasRestoredSessionRef = useRef(false);

  useEffect(() => {
    if (!activeLobby || multiplayerGame) return;

    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updated }) => {
      setActiveLobby((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : updated));
    });
    const unsubStarted = socketService.onGameStarted(({ lobby: updated }) => {
      setActiveLobby(updated);
      const matchedGame = GAMES.find((g) => g.id === updated.gameId) || GAMES[0];
      setDeepLinkLobby(updated);
      setMultiplayerGame(matchedGame);
    });
    const unsubExpired = socketService.onLobbyExpired(({ lobbyId }) => {
      setActiveLobby((prev) => (prev?.id === lobbyId ? null : prev));
    });
    const unsubClosed = socketService.onLobbyClosed(({ lobbyId, message }) => {
      setActiveLobby((prev) => (prev?.id === lobbyId ? null : prev));
      setDeepLinkLobby((prev) => (prev?.id === lobbyId ? null : prev));
      setMultiplayerGame(null);
      if (message) setTvJoinError(message);
    });
    const unsubSessExpired = socketService.onSessionExpired(() => {
      setActiveLobby(null);
    });

    return () => {
      unsubUpdated();
      unsubStarted();
      unsubExpired();
      unsubClosed();
      unsubSessExpired();
    };
  }, [activeLobby, multiplayerGame]);

  useEffect(() => {
    const checkDeepLink = () => {
      const code = parseLobbyCode(window.location.href);
      if (code && !multiplayerGame) {
        joinByCode(code);
        return true;
      }
      return false;
    };

    window.addEventListener('popstate', checkDeepLink);
    const hasDeepLink = checkDeepLink();
    let cancelled = false;

    if (!hasDeepLink && !hasRestoredSessionRef.current) {
      hasRestoredSessionRef.current = true;
      void socketService.restoreSession().then((restoredLobby) => {
        if (cancelled || !restoredLobby) return;
        const matchedGame = GAMES.find((g) => g.id === restoredLobby.gameId) || GAMES[0];
        setActiveLobby(restoredLobby);
        setDeepLinkLobby(restoredLobby);
        setMultiplayerGame(matchedGame);
        setIsMenuPrepared(true);
        setShowSplash(false);
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('popstate', checkDeepLink);
    };
  }, [joinByCode, multiplayerGame]);

  useEffect(() => {
    const preventZoom = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const preventGesture = (e: Event) => e.preventDefault();

    document.addEventListener('touchstart', preventZoom, { passive: false });
    document.addEventListener('touchmove', preventZoom, { passive: false });
    document.addEventListener('gesturestart', preventGesture);
    document.addEventListener('gesturechange', preventGesture);
    document.addEventListener('gestureend', preventGesture);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      ) {
        if (e.key === 'Escape') {
          (document.activeElement as HTMLElement).blur();
        }
        return;
      }
      if (e.defaultPrevented) return;
      if (showSplash && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) {
        handleSplashFinish();
        return;
      }
      if (multiplayerGame && e.key === 'Escape') {
        setDeepLinkLobby(activeLobby ?? null);
        setMultiplayerGame(null);
        return;
      }
      if (showSettings && e.key === 'Escape') setShowSettings(false);
      if (showAvatarModal && e.key === 'Escape') setShowAvatarModal(false);
      if (showSimulationModal && !isStartingSimulation && e.key === 'Escape') {
        setShowSimulationModal(false);
      }
      if (showTvJoinModal && e.key === 'Escape') setShowTvJoinModal(false);
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      document.removeEventListener('touchstart', preventZoom);
      document.removeEventListener('touchmove', preventZoom);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, [
    showSplash,
    showSettings,
    showAvatarModal,
    multiplayerGame,
    activeLobby,
    showSimulationModal,
    isStartingSimulation,
    showTvJoinModal,
    handleSplashFinish,
  ]);

  const hasActiveOverlay =
    showSplash ||
    isJoiningDeepLink ||
    Boolean(multiplayerGame) ||
    showSimulationModal ||
    showTvJoinModal ||
    showSettings ||
    showAvatarModal;

  useEffect(() => {
    if (hasActiveOverlay && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [hasActiveOverlay]);

  return (
    <div className="relative flex h-dvh min-h-dvh w-full flex-col overflow-hidden bg-[#090A0F] text-white select-none">
      {showSplash && (
        <SplashScreen
          onPrepareExit={handleSplashPrepareExit}
          onFinish={handleSplashFinish}
        />
      )}

      <IslandBackground />

      {isJoiningDeepLink && !multiplayerGame && (
        <div className="fixed inset-0 min-h-dvh z-50 flex w-full flex-col items-center justify-center bg-[#090A0F]/95 backdrop-blur-2xl select-none p-6">
          <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center animate-fade-in">
            <div className="border-b-2 border-[#E50914] px-3 pb-1">
              <span className="font-arcade text-2xl tracking-wider text-white uppercase">
                TV <span className="text-[#E50914]">VERBINDEN</span>
              </span>
            </div>
            <span className="font-arcade rounded-2xl border border-white/15 bg-white/[0.08] px-7 py-2 text-3xl tracking-[0.22em] text-white uppercase">
              {initialDeepLinkCode ?? '----'}
            </span>
            <div className="flex items-center gap-2.5 text-white/75">
              <Loader2 className="h-5 w-5 animate-spin text-[#E50914]" />
              <span className="font-arcade text-xs sm:text-sm tracking-wider uppercase">
                TRETE TV-LOBBY BEI...
              </span>
            </div>
          </div>
        </div>
      )}

      {isMenuPrepared && (
        <div
          inert={hasActiveOverlay}
          aria-hidden={hasActiveOverlay}
          className={`safe-screen relative z-10 flex h-full w-full flex-col overflow-hidden ${
            hasActiveOverlay ? 'pointer-events-none' : ''
          }`}
        >
          <CinemaTopBar
            mode="smartphone"
            avatar={userProfile.avatar}
            playerName={userProfile.name}
            hasActiveLobby={Boolean(activeLobby)}
            hasAppUpdate={hasUpdate}
            onOpenProfile={() => {
              triggerHaptic();
              setShowAvatarModal(true);
            }}
            onOpenTvJoin={() => {
              triggerHaptic();
              setTvJoinError(null);
              setTvJoinInitialTab('rooms');
              setShowTvJoinModal(true);
            }}
            onOpenActiveLobby={handleOpenActiveLobby}
            onOpenSettings={() => {
              triggerHaptic();
              setShowSettings(true);
            }}
          />

          {activeLobby?.isTvMode &&
            !activeLobby.isSimulated &&
            activeLobby.hostId === userProfile.id && (
              <div className="mx-auto w-full max-w-[1600px] shrink-0 px-3.5 sm:px-6 lg:px-10 pb-1.5">
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-500/12 px-3.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
                    <span className="font-arcade truncate text-[11px] sm:text-xs tracking-wider text-emerald-100 uppercase">
                      TV VERBUNDEN ({activeLobby.code}) · DU BIST FERNBEDIENUNG
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenActiveLobby}
                    className="font-arcade shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[10px] sm:text-xs font-bold tracking-wider text-[#090A0F] uppercase transition-transform active:scale-95 cursor-pointer"
                  >
                    LOBBY
                  </button>
                </div>
              </div>
            )}

          <main className="tablet-main-area widescreen-main-area relative flex flex-1 min-h-0 w-full flex-col">
            <section aria-label="Spiele" className="flex flex-1 min-h-0 w-full flex-col">
              <CinemaHeroAndShelf
                mode="smartphone"
                games={games}
                allGamesCount={GAMES.length}
                favoriteIds={favoriteIds}
                activeSection={activeSection}
                searchQuery={searchQuery}
                filterCounts={filterCounts}
                onSelectGameId={(gameId) => {
                  if (activeLobby?.isTvMode && activeLobby.hostId === userProfile.id) {
                    socketService.sendTvBrowseSync(gameId, 'home');
                  }
                }}
                onPlayGame={(game) => handleLaunchGame(game, false)}
                onOpenTvJoin={() => {
                  triggerHaptic();
                  setTvJoinError(null);
                  setTvJoinInitialTab('rooms');
                  setShowTvJoinModal(true);
                }}
                onOpenTvQrScan={() => {
                  triggerHaptic();
                  setTvJoinError(null);
                  setTvJoinInitialTab('qr');
                  setShowTvJoinModal(true);
                }}
                onToggleFavorite={handleToggleFavorite}
                onSelectSection={handleSelectSection}
                onSearchChange={setSearchQuery}
                onResetFilters={() => {
                  triggerHaptic();
                  setActiveSection('all');
                  setSearchQuery('');
                }}
              />
            </section>
          </main>
        </div>
      )}

      {multiplayerGame && (
        <LobbyScreen
          game={multiplayerGame}
          initialLobby={deepLinkLobby}
          initialTvMode={false}
          onLobbyChange={setActiveLobby}
          onMinimize={(lobby) => {
            if (lobby) {
              setActiveLobby(lobby);
              setDeepLinkLobby(lobby);
            }
            setMultiplayerGame(null);
          }}
          onClose={() => {
            setMultiplayerGame(null);
            setDeepLinkLobby(null);
            setActiveLobby(null);
          }}
        />
      )}

      {showSimulationModal && (
        <SimulationModal
          isOpen={showSimulationModal}
          isStarting={isStartingSimulation}
          startingGameId={startingSimulationGameId}
          errorMessage={simulationError}
          defaultTvMode={false}
          onClose={() => setShowSimulationModal(false)}
          onStartSimulation={handleStartSimulation}
        />
      )}

      {showTvJoinModal && (
        <TvJoinModal
          isOpen={showTvJoinModal}
          onClose={() => setShowTvJoinModal(false)}
          onJoin={joinByCode}
          isJoining={isJoiningLobby}
          errorMessage={tvJoinError}
          initialTab={tvJoinInitialTab}
        />
      )}

      <SettingsSheet
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        vibrationEnabled={vibrationEnabled}
        onToggleVibration={handleToggleVibration}
        onOpenSimulation={() => {
          triggerHaptic();
          setSimulationError(null);
          setShowSimulationModal(true);
        }}
        onInstall={deferredPrompt ? handleInstall : undefined}
        onApplyUpdate={hasUpdate ? applyUpdate : undefined}
      />

      {showAvatarModal && (
        <AvatarCustomizerModal
          onClose={() => setShowAvatarModal(false)}
          config={userProfile.avatar}
          name={userProfile.name}
          onSave={(updated) => {
            saveUserProfile({ avatar: updated.avatar, name: updated.name });
          }}
        />
      )}
    </div>
  );
}

export default App;
