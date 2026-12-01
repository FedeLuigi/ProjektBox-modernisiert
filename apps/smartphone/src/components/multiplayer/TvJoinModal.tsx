import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  Hash,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Tv,
  Users,
} from 'lucide-react';
import type { LobbySummary } from '@projektbox/shared/types';
import { getGameMetadata } from '@projektbox/shared/utils';
import { OpenButton, socketService } from '@projektbox/ui';
import { InlineQrScanner } from './InlineQrScanner';

type HubTab = 'rooms' | 'code' | 'qr';

const TAB_ORDER: HubTab[] = ['rooms', 'code', 'qr'];

interface TvJoinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJoin: (code: string) => Promise<void> | void;
  isJoining?: boolean;
  errorMessage?: string | null;
  initialTab?: HubTab;
}

export function TvJoinModal({
  isOpen,
  onClose,
  onJoin,
  isJoining = false,
  errorMessage = null,
  initialTab = 'rooms',
}: TvJoinModalProps) {
  const headingId = useId();
  const roomsTabId = useId();
  const codeTabId = useId();
  const qrTabId = useId();
  const codeInputId = useId();

  const [activeTab, setActiveTab] = useState<HubTab>('rooms');
  const [code, setCode] = useState('');
  const [publicLobbies, setPublicLobbies] = useState<LobbySummary[]>([]);
  const [isLoadingLobbies, setIsLoadingLobbies] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [joiningCode, setJoiningCode] = useState<string | null>(null);

  const tabRefs = useRef<Record<HubTab, HTMLButtonElement | null>>({
    rooms: null,
    code: null,
    qr: null,
  });

  const loadPublicLobbies = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingLobbies(true);
    }
    setListError(null);
    try {
      const lobbies = await socketService.getPublicLobbies();
      setPublicLobbies(lobbies);
    } catch (err: any) {
      setListError(err?.message || 'Öffentliche Räume konnten nicht geladen werden.');
    } finally {
      setIsLoadingLobbies(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setListError(null);
    setIsLoadingLobbies(true);

    void socketService
      .getPublicLobbies()
      .then((lobbies) => {
        if (!active) return;
        setPublicLobbies(lobbies);
      })
      .catch((err: any) => {
        if (!active) return;
        setListError(err?.message || 'Öffentliche Räume konnten nicht geladen werden.');
      })
      .finally(() => {
        if (active) setIsLoadingLobbies(false);
      });

    const unsubList = socketService.onListUpdated(() => {
      if (!active) return;
      void socketService
        .getPublicLobbies()
        .then((lobbies) => {
          if (active) {
            setPublicLobbies(lobbies);
            setListError(null);
          }
        })
        .catch(() => {
          // Stilles Live-Update-Fehler ignorieren, manueller Refresh bleibt verfügbar
        });
    });

    return () => {
      active = false;
      unsubList();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isJoining) {
      setJoiningCode(null);
    }
  }, [isJoining]);

  const handleClose = useCallback(() => {
    setCode('');
    setActiveTab('rooms');
    setJoiningCode(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        if (!isJoining) {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isJoining, handleClose]);

  if (!isOpen) return null;

  const cleanCode = code.trim().toUpperCase();
  const isValidCode = cleanCode.length >= 4;

  const handleCodeChange = (rawValue: string) => {
    const trimmed = rawValue.trim();
    const urlMatch = /[?&](?:join|code)=([A-Za-z0-9]{4,6})/i.exec(trimmed);
    const extracted = urlMatch
      ? urlMatch[1]
      : trimmed.replace(/[^A-Za-z0-9]/g, '');
    const normalized = extracted.toUpperCase().slice(0, 4);
    setCode(normalized);

    if (normalized.length === 4 && !isJoining) {
      setJoiningCode(normalized);
      void onJoin(normalized);
    }
  };

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (isValidCode && !isJoining) {
      setJoiningCode(cleanCode);
      void onJoin(cleanCode);
    }
  };

  const handleJoinPublicRoom = (roomCode: string) => {
    if (isJoining) return;
    setJoiningCode(roomCode);
    void onJoin(roomCode);
  };

  const handleScanSuccess = (scannedCode: string) => {
    setActiveTab('code');
    setCode(scannedCode);
    setJoiningCode(scannedCode);
    void onJoin(scannedCode);
  };

  const handleBackClick = () => {
    if (isJoining) return;
    if (activeTab === 'qr') {
      setActiveTab('rooms');
      return;
    }
    handleClose();
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TAB_ORDER.indexOf(activeTab);
    let nextIndex = -1;

    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TAB_ORDER.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = TAB_ORDER.length - 1;
    }

    if (nextIndex >= 0) {
      e.preventDefault();
      const nextTab = TAB_ORDER[nextIndex];
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const waitingCount = publicLobbies.filter((l) => l.status === 'waiting').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={() => {
        if (!isJoining) handleClose();
      }}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-hidden overscroll-contain bg-[#090A0F]/95 pt-[calc(12px+env(safe-area-inset-top,0px))] pb-[calc(12px+env(safe-area-inset-bottom,0px))] pl-[max(14px,env(safe-area-inset-left,0px))] pr-[max(14px,env(safe-area-inset-right,0px))] sm:pt-[calc(24px+env(safe-area-inset-top,0px))] sm:pb-[calc(24px+env(safe-area-inset-bottom,0px))] sm:pl-[max(28px,env(safe-area-inset-left,0px))] sm:pr-[max(28px,env(safe-area-inset-right,0px))] backdrop-blur-2xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex flex-1 min-h-0 w-full max-w-3xl flex-col gap-3 landscape:gap-2"
      >
        {/* Einheitliche Cinema-Kopfzeile */}
        <header className="flex shrink-0 items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs font-semibold tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          <div className="flex flex-col items-center gap-1">
            <h1
              id={headingId}
              className="font-arcade truncate text-base sm:text-xl landscape:text-base tracking-wider text-white uppercase"
            >
              AM TV <span className="text-[#E50914]">SPIELEN</span>
            </h1>
            <span aria-hidden="true" className="h-[2px] w-10 rounded-full bg-[#E50914]" />
          </div>

          <button
            type="button"
            onClick={() => void loadPublicLobbies(false)}
            disabled={isLoadingLobbies}
            aria-label="Öffentliche Räume aktualisieren"
            title="Öffentliche Räume aktualisieren"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3.5 text-xs font-semibold tracking-wider text-white/85 uppercase transition-colors hover:bg-white/[0.16] hover:text-white disabled:opacity-50 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <RefreshCw
              className={`h-4 w-4 shrink-0 ${isLoadingLobbies ? 'animate-spin text-[#E50914]' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">AKTUALISIEREN</span>
          </button>
        </header>

        {/* 3 klare Navigation-Tabs auf einer einzigen Baseline */}
        <div
          role="tablist"
          aria-label="Beitrittsart"
          onKeyDown={handleTabKeyDown}
          className="no-scrollbar flex w-full shrink-0 flex-nowrap items-center gap-3 sm:gap-6 overflow-x-auto border-b border-white/12 px-1"
        >
          <button
            ref={(el) => {
              tabRefs.current.rooms = el;
            }}
            id={roomsTabId}
            type="button"
            role="tab"
            aria-selected={activeTab === 'rooms'}
            tabIndex={activeTab === 'rooms' ? 0 : -1}
            onClick={() => setActiveTab('rooms')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] sm:text-sm font-semibold tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              activeTab === 'rooms'
                ? 'text-white border-b-[3px] border-[#E50914]'
                : 'text-white/55 hover:text-white border-b-[3px] border-transparent'
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 shrink-0 ${
                waitingCount > 0 ? 'text-emerald-400' : 'text-current'
              }`}
              aria-hidden="true"
            />
            <span>ÖFFENTLICHE RÄUME</span>
            <span className="tabular-nums opacity-85">({publicLobbies.length})</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.code = el;
            }}
            id={codeTabId}
            type="button"
            role="tab"
            aria-selected={activeTab === 'code'}
            tabIndex={activeTab === 'code' ? 0 : -1}
            onClick={() => setActiveTab('code')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] sm:text-sm font-semibold tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              activeTab === 'code'
                ? 'text-white border-b-[3px] border-[#E50914]'
                : 'text-white/55 hover:text-white border-b-[3px] border-transparent'
            }`}
          >
            <Hash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>RAUMCODE</span>
          </button>

          <button
            ref={(el) => {
              tabRefs.current.qr = el;
            }}
            id={qrTabId}
            type="button"
            role="tab"
            aria-selected={activeTab === 'qr'}
            tabIndex={activeTab === 'qr' ? 0 : -1}
            onClick={() => setActiveTab('qr')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] sm:text-sm font-semibold tracking-wider uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              activeTab === 'qr'
                ? 'text-white border-b-[3px] border-[#E50914]'
                : 'text-white/55 hover:text-white border-b-[3px] border-transparent'
            }`}
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>QR-SCAN</span>
          </button>
        </div>

        {/* Globale Beitritts-Fehlermeldung */}
        {errorMessage && (
          <div
            role="alert"
            className="font-arcade shrink-0 border-l-2 border-[#FDA4AF] bg-[#E11D48]/15 px-3 py-2 text-xs text-[#FECDD3] uppercase"
          >
            {errorMessage}
          </div>
        )}

        {/* Hauptbereich */}
        <div className="no-scrollbar flex flex-1 min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden">
          {activeTab === 'rooms' && (
            <div
              role="tabpanel"
              aria-labelledby={roomsTabId}
              className="flex flex-1 flex-col"
            >
              {isLoadingLobbies && publicLobbies.length === 0 ? (
                <div className="my-auto flex flex-col items-center justify-center gap-3 py-10 text-center">
                  <RefreshCw className="h-7 w-7 animate-spin text-[#FBBF24]" aria-hidden="true" />
                  <span className="font-arcade text-xs sm:text-sm tracking-wider text-[#CBD5E1] uppercase">
                    SUCHE ÖFFENTLICHE RÄUME...
                  </span>
                </div>
              ) : listError && publicLobbies.length === 0 ? (
                <div className="my-auto flex flex-col items-center justify-center gap-4 py-10 text-center">
                  <p className="font-arcade text-xs sm:text-sm text-[#FECDD3] uppercase">
                    {listError}
                  </p>
                  <OpenButton
                    size="md"
                    variant="outline-amber"
                    onClick={() => void loadPublicLobbies(false)}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>ERNEUT VERSUCHEN</span>
                  </OpenButton>
                </div>
              ) : publicLobbies.length === 0 ? (
                <div className="my-auto flex flex-col items-center justify-center gap-4 px-2 py-8 text-center">
                  <p className="font-arcade text-sm sm:text-base tracking-wider text-[#E2E8F0] uppercase">
                    AKTUELL KEINE ÖFFENTLICHEN RÄUME
                  </p>
                  <p className="max-w-sm text-xs sm:text-sm text-[#94A3B8]">
                    Öffne selbst ein Spiel und schalte den Raum auf öffentlich – oder tritt direkt mit einem Code bei.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <OpenButton
                      size="md"
                      variant="primary"
                      onClick={() => setActiveTab('code')}
                    >
                      <Hash className="h-4 w-4" aria-hidden="true" />
                      <span>RAUMCODE EINGEBEN</span>
                    </OpenButton>
                    <OpenButton
                      size="md"
                      variant="outline-amber"
                      onClick={() => setActiveTab('qr')}
                    >
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      <span>QR-CODE SCANNEN</span>
                    </OpenButton>
                  </div>
                </div>
              ) : (
                <ul role="list" className="flex flex-col divide-y divide-white/12">
                  {publicLobbies.map((lobby) => {
                    const gameTitle = getGameMetadata(lobby.gameId)?.title || lobby.gameId;
                    const isRunning =
                      lobby.status !== 'waiting' || (lobby.status as string) === 'playing';
                    const isFull = lobby.playerCount >= lobby.maxPlayers;
                    const isJoiningThis = isJoining && joiningCode === lobby.code;
                    const isJoinDisabled = isJoining || isRunning || isFull;

                    return (
                      <li
                        key={lobby.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 border-b border-white/12 py-3 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-arcade truncate text-sm sm:text-base tracking-wide text-white uppercase">
                              {gameTitle}
                            </span>

                            {lobby.isTvMode && (
                              <span className="font-arcade inline-flex items-center gap-1 border border-[#F59E0B]/50 px-1.5 py-0.5 text-[10px] tracking-wider text-[#FDE68A] uppercase rounded-md">
                                <Tv className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>TV</span>
                              </span>
                            )}

                            <span
                              className={`font-arcade inline-flex items-center gap-1 text-[10px] sm:text-[11px] tracking-wider uppercase ${
                                isRunning ? 'text-[#94A3B8]' : 'text-[#34D399]'
                              }`}
                            >
                              {isRunning ? (
                                <Play className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                              ) : (
                                <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
                              )}
                              <span>{isRunning ? 'LÄUFT' : 'WARTET'}</span>
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#94A3B8]">
                            <span className="truncate">Host: {lobby.hostName}</span>
                            <span className="font-arcade tracking-widest text-[#FDE68A] uppercase">
                              {lobby.code}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums text-[#CBD5E1]">
                              <Users className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                              <span>
                                {lobby.playerCount}/{lobby.maxPlayers}
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          <OpenButton
                            size="md"
                            variant={isRunning || isFull ? 'secondary' : 'primary'}
                            disabled={isJoinDisabled}
                            aria-label={`${gameTitle} (${lobby.code}) beitreten`}
                            onClick={() => handleJoinPublicRoom(lobby.code)}
                            className="min-h-[44px] min-w-[116px]"
                          >
                            {isJoiningThis ? (
                              <>
                                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                                <span>TRETE BEI...</span>
                              </>
                            ) : isRunning ? (
                              <span>LÄUFT</span>
                            ) : isFull ? (
                              <span>VOLL</span>
                            ) : (
                              <span>BEITRETEN</span>
                            )}
                          </OpenButton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'code' && (
            <div
              role="tabpanel"
              aria-labelledby={codeTabId}
              className="my-auto flex w-full flex-col items-center py-2"
            >
              <form
                onSubmit={handleSubmitCode}
                className="join-landscape-form mx-auto flex w-full max-w-md flex-col items-center gap-5 landscape:gap-3 py-2 text-center"
              >
                <div className="border-b-2 border-[#F59E0B] px-3 pb-1">
                  <h2 className="font-arcade text-xl sm:text-2xl landscape:text-lg tracking-wider text-white uppercase">
                    CODE <span className="text-[#FBBF24]">EINGEBEN</span>
                  </h2>
                </div>

                {/* 4-Slot Code-Bühne */}
                <div className="relative w-full max-w-xs py-1">
                  <label htmlFor={codeInputId} className="sr-only">
                    4-stelliger Lobby-Code
                  </label>
                  <div className="grid grid-cols-4 gap-3 pointer-events-none">
                    {[0, 1, 2, 3].map((idx) => {
                      const char = cleanCode[idx] || '';
                      const isActive = cleanCode.length === idx;
                      return (
                        <div
                          key={idx}
                          className={`flex h-16 landscape:h-12 items-center justify-center border-b-2 font-arcade text-3xl sm:text-4xl landscape:text-2xl transition-colors ${
                            char
                              ? 'border-[#E50914] text-white'
                              : isActive
                                ? 'border-white text-white/30'
                                : 'border-white/25 text-white/15'
                          }`}
                        >
                          {char || '•'}
                        </div>
                      );
                    })}
                  </div>
                  <input
                    id={codeInputId}
                    type="text"
                    maxLength={4}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    value={code}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    className="absolute inset-0 h-full w-full opacity-0 cursor-text focus-visible:opacity-10"
                  />
                </div>

                <div className="flex w-full max-w-sm flex-col gap-2.5 landscape:flex-row">
                  <OpenButton
                    type="submit"
                    fullWidth
                    size="lg"
                    variant="primary"
                    disabled={!isValidCode || isJoining}
                    className="min-h-[48px]"
                  >
                    {isJoining ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>TRETE BEI...</span>
                      </>
                    ) : (
                      <span>BEITRETEN</span>
                    )}
                  </OpenButton>

                  <OpenButton
                    fullWidth
                    size="lg"
                    variant="outline-amber"
                    disabled={isJoining}
                    onClick={() => setActiveTab('qr')}
                    className="min-h-[48px]"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>QR-SCAN</span>
                  </OpenButton>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'qr' && (
            <div
              role="tabpanel"
              aria-labelledby={qrTabId}
              className="join-landscape-form my-auto mx-auto flex w-full max-w-xl flex-col items-center gap-3 sm:gap-4 landscape:gap-2 py-2 landscape:py-1 text-center"
            >
              <InlineQrScanner
                onScanSuccess={handleScanSuccess}
                onSwitchToCodeEntry={() => setActiveTab('code')}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
