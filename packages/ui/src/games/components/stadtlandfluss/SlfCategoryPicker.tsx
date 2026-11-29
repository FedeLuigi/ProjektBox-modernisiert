import { useCallback, useEffect, useRef, useState } from 'react';
import { GripVertical, Plus, Sparkles, X } from 'lucide-react';
import {
  normalizeSlfCategories,
  normalizeSlfComparisonKey,
  SLF_CUSTOM_CATEGORY_SUGGESTIONS,
  SLF_MAX_CUSTOM_CATEGORIES,
  SLF_MIN_CUSTOM_CATEGORIES,
} from '@projektbox/shared/utils';
import { triggerHapticFeedback } from '../../../utils/soundEffects';

interface SlfCategoryPickerProps {
  initialCategories: string[];
  chooserName: string;
  isChooser: boolean;
  timeLeft: number;
  disabled?: boolean;
  onConfirm: (categories: string[]) => void;
}

interface ActiveDrag {
  source: 'suggestion' | 'slot';
  category: string;
  slotIndex?: number;
  pointerId: number;
  x: number;
  y: number;
  overSlots: boolean;
  targetSlotIndex: number | null;
}

interface PendingDrag {
  source: 'suggestion' | 'slot';
  category: string;
  slotIndex?: number;
  pointerId: number;
  startX: number;
  startY: number;
  fromGripOrMouse: boolean;
  holdTimer: number | null;
}

const ALL_SUGGESTIONS = SLF_CUSTOM_CATEGORY_SUGGESTIONS.flat();
const SLOT_INDICES = Array.from({ length: SLF_MAX_CUSTOM_CATEGORIES }, (_, i) => i);

export function SlfCategoryPicker({
  initialCategories,
  chooserName,
  isChooser,
  timeLeft,
  disabled = false,
  onConfirm,
}: SlfCategoryPickerProps) {
  const [selected, setSelected] = useState<string[]>(() =>
    normalizeSlfCategories(initialCategories)
  );
  const [customInput, setCustomInput] = useState('');
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);

  const slotsZoneRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<PendingDrag | null>(null);
  const activeDragRef = useRef<ActiveDrag | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const setActiveDragSynced = useCallback((next: ActiveDrag | null) => {
    activeDragRef.current = next;
    setActiveDrag(next);
  }, []);

  const markSuppressClick = useCallback(() => {
    suppressClickRef.current = true;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 140);
  }, []);

  const addCategory = useCallback(
    (cat: string, insertAt?: number | null) => {
      if (!isChooser) return;
      const trimmed = cat.trim().replace(/\s+/g, ' ').slice(0, 28);
      if (trimmed.length < 2) return;
      const key = normalizeSlfComparisonKey(trimmed);
      if (!key) return;

      setSelected((prev) => {
        if (prev.length >= SLF_MAX_CUSTOM_CATEGORIES) return prev;
        if (prev.some((c) => normalizeSlfComparisonKey(c) === key)) return prev;
        if (typeof insertAt === 'number' && insertAt >= 0 && insertAt <= prev.length) {
          const next = [...prev];
          next.splice(insertAt, 0, trimmed);
          return next;
        }
        return [...prev, trimmed];
      });
      triggerHapticFeedback(8);
    },
    [isChooser]
  );

  const removeCategory = useCallback(
    (idx: number) => {
      if (!isChooser) return;
      setSelected((prev) => prev.filter((_, i) => i !== idx));
      triggerHapticFeedback(8);
    },
    [isChooser]
  );

  const reorderCategory = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (!isChooser || fromIdx === toIdx) return;
      setSelected((prev) => {
        if (fromIdx < 0 || fromIdx >= prev.length) return prev;
        const clampedTo = Math.max(0, Math.min(prev.length - 1, toIdx));
        if (fromIdx === clampedTo) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(clampedTo, 0, moved);
        return next;
      });
      triggerHapticFeedback(8);
    },
    [isChooser]
  );

  const hitTestSlotsZone = useCallback((clientX: number, clientY: number) => {
    const zone = slotsZoneRef.current;
    let overSlots = false;
    if (zone) {
      const rect = zone.getBoundingClientRect();
      const pad = 20;
      overSlots =
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad;
    }

    let targetSlotIndex: number | null = null;
    if (overSlots && typeof document !== 'undefined') {
      const el = document.elementFromPoint(clientX, clientY);
      const slotEl = el?.closest<HTMLElement>('[data-slf-slot-idx]');
      if (slotEl?.dataset.slfSlotIdx !== undefined) {
        const parsed = Number(slotEl.dataset.slfSlotIdx);
        if (Number.isFinite(parsed)) {
          targetSlotIndex = parsed;
        }
      }
    }

    return { overSlots, targetSlotIndex };
  }, []);

  const cancelDrag = useCallback(() => {
    if (pendingRef.current?.holdTimer !== null && pendingRef.current?.holdTimer !== undefined) {
      window.clearTimeout(pendingRef.current.holdTimer);
    }
    pendingRef.current = null;
    setActiveDragSynced(null);
  }, [setActiveDragSynced]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const active = activeDragRef.current;
      if (active && e.pointerId === active.pointerId) {
        const { overSlots, targetSlotIndex } = hitTestSlotsZone(e.clientX, e.clientY);
        setActiveDragSynced({
          ...active,
          x: e.clientX,
          y: e.clientY,
          overSlots,
          targetSlotIndex,
        });
        return;
      }

      const pending = pendingRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      const dx = e.clientX - pending.startX;
      const dy = e.clientY - pending.startY;
      const dist = Math.hypot(dx, dy);

      if (!pending.fromGripOrMouse) {
        // Auf Touch-Körpern: vertikales Wischen soll Scrollen nicht blockieren
        if (dist > 10) {
          if (pending.holdTimer !== null) {
            window.clearTimeout(pending.holdTimer);
          }
          pendingRef.current = null;
        }
        return;
      }

      if (dist > 7) {
        if (pending.holdTimer !== null) {
          window.clearTimeout(pending.holdTimer);
        }
        pendingRef.current = null;
        const { overSlots, targetSlotIndex } = hitTestSlotsZone(e.clientX, e.clientY);
        triggerHapticFeedback(10);
        setActiveDragSynced({
          source: pending.source,
          category: pending.category,
          slotIndex: pending.slotIndex,
          pointerId: pending.pointerId,
          x: e.clientX,
          y: e.clientY,
          overSlots,
          targetSlotIndex,
        });
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (pending && e.pointerId === pending.pointerId) {
        if (pending.holdTimer !== null) {
          window.clearTimeout(pending.holdTimer);
        }
        pendingRef.current = null;
      }

      const active = activeDragRef.current;
      if (!active || e.pointerId !== active.pointerId) return;

      const { overSlots, targetSlotIndex } = hitTestSlotsZone(e.clientX, e.clientY);
      setActiveDragSynced(null);
      markSuppressClick();

      if (active.source === 'suggestion') {
        if (overSlots) {
          addCategory(active.category, targetSlotIndex);
        }
      } else if (active.source === 'slot' && typeof active.slotIndex === 'number') {
        if (!overSlots) {
          removeCategory(active.slotIndex);
        } else if (targetSlotIndex !== null) {
          reorderCategory(active.slotIndex, targetSlotIndex);
        }
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      if (
        pendingRef.current?.pointerId === e.pointerId ||
        activeDragRef.current?.pointerId === e.pointerId
      ) {
        cancelDrag();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (activeDragRef.current || pendingRef.current)) {
        cancelDrag();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
      if (pendingRef.current?.holdTimer !== null && pendingRef.current?.holdTimer !== undefined) {
        window.clearTimeout(pendingRef.current.holdTimer);
      }
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, [
    addCategory,
    cancelDrag,
    hitTestSlotsZone,
    markSuppressClick,
    removeCategory,
    reorderCategory,
    setActiveDragSynced,
  ]);

  const startPendingDrag = (
    e: React.PointerEvent,
    source: 'suggestion' | 'slot',
    category: string,
    slotIndex?: number
  ) => {
    if (!isChooser) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const targetEl = e.target instanceof Element ? e.target : null;
    const isGrip = Boolean(targetEl?.closest('[data-slf-grip="true"]'));
    const fromGripOrMouse = source === 'slot' || e.pointerType !== 'touch' || isGrip;

    if (pendingRef.current?.holdTimer !== null && pendingRef.current?.holdTimer !== undefined) {
      window.clearTimeout(pendingRef.current.holdTimer);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const pointerId = e.pointerId;

    let holdTimer: number | null = null;
    if (!fromGripOrMouse) {
      holdTimer = window.setTimeout(() => {
        const cur = pendingRef.current;
        if (!cur || cur.pointerId !== pointerId) return;
        pendingRef.current = null;
        const { overSlots, targetSlotIndex } = hitTestSlotsZone(cur.startX, cur.startY);
        triggerHapticFeedback(12);
        setActiveDragSynced({
          source: cur.source,
          category: cur.category,
          slotIndex: cur.slotIndex,
          pointerId: cur.pointerId,
          x: cur.startX,
          y: cur.startY,
          overSlots,
          targetSlotIndex,
        });
      }, 160);
    }

    pendingRef.current = {
      source,
      category,
      slotIndex,
      pointerId,
      startX,
      startY,
      fromGripOrMouse,
      holdTimer,
    };
  };

  const handleAddCustom = () => {
    addCategory(customInput);
    setCustomInput('');
  };

  const canStart = selected.length >= SLF_MIN_CUSTOM_CATEGORIES && !disabled;
  const isDraggingFromSuggestion = activeDrag?.source === 'suggestion';
  const isDraggingFromSlotOutside = activeDrag?.source === 'slot' && !activeDrag.overSlots;

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl min-h-0 flex-1 flex-col justify-between gap-2.5 pt-[max(0.45rem,env(safe-area-inset-top))] pr-[max(0.85rem,env(safe-area-inset-right))] pb-[max(0.6rem,env(safe-area-inset-bottom))] pl-[max(0.85rem,env(safe-area-inset-left))] text-[#1E293B] select-none sm:px-8 sm:pt-3 sm:pb-5">
      {/* Kompakter Header exakt auf der schwebenden MENÜ-Achse (pl-24 sm:pl-28) */}
      <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[#1E3A8A]/25 pr-1 pl-24 sm:pl-28">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <span className="hidden text-[11px] font-bold tracking-widest text-[#B45309] uppercase sm:inline">
            Kategorienwahl
          </span>
          <h2 className="truncate font-serif text-lg font-black leading-none text-[#0F172A] sm:text-2xl">
            {isChooser ? 'Kategorien wählen' : `${chooserName} wählt…`}
          </h2>
        </div>

        <div className="flex h-8 shrink-0 items-center gap-3 leading-none">
          <span className="text-xs font-bold tabular-nums text-[#475569]">
            {selected.length}/{SLF_MAX_CUSTOM_CATEGORIES}
          </span>
          <span
            className={`font-serif text-xl font-black leading-none tabular-nums ${
              timeLeft <= 8 ? 'text-[#DC2626]' : 'text-[#1E3A8A]'
            }`}
          >
            {timeLeft}s
          </span>
        </div>
      </header>

      {isChooser ? (
        <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 landscape:grid landscape:grid-cols-[1fr_1fr] landscape:items-stretch landscape:gap-4">
          {/* LINKE SPALTE IM QUERFORMAT (OBEN IM HOCHFORMAT): Aktive 3-5 Slots + Eigene Kategorie */}
          <div className="flex shrink-0 flex-col justify-between gap-2.5 landscape:min-h-0 landscape:overflow-y-auto landscape:pr-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#475569] uppercase">
                <span>
                  Aktiv ({selected.length}/{SLF_MAX_CUSTOM_CATEGORIES})
                </span>
                <span>Mind. {SLF_MIN_CUSTOM_CATEGORIES} · Tippen oder ziehen</span>
              </div>

              <div
                ref={slotsZoneRef}
                data-slf-dropzone="slots"
                className={`slf-dropzone flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-dashed p-2 ${
                  isDraggingFromSuggestion && activeDrag?.overSlots
                    ? 'slf-dropzone--over'
                    : isDraggingFromSlotOutside
                      ? 'slf-dropzone--remove'
                      : 'border-[#1E3A8A]/25 bg-transparent'
                }`}
              >
                {SLOT_INDICES.map((slotIdx) => {
                  const cat = selected[slotIdx];
                  const isBeingDragged =
                    activeDrag?.source === 'slot' && activeDrag.slotIndex === slotIdx;
                  const isDropTarget =
                    activeDrag?.overSlots && activeDrag.targetSlotIndex === slotIdx;

                  if (cat) {
                    return (
                      <button
                        key={`${cat}-${slotIdx}`}
                        type="button"
                        data-slf-slot-idx={slotIdx}
                        onPointerDown={(e) => startPendingDrag(e, 'slot', cat, slotIdx)}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          removeCategory(slotIdx);
                        }}
                        aria-label={`Kategorie ${cat} entfernen`}
                        className={`slf-drag-handle inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold shadow-sm transition sm:min-h-[40px] sm:text-sm ${
                          isBeingDragged
                            ? 'opacity-35 border-[#1E3A8A] bg-[#1E3A8A] text-white'
                            : isDropTarget
                              ? 'border-[#B45309] bg-[#B45309] text-white ring-2 ring-[#FBBF24]'
                              : 'border-[#1E3A8A]/40 bg-[#1E3A8A] text-white hover:bg-[#1E40AF]'
                        }`}
                      >
                        <GripVertical className="h-3.5 w-3.5 opacity-65" aria-hidden="true" />
                        <span>{cat}</span>
                        <X className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
                      </button>
                    );
                  }

                  const isRequired = slotIdx < SLF_MIN_CUSTOM_CATEGORIES;
                  const highlightEmpty =
                    isDraggingFromSuggestion &&
                    activeDrag?.overSlots &&
                    (isDropTarget || slotIdx === selected.length);

                  return (
                    <span
                      key={`empty-${slotIdx}`}
                      data-slf-slot-idx={slotIdx}
                      className={`inline-flex min-h-[38px] items-center rounded-full border border-dashed px-3 py-1 text-xs font-semibold sm:min-h-[40px] ${
                        highlightEmpty
                          ? 'border-[#B45309] bg-[#FEF3C7]/75 text-[#92400E]'
                          : isRequired
                            ? 'border-[#1E3A8A]/35 text-[#475569]'
                            : 'border-[#1E3A8A]/20 text-[#64748B]'
                      }`}
                    >
                      {isRequired ? `Pflicht ${slotIdx + 1}` : `Optional ${slotIdx + 1}`}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Eigene Kategorie eintippen */}
            <div className="flex items-end gap-2 border-b-2 border-[#1E3A8A]/30 pb-1 focus-within:border-[#1E3A8A]">
              <input
                type="text"
                value={customInput}
                maxLength={26}
                placeholder="Eigene Kategorie eintippen…"
                aria-label="Eigene Kategorie eintippen"
                onChange={(e) => setCustomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                className="crystal-input-light slf-input min-h-[42px] min-w-0 flex-1 bg-transparent px-1 py-1 text-sm font-bold text-[#0F172A] placeholder:text-[#64748B] focus:outline-none sm:text-base"
              />
              <button
                type="button"
                onClick={handleAddCustom}
                disabled={
                  customInput.trim().length < 2 || selected.length >= SLF_MAX_CUSTOM_CATEGORIES
                }
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-[#B45309] px-3.5 py-2 text-xs font-black tracking-wide text-white uppercase shadow transition hover:bg-[#92400E] disabled:opacity-40 sm:text-sm"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Dazu</span>
              </button>
            </div>
          </div>

          {/* RECHTE SPALTE IM QUERFORMAT (MITTE/UNTEN IM HOCHFORMAT): Vorschläge + Runde starten in Daumenzone */}
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5">
            <div className="flex flex-1 min-h-0 flex-col gap-1">
              <div className="text-[11px] font-bold tracking-wider text-[#475569] uppercase">
                Vorschläge
              </div>
              <div className="flex flex-1 min-h-0 flex-wrap content-start gap-1.5 overflow-y-auto py-0.5 pr-1">
                {ALL_SUGGESTIONS.map((sug) => {
                  const already = selected.some(
                    (c) => normalizeSlfComparisonKey(c) === normalizeSlfComparisonKey(sug)
                  );
                  const isFull = selected.length >= SLF_MAX_CUSTOM_CATEGORIES;
                  const isBeingDragged =
                    activeDrag?.source === 'suggestion' && activeDrag.category === sug;

                  return (
                    <button
                      key={sug}
                      type="button"
                      disabled={already || isFull}
                      onPointerDown={(e) => {
                        if (already || isFull) return;
                        startPendingDrag(e, 'suggestion', sug);
                      }}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        addCategory(sug);
                      }}
                      className={`slf-chip-no-select inline-flex min-h-[38px] items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition sm:min-h-[40px] ${
                        already
                          ? 'border-emerald-700/35 bg-emerald-600/15 text-emerald-900'
                          : isBeingDragged
                            ? 'opacity-40 border-[#1E3A8A]/40 bg-[#FAF6EE] text-[#1E3A8A]'
                            : 'border-[#1E3A8A]/25 bg-[#FAF6EE]/80 text-[#1E293B] hover:border-[#1E3A8A]/55 hover:bg-white disabled:opacity-45'
                      }`}
                    >
                      {!already && !isFull && (
                        <span
                          data-slf-grip="true"
                          className="slf-drag-handle inline-flex items-center text-[#1E3A8A]/65"
                          aria-hidden="true"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span>{sug}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={!canStart}
              onClick={() => onConfirm(selected)}
              className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl border-b-4 border-[#14532D] bg-[#16A34A] px-5 py-2.5 text-base font-black tracking-wide text-white shadow-lg transition active:translate-y-0.5 disabled:opacity-45 sm:text-lg"
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <span>Runde starten</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-5 text-center">
          <div className="font-serif text-xl font-black text-[#0F172A] sm:text-2xl">
            {chooserName} stellt die Kategorien zusammen…
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {normalizeSlfCategories(initialCategories).map((cat) => (
              <span
                key={cat}
                className="border-b-2 border-[#1E3A8A]/35 px-2.5 py-1 text-sm font-bold text-[#1E3A8A] sm:text-base"
              >
                {cat}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Schwebender Drag-Ghost */}
      {activeDrag && (
        <div
          aria-hidden="true"
          className={`slf-drag-ghost inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-black ${
            activeDrag.source === 'slot' && !activeDrag.overSlots
              ? 'border-[#DC2626] bg-[#DC2626] text-white'
              : 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
          }`}
          style={{ left: activeDrag.x, top: activeDrag.y }}
        >
          <span>{activeDrag.category}</span>
          {activeDrag.source === 'slot' && !activeDrag.overSlots && (
            <X className="h-4 w-4" />
          )}
        </div>
      )}
    </div>
  );
}
