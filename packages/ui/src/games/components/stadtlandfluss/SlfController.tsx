import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Check,
  Hand,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  EvaluatedAnswer,
  Player,
  StadtLandFlussMove,
  StadtLandFlussState,
} from '@projektbox/shared/types';
import { isValidSlfAnswerDraft, startsWithLetter } from '@projektbox/shared/utils';
import { Avatar } from '../../../components/Avatar';
import deskBackdropUrl from '../../../assets/textures/stadtlandfluss/desk_paper_backdrop.jpg';
import { SlfCategoryPicker } from './SlfCategoryPicker';

interface SlfControllerProps {
  gameState: StadtLandFlussState;
  allPlayers: Player[];
  myPlayer: Player;
  timeLeft: number;
  disabled?: boolean;
  onMove: (move: StadtLandFlussMove) => void;
}

function getReviewStatusMeta(ev?: EvaluatedAnswer) {
  if (!ev || !ev.text) {
    return { label: 'Leer', pointsText: '0', toneClass: 'text-[#64748B]', icon: null };
  }
  if (ev.rejected) {
    return { label: 'Abgelehnt', pointsText: '0', toneClass: 'text-[#DC2626]', icon: Ban };
  }
  if (!ev.valid) {
    return {
      label: ev.reason || 'Ungültig',
      pointsText: '0',
      toneClass: 'text-[#B45309]',
      icon: AlertCircle,
    };
  }
  if (ev.points >= 20) {
    return {
      label: 'Solo',
      pointsText: `+${ev.points}`,
      toneClass: 'text-[#047857]',
      icon: Sparkles,
    };
  }
  if (ev.points === 10) {
    return {
      label: 'Einzig',
      pointsText: `+${ev.points}`,
      toneClass: 'text-[#15803D]',
      icon: Check,
    };
  }
  return {
    label: 'Doppelt',
    pointsText: `+${ev.points}`,
    toneClass: 'text-[#1E3A8A]',
    icon: Users,
  };
}

export function SlfController({
  gameState,
  allPlayers,
  myPlayer,
  timeLeft,
  disabled = false,
  onMove,
}: SlfControllerProps) {
  const myId = myPlayer?.id || '';
  const phase = gameState.phase;
  const categories = gameState.categories ?? [];
  const activePlayers = allPlayers.filter((p) => !p.isTvScreen);
  const isChooser = gameState.categoryChooserId === myId;
  const isSubmitted = gameState.submittedPlayerIds.includes(myId);
  const isReviewReady = gameState.reviewReadyIds.includes(myId);

  const [drafts, setDrafts] = useState<Record<string, string>>(
    () => gameState.answers[myId] ?? {}
  );

  const writingSessionKeyRef = useRef<string>(
    phase === 'writing' ? `${gameState.round}:writing` : ''
  );
  const hasEditedRef = useRef(false);
  const draftTimerRef = useRef<number | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  // Entwürfe NUR beim Eintritt in eine neue (round + phase === 'writing')-Sitzung zurücksetzen
  useEffect(() => {
    if (phase !== 'writing') {
      writingSessionKeyRef.current = '';
      hasEditedRef.current = false;
      return;
    }

    const sessionKey = `${gameState.round}:writing`;
    if (writingSessionKeyRef.current !== sessionKey) {
      writingSessionKeyRef.current = sessionKey;
      hasEditedRef.current = false;
      setDrafts(gameState.answers[myId] ?? {});
    }
  }, [gameState.round, phase, myId, gameState.answers]);

  // Entprellter Live-Sync an den Server für die TV-Fortschrittsbalken
  useEffect(() => {
    if (phase !== 'writing' || isSubmitted || !hasEditedRef.current) return;

    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(() => {
      onMoveRef.current({ type: 'save_draft', answers: drafts });
      draftTimerRef.current = null;
    }, 450);

    return () => {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
    };
  }, [drafts, phase, isSubmitted]);

  const paperStyle = {
    backgroundImage: `linear-gradient(180deg, rgba(250, 246, 238, 0.56) 0%, rgba(244, 237, 224, 0.74) 100%), url(${deskBackdropUrl})`,
  };

  if (phase === 'choosing_categories') {
    return (
      <div
        className="slf-paper-surface relative flex h-full w-full flex-1 min-h-0 flex-col overflow-hidden text-[#1E293B]"
        style={paperStyle}
      >
        <SlfCategoryPicker
          initialCategories={categories}
          chooserName={gameState.categoryChooserName || 'Ein Mitspieler'}
          isChooser={isChooser}
          timeLeft={timeLeft}
          disabled={disabled}
          onConfirm={(cats) => onMove({ type: 'set_categories', categories: cats })}
        />
      </div>
    );
  }

  const validCount = categories.filter((cat) =>
    isValidSlfAnswerDraft(drafts[cat] ?? '', gameState.letter)
  ).length;
  const allFilledValid = categories.length > 0 && validCount === categories.length;
  const canStop = gameState.stopButtonEnabled && allFilledValid && !isSubmitted && !disabled;

  const handleSubmit = (triggerStop: boolean) => {
    if (isSubmitted || disabled) return;
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    onMove({ type: 'submit_round', answers: drafts, triggerStop });
  };

  return (
    <div
      className="slf-paper-surface relative flex h-full w-full flex-1 min-h-0 flex-col justify-between overflow-hidden pt-[max(0.4rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] text-[#1E293B] select-none"
      style={paperStyle}
    >
      <div className="mx-auto flex h-full w-full max-w-4xl min-h-0 flex-1 flex-col justify-between gap-2">
        {/* Offener Header-Streifen (h-10, pl-24 sm:pl-28 für schwebenden MENÜ-Button, ohne eigenen Namen/Pill) */}
        <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-[#1E3A8A]/25 pr-1 pl-24 sm:pl-28">
          <div className="flex h-8 items-center gap-2.5 leading-none">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E3A8A] font-serif text-base font-black leading-none text-amber-100 shadow-sm">
              {gameState.letter || '—'}
            </span>
            <span className="text-xs font-black leading-none tabular-nums text-[#475569] sm:text-sm">
              {gameState.scores[myId] ?? 0} Pkt
            </span>
          </div>

          <div className="flex h-8 items-center gap-3 leading-none">
            <span className="text-xs font-bold leading-none tabular-nums text-[#475569] uppercase">
              R{gameState.round}/{gameState.maxRounds}
            </span>
            <span
              className={`font-serif text-lg font-black leading-none tabular-nums sm:text-xl ${
                timeLeft <= 8 && phase === 'writing' ? 'text-[#DC2626]' : 'text-[#1E3A8A]'
              }`}
            >
              {timeLeft}s
            </span>
          </div>
        </header>

        {phase === 'writing' ? (
          /* Quermodus: Kompaktes 2-Spalten-Raster links + ergonomischer STOPP!/Abgeben-Button rechts in Daumenzone */
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 landscape:grid landscape:grid-cols-[1fr_170px] landscape:items-center landscape:gap-3">
            <div className="flex min-h-0 flex-1 flex-col justify-start gap-2 overflow-y-auto pr-0.5 landscape:grid landscape:flex-none landscape:grid-cols-2 landscape:content-center landscape:gap-x-3 landscape:gap-y-2 landscape:overflow-visible landscape:pr-0">
              {categories.map((cat, idx) => {
                const val = drafts[cat] ?? '';
                const trimmed = val.trim();
                const valid = isValidSlfAnswerDraft(val, gameState.letter);
                const wrongLetter =
                  trimmed.length > 0 && !startsWithLetter(trimmed, gameState.letter);
                const tooShort = trimmed.length > 0 && !wrongLetter && !valid;
                const isLastOddInLandscape =
                  categories.length % 2 === 1 && idx === categories.length - 1;

                return (
                  <label
                    key={cat}
                    className={`flex flex-col justify-end gap-0.5 border-b-2 border-[#1E3A8A]/25 py-1 focus-within:border-[#1E3A8A] ${
                      isLastOddInLandscape ? 'landscape:col-span-2' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-black tracking-wide text-[#1E3A8A] uppercase sm:text-xs">
                        {cat}
                      </span>
                      {valid && (
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-emerald-700"
                          aria-label="Gültig"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                      {wrongLetter && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-black text-[#DC2626]">
                          <AlertCircle className="h-3 w-3" aria-hidden="true" />
                          <span>≠ {gameState.letter}</span>
                        </span>
                      )}
                      {tooShort && (
                        <span className="shrink-0 text-[11px] font-bold text-[#B45309]">
                          min. 2 Zeichen
                        </span>
                      )}
                    </div>

                    <input
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      type="text"
                      disabled={isSubmitted || disabled}
                      value={val}
                      maxLength={40}
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint={idx < categories.length - 1 ? 'next' : 'done'}
                      placeholder={`${gameState.letter}…`}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        hasEditedRef.current = true;
                        setDrafts((prev) => ({ ...prev, [cat]: nextVal }));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const nextInput = inputRefs.current[idx + 1];
                          if (nextInput) {
                            nextInput.focus();
                          } else {
                            e.currentTarget.blur();
                          }
                        }
                      }}
                      className="crystal-input-light slf-input h-8 w-full min-w-0 bg-transparent px-0.5 text-base font-bold text-[#0F172A] placeholder:text-[#64748B] focus:outline-none disabled:opacity-60 landscape:h-7 landscape:text-sm"
                    />
                  </label>
                );
              })}
            </div>

            {/* Dominante rechte Daumenzone im Quermodus / Unten im Hochformat */}
            <div className="flex shrink-0 items-center justify-end landscape:h-full landscape:flex-col landscape:justify-center">
              {canStop ? (
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#7F1D1D] bg-[#DC2626] px-4 py-3 text-base font-black tracking-wide text-white shadow-lg transition active:translate-y-0.5 landscape:h-36 landscape:flex-col"
                >
                  <Hand className="h-6 w-6" aria-hidden="true" />
                  <span>STOPP!</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isSubmitted || disabled}
                  onClick={() => handleSubmit(false)}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#14532D] bg-[#16A34A] px-4 py-3 text-base font-black tracking-wide text-white shadow-lg transition active:translate-y-0.5 disabled:opacity-55 landscape:h-36 landscape:flex-col"
                >
                  {isSubmitted ? (
                    <Check className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <Send className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>{isSubmitted ? 'Abgegeben' : 'Abgeben'}</span>
                  <span className="text-xs font-bold tabular-nums opacity-90">
                    {validCount}/{categories.length}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Auswertung & Einspruch auf Smartphone: Links Kategorie-Listen, Rechts/Unten Bestätigen */
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-2.5 landscape:grid landscape:grid-cols-[1fr_170px] landscape:items-stretch landscape:gap-3">
            <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1">
              {categories.map((cat) => (
                <section key={cat} className="space-y-1.5 border-b border-[#1E3A8A]/20 pb-2.5">
                  <h3 className="text-xs font-black tracking-wider text-[#1E3A8A] uppercase">
                    {cat}
                  </h3>
                  <div className="space-y-1.5">
                    {activePlayers.map((p) => {
                      const ev = gameState.evaluated[cat]?.[p.id];
                      const votes = gameState.rejectVotes[cat]?.[p.id] ?? [];
                      const iVoted = votes.includes(myId);
                      const canVote =
                        phase === 'review' &&
                        p.id !== myId &&
                        isValidSlfAnswerDraft(ev?.text || '', gameState.letter);
                      const statusMeta = getReviewStatusMeta(ev);
                      const StatusIcon = statusMeta.icon;

                      return (
                        <div
                          key={p.id}
                          className="flex min-h-[44px] items-center justify-between gap-2 py-0.5 text-sm"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <Avatar config={p.avatar} size={24} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-1.5">
                                <span className="shrink-0 text-xs font-bold text-[#475569]">
                                  {p.name}:
                                </span>
                                <span
                                  className={`truncate font-bold ${
                                    ev?.rejected
                                      ? 'text-[#DC2626] line-through opacity-80'
                                      : ev?.valid
                                        ? 'text-[#0F172A]'
                                        : 'text-[#64748B]'
                                  }`}
                                >
                                  {ev?.text || '—'}
                                </span>
                              </div>
                              <div
                                className={`inline-flex items-center gap-1 text-[11px] font-bold ${statusMeta.toneClass}`}
                              >
                                {StatusIcon && (
                                  <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                )}
                                <span>{statusMeta.label}</span>
                                <span className="tabular-nums">· {statusMeta.pointsText} Pkt</span>
                              </div>
                            </div>
                          </div>

                          {canVote && (
                            <button
                              type="button"
                              disabled={disabled}
                              aria-pressed={iVoted}
                              onClick={() =>
                                onMove({
                                  type: 'toggle_vote',
                                  targetPlayerId: p.id,
                                  category: cat,
                                })
                              }
                              className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-black transition disabled:opacity-50 ${
                                iVoted
                                  ? 'border-[#DC2626] bg-[#DC2626] text-white shadow-sm'
                                  : 'border-[#DC2626]/40 bg-[#FAF6EE]/80 text-[#B91C1C] hover:bg-[#FEE2E2]/60'
                              }`}
                            >
                              <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>
                                Einspruch{votes.length > 0 ? ` (${votes.length})` : ''}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <div className="flex shrink-0 items-center justify-end landscape:flex-col landscape:justify-center">
              <button
                type="button"
                disabled={disabled || (phase === 'review' && isReviewReady)}
                onClick={() =>
                  onMove({ type: phase === 'review' ? 'review_ready' : 'next_round' })
                }
                className="inline-flex min-h-[50px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl border-b-4 border-[#14532D] bg-[#16A34A] px-4 py-3 text-center text-sm font-black text-white shadow-lg transition active:translate-y-0.5 disabled:opacity-55 sm:text-base landscape:h-36 landscape:flex-col"
              >
                <span>
                  {phase === 'review'
                    ? isReviewReady
                      ? 'Warte auf Team…'
                      : 'Auswertung bestätigen'
                    : gameState.round >= gameState.maxRounds
                      ? 'Endergebnis'
                      : 'Nächste Runde'}
                </span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
