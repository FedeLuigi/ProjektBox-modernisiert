import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import type { Lobby, NavSection } from '@projektbox/shared/types';
import {
  CinemaHeroAndShelf,
  CinemaTopBar,
  GAMES,
  IslandBackground,
  QrCodeLoader,
  SettingsSheet,
  SimulationModal,
  STORAGE_KEYS,
  getFavoriteGameIds,
  getRecentGames,
  installGlobalAudioHandlers,
  recordGamePlayed,
  saveFavoriteGameIds,
  socketService,
  syncBackgroundMusic,
  useUserProfile,
  type Game,
  type RecentGameEntry,
} from '@projektbox/ui';
import { TvLobbyScreen } from './components/TvLobbyScreen';
import { useTvRemoteNavigation } from './utils/tvNavigation';

export function App() {
  const userProfile = useUserProfile();

  const [isRestoringSession, setIsRestoringSession] = useState(true);

  const [showSimulationModal, setShowSimulationModal] = useState(false);
  const [isStartingSimulation, setIsStartingSimulation] = useState(false);
  const [startingSimulationGameId, setStartingSimulationGameId] = useState<string | null>(null);
  const [simulationError, setSimulationError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteGameIds());
  const [recentEntries, setRecentEntries] = useState<RecentGameEntry[]>(() => getRecentGames());

  const [tvGame, setTvGame] = useState<Game | null>(null);
  const [restoredLobby, setRestoredLobby] = useState<Lobby | null>(null);
  const [activeLobby, setActiveLobby] = useState<Lobby | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const wasOverlayOpenRef = useRef(false);
  const lastFocusedBeforeOverlayRef = useRef<HTMLElement | null>(null);

  const captureFocusBeforeOverlay = useCallback(() => {
    if (lastFocusedBeforeOverlayRef.current?.isConnected) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      lastFocusedBeforeOverlayRef.current = active;
      return;
    }
    const tvFocused = document.querySelector<HTMLElement>('[data-tv-focused="true"]');
    if (tvFocused) {
      lastFocusedBeforeOverlayRef.current = tvFocused;
    }
  }, []);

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
      return saved !== null ? saved === 'true' : false;
    } catch {
      return false;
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

  useEffect(() => installGlobalAudioHandlers(), []);

  const hasRestoredRef = useRef(false);
  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;
    void socketService
      .restoreSession()
      .then((lobby) => {
        if (lobby) {
          const matched = GAMES.find((g) => g.id === lobby.gameId) || GAMES[0];
          setActiveLobby(lobby);
          setRestoredLobby(lobby);
          setTvGame(matched);
        } else {
          // TV startet direkt im Pairing-Modus (QR + 4-Code), Handy übernimmt als Fernbedienung
          setTvGame(GAMES[0]);
        }
      })
      .catch(() => {
        setTvGame(GAMES[0]);
      })
      .finally(() => {
        setIsRestoringSession(false);
      });
  }, []);

  useEffect(() => {
    if (!isRestoringSession) return;
    const fallbackTimer = window.setTimeout(() => {
      setIsRestoringSession(false);
    }, 5000);
    return () => window.clearTimeout(fallbackTimer);
  }, [isRestoringSession]);

  useEffect(() => {
    if (!activeLobby || tvGame) return;
    const unsubUpdated = socketService.onLobbyUpdated(({ lobby: updated }) => {
      setActiveLobby((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : updated));
    });
    const unsubStarted = socketService.onGameStarted(({ lobby: updated }) => {
      const matched = GAMES.find((g) => g.id === updated.gameId) || GAMES[0];
      setActiveLobby(updated);
      setRestoredLobby(updated);
      setTvGame(matched);
    });
    const unsubExpired = socketService.onLobbyExpired(({ lobbyId }) => {
      setActiveLobby((prev) => (prev?.id === lobbyId ? null : prev));
    });
    const unsubClosed = socketService.onLobbyClosed(({ lobbyId }) => {
      setActiveLobby((prev) => (prev?.id === lobbyId ? null : prev));
      setRestoredLobby((prev) => (prev?.id === lobbyId ? null : prev));
      setTvGame(null);
    });
    const unsubSessExp = socketService.onSessionExpired(() => {
      setActiveLobby(null);
    });
    return () => {
      unsubUpdated();
      unsubStarted();
      unsubExpired();
      unsubClosed();
      unsubSessExp();
    };
  }, [activeLobby, tvGame]);

  const handleToggleFavorite = useCallback((gameId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(gameId)
        ? prev.filter((id) => id !== gameId)
        : [...prev, gameId];
      saveFavoriteGameIds(next);
      return next;
    });
  }, []);

  const handleLaunchTvGame = useCallback(
    async (game: Game) => {
      captureFocusBeforeOverlay();
      setRecentEntries(recordGamePlayed(game.id));
      if (activeLobby && !activeLobby.isSimulated && activeLobby.gameId === game.id) {
        setRestoredLobby(activeLobby);
        setTvGame(game);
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
          setRestoredLobby(switched);
          setTvGame(game);
          return;
        } catch (err) {
          console.warn('Spielwechsel in bestehender TV-Lobby fehlgeschlagen:', err);
        }
      }
      if (activeLobby) {
        void socketService.leaveLobby();
        setActiveLobby(null);
      }
      setRestoredLobby(null);
      setTvGame(game);
    },
    [activeLobby, captureFocusBeforeOverlay, userProfile.id]
  );

  const handleStartSimulation = useCallback(
    async (game: Game, _isTvMode: boolean, botCount: number) => {
      if (isStartingSimulation) return;
      setIsStartingSimulation(true);
      setStartingSimulationGameId(game.id);
      setSimulationError(null);
      try {
        const simLobby = await socketService.simulateGame(game.id, true, Math.max(2, botCount));
        setRecentEntries(recordGamePlayed(game.id));
        setActiveLobby(simLobby);
        setRestoredLobby(simLobby);
        setTvGame(game);
        setShowSimulationModal(false);
      } catch (err: any) {
        setSimulationError(err.message || 'TV-Simulation konnte nicht gestartet werden.');
      } finally {
        setIsStartingSimulation(false);
        setStartingSimulationGameId(null);
      }
    },
    [isStartingSimulation]
  );

  const handleBackNavigation = useCallback(() => {
    if (showSettings) {
      setShowSettings(false);
      return;
    }
    if (showSimulationModal && !isStartingSimulation) {
      setShowSimulationModal(false);
      return;
    }
    if (tvGame) {
      if (activeLobby?.isSimulated) {
        void socketService.leaveLobby();
        setActiveLobby(null);
        setRestoredLobby(null);
        setTvGame(null);
      } else {
        setRestoredLobby(activeLobby);
        setTvGame(null);
      }
    }
  }, [
    activeLobby,
    isStartingSimulation,
    showSettings,
    showSimulationModal,
    tvGame,
  ]);

  const activeScopeKey = isRestoringSession
    ? 'qr-loading'
    : showSettings
      ? 'settings'
      : showSimulationModal
        ? 'simulation'
        : tvGame
          ? `game:${tvGame.id}:${activeLobby?.status || 'lobby'}`
          : `gallery:${activeSection}`;

  useTvRemoteNavigation({
    enabled: true,
    scopeKey: activeScopeKey,
    onBack: handleBackNavigation,
  });

  const hasActiveOverlay =
    isRestoringSession ||
    Boolean(tvGame) ||
    showSimulationModal ||
    showSettings;

  useEffect(() => {
    if (hasActiveOverlay) {
      wasOverlayOpenRef.current = true;
      return;
    }

    if (wasOverlayOpenRef.current) {
      wasOverlayOpenRef.current = false;
      const prev = lastFocusedBeforeOverlayRef.current;
      lastFocusedBeforeOverlayRef.current = null;

      if (prev && prev.isConnected && !(prev as HTMLButtonElement).disabled) {
        const timer = window.setTimeout(() => {
          if (prev.isConnected && !(prev as HTMLButtonElement).disabled) {
            prev.focus({ preventScroll: true });
          }
        }, 20);
        return () => window.clearTimeout(timer);
      }
    }
  }, [hasActiveOverlay]);

  const filterCounts = useMemo<Partial<Record<NavSection, number>>>(
    () => ({ favorites: favoriteIds.length, recent: recentEntries.length }),
    [favoriteIds.length, recentEntries.length]
  );

  return (
    <div
      data-tv-app="true"
      className="relative flex h-full min-h-lvh w-full flex-col overflow-hidden bg-[#090A0F] text-white select-none"
    >
      <IslandBackground />

      {isRestoringSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="TV-Raum wird vorbereitet"
          className="fixed inset-0 z-50 flex w-full flex-col overflow-hidden bg-[#090A0F] text-white select-none"
        >
          <div className="safe-screen relative z-10 mx-auto flex flex-1 min-h-0 w-full max-w-[1600px] flex-col justify-between px-6 lg:px-10 py-4">
            <header className="relative flex w-full shrink-0 items-center justify-between gap-3 py-1">
              <span className="font-arcade text-lg lg:text-2xl tracking-wider text-white uppercase select-none">
                PROJEKT <span className="text-[#E50914]">BOX</span>
              </span>
            </header>
            <div className="my-auto flex items-center justify-center px-2 py-4 lg:py-6">
              <QrCodeLoader variant="tv" showLabel />
            </div>
            <div className="h-4 shrink-0" />
          </div>
        </div>
      )}

      {!isRestoringSession && (
        <div
          inert={hasActiveOverlay}
          aria-hidden={hasActiveOverlay}
          className={`safe-screen relative z-10 flex h-full w-full flex-col overflow-hidden ${
            hasActiveOverlay ? 'pointer-events-none' : ''
          }`}
        >
          <CinemaTopBar
            mode="tv"
            hasActiveLobby={Boolean(activeLobby)}
            onOpenActiveLobby={() => {
              if (!activeLobby) return;
              captureFocusBeforeOverlay();
              const matched = GAMES.find((g) => g.id === activeLobby.gameId) || GAMES[0];
              setRestoredLobby(activeLobby);
              setTvGame(matched);
            }}
            onOpenSettings={() => {
              captureFocusBeforeOverlay();
              setShowSettings(true);
            }}
          />

          <main className="relative flex flex-1 min-h-0 w-full flex-col">
            <CinemaHeroAndShelf
              mode="tv"
              games={games}
              allGamesCount={GAMES.length}
              favoriteIds={favoriteIds}
              activeSection={activeSection}
              searchQuery={searchQuery}
              filterCounts={filterCounts}
              onPlayGame={(game) => void handleLaunchTvGame(game)}
              onToggleFavorite={handleToggleFavorite}
              onSelectSection={setActiveSection}
              onSearchChange={setSearchQuery}
              onResetFilters={() => {
                setActiveSection('all');
                setSearchQuery('');
              }}
            />
          </main>
        </div>
      )}

      {tvGame && (
        <TvLobbyScreen
          game={tvGame}
          initialLobby={restoredLobby}
          onLobbyChange={setActiveLobby}
          onMinimize={(lobby) => {
            if (lobby) {
              setActiveLobby(lobby);
              setRestoredLobby(lobby);
            }
            setTvGame(null);
          }}
          onClose={() => {
            setTvGame(null);
            setRestoredLobby(null);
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
          defaultTvMode={true}
          tvOnly={true}
          onClose={() => setShowSimulationModal(false)}
          onStartSimulation={handleStartSimulation}
        />
      )}

      <SettingsSheet
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        soundEnabled={soundEnabled}
        onToggleSound={(enabled) => {
          setSoundEnabled(enabled);
          try {
            localStorage.setItem(STORAGE_KEYS.SOUND_ENABLED, String(enabled));
          } catch {
            // ignore
          }
          syncBackgroundMusic(enabled);
        }}
        vibrationEnabled={vibrationEnabled}
        onToggleVibration={(enabled) => {
          setVibrationEnabled(enabled);
          try {
            localStorage.setItem(STORAGE_KEYS.VIBRATION_ENABLED, String(enabled));
          } catch {
            // ignore
          }
        }}
        onOpenSimulation={() => {
          captureFocusBeforeOverlay();
          setSimulationError(null);
          setShowSimulationModal(true);
        }}
      />
    </div>
  );
}

export default App;
