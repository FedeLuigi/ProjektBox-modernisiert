import { useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Dices, Paintbrush, X } from 'lucide-react';
import {
  Avatar,
  type AvatarConfig,
  AVATAR_ACCESSORIES,
  AVATAR_BASES,
  AVATAR_BGS,
  AVATAR_HATS,
  AVATAR_SKIN_COLORS,
  DEFAULT_AVATAR,
} from './Avatar';
import { CinemaModalShell } from './cinema/CinemaModalShell';
import { OpenButton } from './OpenSubpageUI';
import { CustomAvatarCreatorModal } from './CustomAvatarCreatorModal';
import { SelfieCaptureModal } from './SelfieCaptureModal';
import { generateUniquePlayerName } from '../utils/nameGenerator';
import {
  deleteCustomAvatar,
  getCustomAvatars,
  validatePlayerName,
  type CustomAvatar,
} from '../utils/userProfile';

interface AvatarCustomizerModalProps {
  onClose: () => void;
  config: AvatarConfig;
  /** Aktueller Spielername aus dem bestehenden Nutzerprofil */
  name: string;
  /** Speichert Name und Avatar gemeinsam über das bestehende Nutzerprofil-System */
  onSave: (profile: { avatar: AvatarConfig; name: string }) => void;
}

type TabType = 'base' | 'skin' | 'hat' | 'accessory' | 'bg';

/**
 * Zentrale Profil-Verwaltung: Spielername + Avatar-Anpassung im einheitlichen Cinema-Modal.
 */
export function AvatarCustomizerModal({
  onClose,
  config,
  name,
  onSave,
}: AvatarCustomizerModalProps) {
  const [current, setCurrent] = useState<AvatarConfig>(() => ({ ...DEFAULT_AVATAR, ...config }));
  const [activeTab, setActiveTab] = useState<TabType>('base');
  const [page, setPage] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [nameInput, setNameInput] = useState(name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [customAvatars, setCustomAvatars] = useState<CustomAvatar[]>(() => getCustomAvatars());
  const [showCreator, setShowCreator] = useState(false);
  const [showSelfieCapture, setShowSelfieCapture] = useState(false);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setNameInput(raw);
    const validation = validatePlayerName(raw);
    setNameError(validation.valid ? null : validation.error || 'Ungültiger Name');
  };

  const handleRollNewName = () => {
    setNameInput(generateUniquePlayerName());
    setNameError(null);
  };

  const handleSave = () => {
    const validation = validatePlayerName(nameInput);
    if (!validation.valid) {
      setNameError(validation.error || 'Ungültiger Name');
      return;
    }
    onSave({ avatar: current, name: validation.cleaned });
    onClose();
  };

  const optionCardClass = (isSelected: boolean) =>
    `min-w-0 w-full h-[78px] sm:h-[86px] landscape:h-[64px] flex flex-col items-center justify-center rounded-2xl py-1.5 px-2 landscape:py-1 border transition-all cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
      isSelected
        ? 'bg-white/[0.14] border-white text-white shadow-[0_0_0_1px_rgba(255,255,255,0.4)]'
        : 'bg-white/[0.05] hover:bg-white/[0.10] border-white/12 text-white/80 hover:text-white'
    }`;

  const ITEMS_PER_PAGE = 6;

  const paginate = <T,>(items: T[]) => {
    const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    const safePage = Math.min(page, totalPages - 1);
    const start = safePage * ITEMS_PER_PAGE;
    return {
      slice: items.slice(start, start + ITEMS_PER_PAGE),
      totalPages,
      safePage,
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (touch) {
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>, totalPages: number) => {
    if (!swipeStartRef.current || totalPages <= 1) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - swipeStartRef.current.x;
    const dy = touch.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        setPage((p) => Math.min(totalPages - 1, p + 1));
      } else {
        setPage((p) => Math.max(0, p - 1));
      }
    }
  };

  const renderPager = (safePage: number, totalPages: number) => (
    <div className="flex shrink-0 items-center justify-center gap-3 pt-0.5">
      <button
        type="button"
        disabled={safePage === 0}
        onClick={() => setPage((p) => Math.max(0, p - 1))}
        aria-label="Vorherige Ansicht"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white cursor-pointer active:scale-95 hover:bg-white/[0.16] disabled:opacity-35 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronLeft className="h-4 w-4 stroke-[2.4]" aria-hidden="true" />
      </button>
      <span className="min-w-[44px] text-center text-xs font-semibold tabular-nums text-white/65">
        {safePage + 1} / {totalPages}
      </span>
      <button
        type="button"
        disabled={safePage >= totalPages - 1}
        onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        aria-label="Nächste Ansicht"
        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white cursor-pointer active:scale-95 hover:bg-white/[0.16] disabled:opacity-35 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <ChevronRight className="h-4 w-4 stroke-[2.4]" aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <>
      <CinemaModalShell
        isOpen={true}
        title="SPIELER"
        accentWord="PROFIL"
        subtitle="Name & Avatar für alle Lobbys festlegen"
        maxWidthClass="max-w-4xl"
        closeDisabled={showCreator}
        onClose={onClose}
        footer={
          <div className="flex w-full items-center justify-center gap-3">
            <OpenButton
              size="md"
              variant="secondary"
              onClick={onClose}
              className="min-w-[130px] sm:min-w-[150px]"
            >
              ABBRECHEN
            </OpenButton>
            <OpenButton
              size="md"
              variant="primary"
              onClick={handleSave}
              className="min-w-[140px] sm:min-w-[170px]"
            >
              SPEICHERN
            </OpenButton>
          </div>
        }
      >
        <div
          inert={showCreator}
          aria-hidden={showCreator}
          className={`flex flex-col md:flex-row landscape:flex-row md:items-start landscape:items-start gap-6 landscape:gap-5 w-full ${
            showCreator ? 'pointer-events-none' : ''
          }`}
        >
          {/* Linke Spalte: Avatar-Vorschau & Spielername */}
          <div className="flex flex-col items-center justify-center md:w-64 landscape:w-56 shrink-0 gap-4 landscape:gap-2.5">
            <div className="flex items-center justify-center rounded-full ring-2 ring-white/25 shadow-[0_12px_32px_rgba(0,0,0,0.6)]">
              <Avatar
                config={current}
                size={84}
                className="sm:w-[96px] sm:h-[96px] landscape:w-[64px] landscape:h-[64px]"
              />
            </div>

            <div className="w-full flex flex-col items-center">
              <label
                htmlFor="player-profile-name-input"
                className="mb-1.5 text-xs font-semibold tracking-wider text-white/60 uppercase"
              >
                SPIELERNAME
              </label>
              <div className="flex w-full max-w-[280px] items-center gap-2">
                <input
                  id="player-profile-name-input"
                  type="text"
                  value={nameInput}
                  onChange={handleNameChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSave();
                    }
                  }}
                  maxLength={20}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Spielername eingeben..."
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'player-profile-name-error' : undefined}
                  className={`min-h-[44px] w-full min-w-0 rounded-full border bg-white/[0.07] ${
                    nameError ? 'border-[#E50914]' : 'border-white/20 focus:border-white'
                  } px-4 text-center text-sm sm:text-base font-semibold tracking-wide text-white placeholder:text-white/40 focus:bg-white/[0.11] focus:outline-none caret-white`}
                />

                <button
                  type="button"
                  onClick={handleRollNewName}
                  aria-label="Zufälligen Spielernamen generieren"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.09] text-white hover:bg-white/[0.17] transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
                >
                  <Dices className="h-4 w-4 stroke-[2.2]" aria-hidden="true" />
                </button>
              </div>

              {nameError && (
                <span
                  id="player-profile-name-error"
                  role="alert"
                  className="mt-1.5 text-center text-xs font-semibold text-[#FF6B73]"
                >
                  {nameError}
                </span>
              )}
            </div>
          </div>

          {/* Rechte Spalte: Kategorie-Tabs & 2×3-Raster */}
          <div className="flex flex-1 min-w-0 flex-col gap-3 w-full">
            <div className="no-scrollbar flex flex-nowrap items-center justify-start sm:justify-center gap-2 sm:gap-4 w-full overflow-x-auto border-b border-white/10">
              {(
                [
                  { id: 'base', label: 'FIGUR' },
                  { id: 'skin', label: 'FARBE' },
                  { id: 'hat', label: 'HUT' },
                  { id: 'accessory', label: 'BRILLE' },
                  { id: 'bg', label: 'AURA' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setPage(0);
                    }}
                    className={`relative inline-flex min-h-[44px] shrink-0 items-center px-2.5 text-xs sm:text-sm font-semibold tracking-wider uppercase whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer ${
                      active ? 'text-white' : 'text-white/55 hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute right-2 bottom-0 left-2 h-[3px] rounded-full bg-[#E50914]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex w-full flex-col gap-2.5 touch-pan-y">
              {activeTab === 'base' &&
                (() => {
                  const allBaseItems = [
                    ...customAvatars.map((ca) => ({ kind: 'custom' as const, data: ca })),
                    ...AVATAR_BASES.map((b) => ({ kind: 'preset' as const, data: b })),
                  ];
                  const { slice, totalPages, safePage } = paginate(allBaseItems);
                  return (
                    <div
                      className="flex flex-col gap-2.5"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={(e) => handleTouchEnd(e, totalPages)}
                    >
                      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
                        {slice.map((entry) => {
                          if (entry.kind === 'custom') {
                            const ca = entry.data;
                            const isSelected =
                              current.base === 'custom' && current.customId === ca.id;
                            return (
                              <div key={ca.id} className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCurrent({
                                      ...current,
                                      base: 'custom',
                                      customImage: ca.imageData,
                                      customId: ca.id,
                                      skinColor: ca.skinColor,
                                    })
                                  }
                                  className={optionCardClass(isSelected)}
                                >
                                  <Avatar
                                    config={{
                                      ...current,
                                      base: 'custom',
                                      customImage: ca.imageData,
                                      skinColor: ca.skinColor,
                                    }}
                                    size={34}
                                    className="sm:w-[38px] sm:h-[38px] landscape:w-[30px] landscape:h-[30px]"
                                  />
                                  <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                    {ca.name}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const remaining = deleteCustomAvatar(ca.id);
                                    setCustomAvatars(remaining);
                                    if (current.base === 'custom' && current.customId === ca.id) {
                                      setCurrent({
                                        ...current,
                                        base: 'human',
                                        customImage: undefined,
                                        customId: undefined,
                                      });
                                    }
                                  }}
                                  aria-label={`Avatar ${ca.name} löschen`}
                                  className="absolute -top-2 -right-2 z-10 flex min-h-[44px] min-w-[44px] items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded-full"
                                >
                                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-[#E50914] text-white shadow-sm hover:bg-[#C50812]">
                                    <X className="h-3 w-3 stroke-[2.8]" aria-hidden="true" />
                                  </span>
                                </button>
                              </div>
                            );
                          }

                          const b = entry.data;
                          const isSelected = current.base === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                if (b.id === 'selfie') {
                                  setShowSelfieCapture(true);
                                  return;
                                }
                                setCurrent({
                                  ...current,
                                  base: b.id,
                                  customImage: undefined,
                                  customId: undefined,
                                });
                              }}
                              className={optionCardClass(isSelected)}
                            >
                              <Avatar
                                config={{
                                  ...current,
                                  base: b.id,
                                  customImage:
                                    b.id === 'selfie' && current.base === 'selfie'
                                      ? current.customImage
                                      : undefined,
                                }}
                                size={34}
                                className="sm:w-[38px] sm:h-[38px] landscape:w-[30px] landscape:h-[30px]"
                              />
                              <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                {b.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {renderPager(safePage, totalPages)}
                    </div>
                  );
                })()}

              {activeTab === 'skin' &&
                (() => {
                  const { slice, totalPages, safePage } = paginate(AVATAR_SKIN_COLORS);
                  return (
                    <div
                      className="flex flex-col gap-2.5"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={(e) => handleTouchEnd(e, totalPages)}
                    >
                      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
                        {slice.map((s) => {
                          const isSelected = current.skinColor === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setCurrent({ ...current, skinColor: s.id })}
                              className={optionCardClass(isSelected)}
                            >
                              <div
                                className="h-7 w-7 sm:h-8 sm:w-8 landscape:h-6 landscape:w-6 shrink-0 rounded-full border border-white/30 flex items-center justify-center"
                                style={{ backgroundColor: s.id }}
                              >
                                {isSelected && <Check className="h-4 w-4 text-white drop-shadow" />}
                              </div>
                              <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                {s.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {renderPager(safePage, totalPages)}
                    </div>
                  );
                })()}

              {activeTab === 'hat' &&
                (() => {
                  const { slice, totalPages, safePage } = paginate(AVATAR_HATS);
                  return (
                    <div
                      className="flex flex-col gap-2.5"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={(e) => handleTouchEnd(e, totalPages)}
                    >
                      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
                        {slice.map((h) => {
                          const isSelected = current.hat === h.id;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => setCurrent({ ...current, hat: h.id })}
                              className={optionCardClass(isSelected)}
                            >
                              <Avatar
                                config={{ ...current, hat: h.id }}
                                size={34}
                                className="sm:w-[38px] sm:h-[38px] landscape:w-[30px] landscape:h-[30px]"
                              />
                              <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                {h.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {renderPager(safePage, totalPages)}
                    </div>
                  );
                })()}

              {activeTab === 'accessory' &&
                (() => {
                  const { slice, totalPages, safePage } = paginate(AVATAR_ACCESSORIES);
                  return (
                    <div
                      className="flex flex-col gap-2.5"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={(e) => handleTouchEnd(e, totalPages)}
                    >
                      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
                        {slice.map((acc) => {
                          const isSelected = current.accessory === acc.id;
                          return (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => setCurrent({ ...current, accessory: acc.id })}
                              className={optionCardClass(isSelected)}
                            >
                              <Avatar
                                config={{ ...current, accessory: acc.id }}
                                size={34}
                                className="sm:w-[38px] sm:h-[38px] landscape:w-[30px] landscape:h-[30px]"
                              />
                              <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                {acc.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {renderPager(safePage, totalPages)}
                    </div>
                  );
                })()}

              {activeTab === 'bg' &&
                (() => {
                  const { slice, totalPages, safePage } = paginate(AVATAR_BGS);
                  return (
                    <div
                      className="flex flex-col gap-2.5"
                      onTouchStart={handleTouchStart}
                      onTouchEnd={(e) => handleTouchEnd(e, totalPages)}
                    >
                      <div className="grid grid-cols-3 grid-rows-2 gap-2.5">
                        {slice.map((bg) => {
                          const isSelected = current.bg === bg.id;
                          return (
                            <button
                              key={bg.id}
                              type="button"
                              onClick={() => setCurrent({ ...current, bg: bg.id })}
                              className={optionCardClass(isSelected)}
                            >
                              <div
                                className="h-7 w-7 sm:h-8 sm:w-8 landscape:h-6 landscape:w-6 shrink-0 rounded-full border border-white/30 flex items-center justify-center"
                                style={{
                                  backgroundImage: `linear-gradient(to top right, ${bg.from}, ${bg.to})`,
                                }}
                              >
                                {isSelected && <Check className="h-4 w-4 text-white drop-shadow" />}
                              </div>
                              <span className="mt-1 w-full truncate text-center text-[10px] sm:text-[11px] font-semibold uppercase leading-tight">
                                {bg.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {renderPager(safePage, totalPages)}
                    </div>
                  );
                })()}
            </div>

            <div className="flex w-full items-center gap-2.5">
              <OpenButton
                size="sm"
                variant="secondary"
                onClick={() => setShowSelfieCapture(true)}
                className="flex-1"
              >
                <Camera className="h-4 w-4 shrink-0 text-[#E50914]" aria-hidden="true" />
                <span>SELFIE</span>
              </OpenButton>
              <OpenButton
                size="sm"
                variant="secondary"
                onClick={() => setShowCreator(true)}
                className="flex-1"
              >
                <Paintbrush className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>MALEN</span>
              </OpenButton>
            </div>
          </div>
        </div>
      </CinemaModalShell>

      {showSelfieCapture && (
        <SelfieCaptureModal
          onCancel={() => setShowSelfieCapture(false)}
          onCapture={(imageDataUrl) => {
            setCurrent({
              ...current,
              base: 'selfie',
              customImage: imageDataUrl,
              customId: undefined,
            });
            setShowSelfieCapture(false);
          }}
        />
      )}

      {showCreator && (
        <CustomAvatarCreatorModal
          initialSkinColor={current.skinColor}
          initialBg={current.bg}
          onCancel={() => setShowCreator(false)}
          onSave={(created) => {
            setCustomAvatars(getCustomAvatars());
            setCurrent({
              ...current,
              base: 'custom',
              customImage: created.imageData,
              customId: created.id,
              skinColor: created.skinColor,
            });
            setShowCreator(false);
          }}
        />
      )}
    </>
  );
}

export default AvatarCustomizerModal;
