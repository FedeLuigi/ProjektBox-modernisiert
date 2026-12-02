import { type ReactNode, useEffect, useId, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Crown,
  Hand,
  Layers,
  Loader2,
  Lock,
  Palette,
  Pencil,
  Repeat,
  Timer,
} from 'lucide-react';
import {
  CASINO_BALANCE_OPTIONS,
  CASINO_DURATION_OPTIONS,
  DRAW_AND_GUESS_CATEGORIES as CATEGORIES,
  DURATION_OPTIONS,
  POKER_BLIND_OPTIONS,
  POKER_HAND_OPTIONS,
  ROUND_OPTIONS,
  ROULETTE_ROUND_OPTIONS,
  STADT_LAND_FLUSS_PRESETS,
} from '@projektbox/shared/utils';

interface LobbyGameSettingsProps {
  gameId: string;
  settings?: Record<string, any>;
  isHost: boolean;
  frameless?: boolean;
  hideRoleBadge?: boolean;
  defaultOpen?: boolean;
  alwaysOpen?: boolean;
  onUpdate: (newSettings: Record<string, any>) => void;
}

function CinemaOptionPill({
  active,
  disabled,
  onClick,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={`font-arcade inline-flex min-h-[44px] items-center justify-center rounded-full px-4 py-2 text-xs sm:text-sm tracking-wider uppercase tabular-nums transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
        active
          ? 'bg-white text-[#090A0F] font-semibold shadow-sm'
          : 'bg-white/[0.07] text-white/80 hover:bg-white/[0.14] hover:text-white'
      } disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer active:scale-[0.97]`}
    >
      {children}
    </button>
  );
}

function SettingRow({
  label,
  description,
  icon,
  children,
}: {
  label: string;
  description?: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 py-4 lg:py-5">
      <div className="flex items-center gap-3.5 min-w-0 shrink-0">
        <span className="flex shrink-0 items-center justify-center text-white/75" aria-hidden="true">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="font-arcade text-sm lg:text-base tracking-wider text-white uppercase">
            {label}
          </div>
          {description && (
            <div className="text-xs lg:text-sm text-white/55 truncate">{description}</div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap sm:justify-end">{children}</div>
    </div>
  );
}

function SettingToggleRow({
  label,
  description,
  enabled,
  disabled,
  icon,
  onToggle,
}: {
  label: string;
  description: string;
  enabled: boolean;
  disabled: boolean;
  icon: ReactNode;
  onToggle: (next: boolean) => void;
}) {
  const labelId = useId();

  return (
    <div className="flex w-full items-center justify-between gap-4 border-b border-white/10 py-4 lg:py-5">
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="flex shrink-0 items-center justify-center text-white/75" aria-hidden="true">
          {icon}
        </span>
        <div className="min-w-0">
          <div
            id={labelId}
            className="font-arcade text-sm lg:text-base tracking-wider text-white uppercase"
          >
            {label}
          </div>
          <div className="text-xs lg:text-sm text-white/55 truncate">{description}</div>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-labelledby={labelId}
        aria-checked={enabled}
        disabled={disabled}
        onClick={() => onToggle(!enabled)}
        className="inline-flex min-h-[44px] items-center justify-center px-1 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
      >
        <span
          className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
            enabled ? 'bg-[#E50914]' : 'bg-white/15'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </span>
      </button>
    </div>
  );
}

const SLF_PRESETS = (['klassisch', 'party', 'bunt'] as const).map((id) => ({
  id,
  ...STADT_LAND_FLUSS_PRESETS[id],
}));

const SLF_THEME_OPTIONS = [
  { id: 'studio-open', label: 'STUDIO' },
  { id: 'klassik-papier', label: 'PAPIER' },
  { id: 'neon-quizshow', label: 'NEON' },
  { id: 'minimal-editorial', label: 'MINIMAL' },
] as const;

export function LobbyGameSettings({
  gameId,
  settings,
  isHost,
  frameless = false,
  hideRoleBadge = false,
  defaultOpen = false,
  alwaysOpen = false,
  onUpdate,
}: LobbyGameSettingsProps) {
  const [isOpenState, setIsOpenState] = useState(defaultOpen);
  const isOpen = alwaysOpen || isOpenState;

  const isDrawAndGuess = gameId === 'draw-and-guess';
  const isStadtLandFluss = gameId === 'stadt-land-fluss';
  const isRoulette = gameId === 'roulette';
  const isPoker = gameId === 'texas-holdem';
  const rounds =
    typeof settings?.rounds === 'number'
      ? settings.rounds
      : isPoker
        ? 10
        : isRoulette
          ? 5
          : 3;
  const roundDuration =
    typeof settings?.roundDuration === 'number'
      ? settings.roundDuration
      : isRoulette || isPoker
        ? 30
        : 60;
  const startingBalance =
    typeof settings?.startingBalance === 'number' ? settings.startingBalance : 1000;
  const smallBlind = typeof settings?.smallBlind === 'number' ? settings.smallBlind : 10;
  const customWordsEnabled = settings?.customWordsEnabled === true;
  const category = settings?.category || 'Alle';
  const stopButtonEnabled = settings?.stopButtonEnabled !== false;
  const categoryPreset = settings?.categoryPreset || 'klassisch';
  const slfTheme = settings?.theme || 'studio-open';

  const patchSettings = (patch: Record<string, any>) => {
    if (!isHost) return;
    onUpdate({ ...settings, ...patch });
  };

  const activePresetLabel =
    SLF_PRESETS.find((p) => p.id === categoryPreset)?.label || 'KLASSISCH';

  const summaryText = isDrawAndGuess
    ? `${rounds} RUNDEN • ${roundDuration}S • ${
        customWordsEnabled ? 'EIGENE WÖRTER AN' : `EIGENE WÖRTER AUS • ${category}`
      }`
    : isStadtLandFluss
      ? `${rounds} RUNDEN • ${roundDuration}S • ${stopButtonEnabled ? 'STOPP AN' : 'STOPP AUS'} • ${
          customWordsEnabled ? 'EIGENE WÖRTER AN' : activePresetLabel
        }`
      : isRoulette
        ? `${rounds} RUNDEN • ${roundDuration}S • START ${startingBalance.toLocaleString('de-DE')} €`
        : isPoker
          ? `${rounds} HÄNDE • ${roundDuration}S • BLINDS ${smallBlind}/${smallBlind * 2} • ${startingBalance.toLocaleString('de-DE')} €`
          : `${rounds === 1 ? '1 RUNDE' : `BEST OF ${rounds}`}`;

  return (
    <div
      className={
        frameless
          ? alwaysOpen
            ? 'w-full overflow-visible'
            : 'w-full border-b border-white/10 overflow-visible'
          : 'w-full rounded-2xl border border-white/10 bg-white/[0.03] overflow-hidden'
      }
    >
      {!alwaysOpen && (
        <button
          type="button"
          onClick={() => setIsOpenState((prev) => !prev)}
          className={`w-full flex items-center justify-between gap-3 transition-colors cursor-pointer select-none text-left ${
            frameless
              ? 'rounded-xl px-2 py-3 hover:bg-white/[0.04]'
              : 'px-4 py-3 hover:bg-white/[0.04]'
          }`}
          aria-expanded={isOpen}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-arcade text-sm tracking-wider text-white uppercase">
                OPTIONEN
              </span>
              {!hideRoleBadge &&
                (isHost ? (
                  <span className="font-arcade inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] text-white uppercase">
                    <Crown className="h-2.5 w-2.5 fill-current text-[#E50914]" aria-hidden="true" />
                    <span>HOST</span>
                  </span>
                ) : (
                  <span className="font-arcade inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[10px] text-white/60 uppercase">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>NUR HOST</span>
                  </span>
                ))}
            </div>
            {!isOpen && (
              <p className="font-arcade text-[11px] sm:text-xs text-white/55 leading-snug mt-0.5 uppercase tabular-nums">
                {summaryText}
              </p>
            )}
          </div>

          <div className="font-arcade inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] px-3.5 py-1.5 text-[11px] text-white/90 uppercase shrink-0 transition-colors">
            <span>{isOpen ? 'ZUKLAPPEN' : 'ANPASSEN'}</span>
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </button>
      )}

      {isOpen && (
        <div
          className={
            alwaysOpen
              ? 'w-full animate-fade-in'
              : 'px-3 sm:px-4 pb-3 pt-1 flex flex-col border-t border-white/10 animate-fade-in'
          }
        >
          {isDrawAndGuess ? (
            <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-14 items-start">
              <div className="flex flex-col">
                <SettingRow
                  label="RUNDEN"
                  description={`${rounds} Runden pro Match`}
                  icon={<Repeat className="h-5 w-5" />}
                >
                  {ROUND_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={rounds === opt}
                      onClick={() => patchSettings({ rounds: opt })}
                    >
                      {opt}
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingRow
                  label="ZEIT"
                  description={`${roundDuration} Sekunden pro Zug`}
                  icon={<Clock className="h-5 w-5" />}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={roundDuration === opt}
                      onClick={() => patchSettings({ roundDuration: opt })}
                    >
                      {opt}S
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingToggleRow
                  label="EIGENE WÖRTER"
                  description={
                    customWordsEnabled
                      ? 'Aktiviert – Spieler wählen selbst'
                      : 'Deaktiviert – feste Kategorie'
                  }
                  enabled={customWordsEnabled}
                  disabled={!isHost}
                  icon={<Pencil className="h-5 w-5" />}
                  onToggle={(val) => patchSettings({ customWordsEnabled: val })}
                />
              </div>

              <div className="flex flex-col">
                {customWordsEnabled ? (
                  <div className="flex items-center gap-3.5 border-b border-white/10 py-4 lg:py-5 text-left">
                    <span className="flex shrink-0 items-center justify-center text-white/75" aria-hidden="true">
                      <Pencil className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="font-arcade text-sm lg:text-base tracking-wider text-white uppercase">
                        EIGENE WÖRTER AKTIV
                      </div>
                      <div className="text-xs lg:text-sm text-white/55">
                        Spieler geben vor jeder Runde eigene Begriffe ein.
                      </div>
                    </div>
                  </div>
                ) : (
                  <SettingRow
                    label="KATEGORIE"
                    description={`Aktuell: ${category}`}
                    icon={<Layers className="h-5 w-5" />}
                  >
                    {CATEGORIES.map((cat) => (
                      <CinemaOptionPill
                        key={cat}
                        disabled={!isHost}
                        active={category.toLowerCase() === cat.toLowerCase()}
                        onClick={() => patchSettings({ category: cat })}
                      >
                        {cat}
                      </CinemaOptionPill>
                    ))}
                  </SettingRow>
                )}
              </div>
            </div>
          ) : isStadtLandFluss ? (
            <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-14 items-start">
              <div className="flex flex-col">
                <SettingRow
                  label="RUNDEN"
                  description={`${rounds} Runden pro Match`}
                  icon={<Repeat className="h-5 w-5" />}
                >
                  {ROUND_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={rounds === opt}
                      onClick={() => patchSettings({ rounds: opt })}
                    >
                      {opt}
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingRow
                  label="ZEIT"
                  description={`${roundDuration} Sekunden pro Runde`}
                  icon={<Clock className="h-5 w-5" />}
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={roundDuration === opt}
                      onClick={() => patchSettings({ roundDuration: opt })}
                    >
                      {opt}S
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingToggleRow
                  label="STOPP-KNOPF"
                  description={stopButtonEnabled ? 'Aktiviert' : 'Deaktiviert'}
                  enabled={stopButtonEnabled}
                  disabled={!isHost}
                  icon={<Hand className="h-5 w-5" />}
                  onToggle={(val) => patchSettings({ stopButtonEnabled: val })}
                />

                <SettingToggleRow
                  label="EIGENE WÖRTER"
                  description={
                    customWordsEnabled
                      ? 'Aktiviert – reihum eigene Kategorien'
                      : 'Deaktiviert – feste Vorlage'
                  }
                  enabled={customWordsEnabled}
                  disabled={!isHost}
                  icon={<Pencil className="h-5 w-5" />}
                  onToggle={(val) => patchSettings({ customWordsEnabled: val })}
                />
              </div>

              <div className="flex flex-col">
                {customWordsEnabled ? (
                  <div className="flex items-center gap-3.5 border-b border-white/10 py-4 lg:py-5 text-left">
                    <span className="flex shrink-0 items-center justify-center text-white/75" aria-hidden="true">
                      <Pencil className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="font-arcade text-sm lg:text-base tracking-wider text-white uppercase">
                        REIHUM EIGENE KATEGORIEN
                      </div>
                      <div className="text-xs lg:text-sm text-white/55">
                        Vor jeder Runde wählt ein Spieler eigene Kategorien.
                      </div>
                    </div>
                  </div>
                ) : (
                  <SettingRow
                    label="KATEGORIEN"
                    description={SLF_PRESETS.find((p) => p.id === categoryPreset)?.preview}
                    icon={<Layers className="h-5 w-5" />}
                  >
                    {SLF_PRESETS.map((preset) => (
                      <CinemaOptionPill
                        key={preset.id}
                        disabled={!isHost}
                        active={categoryPreset === preset.id}
                        onClick={() => patchSettings({ categoryPreset: preset.id })}
                      >
                        {preset.label}
                      </CinemaOptionPill>
                    ))}
                  </SettingRow>
                )}

                <SettingRow
                  label="DESIGNART"
                  description="Offener Stil für TV & Smartphone"
                  icon={<Palette className="h-5 w-5" />}
                >
                  {SLF_THEME_OPTIONS.map((t) => (
                    <CinemaOptionPill
                      key={t.id}
                      disabled={!isHost}
                      active={slfTheme === t.id}
                      onClick={() => patchSettings({ theme: t.id })}
                    >
                      {t.label}
                    </CinemaOptionPill>
                  ))}
                </SettingRow>
              </div>
            </div>
          ) : isRoulette ? (
            <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-14 items-start">
              <div className="flex flex-col">
                <SettingRow
                  label="RUNDEN"
                  description={`${rounds} Drehungen`}
                  icon={<Repeat className="h-5 w-5" />}
                >
                  {ROULETTE_ROUND_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={rounds === opt}
                      onClick={() => patchSettings({ rounds: opt })}
                    >
                      {opt}
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingRow
                  label="SETZZEIT"
                  description={`${roundDuration} Sekunden pro Runde`}
                  icon={<Timer className="h-5 w-5" />}
                >
                  {CASINO_DURATION_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={roundDuration === opt}
                      onClick={() => patchSettings({ roundDuration: opt })}
                    >
                      {opt}S
                    </CinemaOptionPill>
                  ))}
                </SettingRow>
              </div>

              <div className="flex flex-col">
                <SettingRow
                  label="STARTGUTHABEN"
                  description={`${startingBalance.toLocaleString('de-DE')} € pro Spieler`}
                  icon={<Coins className="h-5 w-5" />}
                >
                  {CASINO_BALANCE_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={startingBalance === opt}
                      onClick={() => patchSettings({ startingBalance: opt })}
                    >
                      {opt.toLocaleString('de-DE')} €
                    </CinemaOptionPill>
                  ))}
                </SettingRow>
              </div>
            </div>
          ) : isPoker ? (
            <div className="grid w-full grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-14 items-start">
              <div className="flex flex-col">
                <SettingRow
                  label="MAX HÄNDE"
                  description={`${rounds} Hände pro Tisch`}
                  icon={<Repeat className="h-5 w-5" />}
                >
                  {POKER_HAND_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={rounds === opt}
                      onClick={() => patchSettings({ rounds: opt })}
                    >
                      {opt}
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingRow
                  label="ZUGZEIT"
                  description={`${roundDuration} Sekunden pro Zug`}
                  icon={<Timer className="h-5 w-5" />}
                >
                  {CASINO_DURATION_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={roundDuration === opt}
                      onClick={() => patchSettings({ roundDuration: opt })}
                    >
                      {opt}S
                    </CinemaOptionPill>
                  ))}
                </SettingRow>
              </div>

              <div className="flex flex-col">
                <SettingRow
                  label="BLINDS"
                  description={`Small / Big Blind: ${smallBlind}/${smallBlind * 2} €`}
                  icon={<Layers className="h-5 w-5" />}
                >
                  {POKER_BLIND_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={smallBlind === opt}
                      onClick={() => patchSettings({ smallBlind: opt })}
                    >
                      {opt}/{opt * 2} €
                    </CinemaOptionPill>
                  ))}
                </SettingRow>

                <SettingRow
                  label="STARTGUTHABEN"
                  description={`${startingBalance.toLocaleString('de-DE')} € pro Spieler`}
                  icon={<Coins className="h-5 w-5" />}
                >
                  {CASINO_BALANCE_OPTIONS.map((opt) => (
                    <CinemaOptionPill
                      key={opt}
                      disabled={!isHost}
                      active={startingBalance === opt}
                      onClick={() => patchSettings({ startingBalance: opt })}
                    >
                      {opt.toLocaleString('de-DE')} €
                    </CinemaOptionPill>
                  ))}
                </SettingRow>
              </div>
            </div>
          ) : (
            <SettingRow
              label="MODUS / RUNDEN"
              description={`${rounds} Runde(n)`}
              icon={<Repeat className="h-5 w-5" />}
            >
              {[
                { val: 1, label: '1 RUNDE' },
                { val: 3, label: 'BEST OF 3' },
                { val: 5, label: 'BEST OF 5' },
              ].map(({ val, label }) => (
                <CinemaOptionPill
                  key={val}
                  disabled={!isHost}
                  active={rounds === val}
                  onClick={() => patchSettings({ rounds: val })}
                >
                  {label}
                </CinemaOptionPill>
              ))}
            </SettingRow>
          )}
        </div>
      )}
    </div>
  );
}

interface LobbyOptionsModalProps {
  isOpen: boolean;
  gameTitle?: string;
  gameId: string;
  settings?: Record<string, any>;
  isHost: boolean;
  canManageBots?: boolean;
  botCount?: number;
  playerCount?: number;
  maxPlayers?: number;
  isUpdatingBot?: boolean;
  onAddBot?: () => void;
  onUpdate: (newSettings: Record<string, any>) => void;
  onClose: () => void;
}

/**
 * Vollbild-Menü für Spieloptionen im #090A0F Cinema-Design.
 */
export function LobbyOptionsModal({
  isOpen,
  gameTitle,
  gameId,
  settings,
  isHost,
  canManageBots = false,
  botCount = 0,
  playerCount,
  maxPlayers,
  isUpdatingBot = false,
  onAddBot,
  onUpdate,
  onClose,
}: LobbyOptionsModalProps) {
  const headingId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-tv-scope="modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex w-full flex-col overflow-y-auto overflow-x-hidden overscroll-contain bg-[#090A0F]/95 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-[calc(14px+env(safe-area-inset-bottom,0px))] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:pt-[calc(28px+env(safe-area-inset-top,0px))] sm:pb-[calc(28px+env(safe-area-inset-bottom,0px))] sm:pl-[max(32px,env(safe-area-inset-left,0px))] sm:pr-[max(32px,env(safe-area-inset-right,0px))] backdrop-blur-2xl select-none animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex flex-1 min-h-0 w-full max-w-6xl flex-col justify-between gap-6"
      >
        <div className="flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            data-tv-autofocus="true"
            onClick={onClose}
            className="font-arcade inline-flex min-h-[44px] h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs lg:text-sm tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ZURÜCK</span>
          </button>

          {!isHost && (
            <span className="font-arcade inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1 text-[11px] text-white/65 uppercase">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>NUR HOST</span>
            </span>
          )}
        </div>

        <div className="my-auto mx-auto flex w-full max-w-5xl flex-col items-center gap-6 sm:gap-9 px-2 sm:px-6 py-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex flex-col items-center">
              <h1
                id={headingId}
                className="font-arcade text-2xl sm:text-3xl lg:text-4xl tracking-wider text-white uppercase"
              >
                SPIELOPTIONEN
              </h1>
              <div className="mt-2 h-[3px] w-20 rounded-full bg-[#E50914]" aria-hidden="true" />
            </div>
            {gameTitle && (
              <p className="font-arcade text-xs sm:text-sm lg:text-base tracking-wider text-white/60 uppercase">
                {gameTitle}
              </p>
            )}
          </div>

          <LobbyGameSettings
            gameId={gameId}
            settings={settings}
            isHost={isHost}
            frameless={true}
            alwaysOpen={true}
            onUpdate={onUpdate}
          />

          {canManageBots && onAddBot && (
            <div className="flex w-full max-w-md items-center justify-between gap-4 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2.5 text-left">
                <Bot className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="font-arcade text-xs sm:text-sm tracking-wider text-white uppercase">
                    BOTS{botCount > 0 ? ` (${botCount})` : ''}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  isUpdatingBot ||
                  (typeof maxPlayers === 'number' &&
                    typeof playerCount === 'number' &&
                    playerCount >= maxPlayers)
                }
                onClick={onAddBot}
                className="font-arcade inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-4 text-xs tracking-wider text-white uppercase transition-colors hover:bg-white/[0.16] disabled:opacity-45 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {isUpdatingBot ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Bot className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                )}
                <span>+ BOT</span>
              </button>
            </div>
          )}

          <div className="pt-2 w-full sm:w-64">
            <button
              type="button"
              onClick={onClose}
              className="font-arcade inline-flex min-h-[44px] h-12 w-full items-center justify-center rounded-full bg-white px-6 text-sm sm:text-base font-semibold tracking-wider text-[#090A0F] uppercase shadow-lg transition-all hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer active:scale-[0.98]"
            >
              FERTIG
            </button>
          </div>
        </div>

        <div className="h-2 shrink-0" />
      </div>
    </div>
  );
}
