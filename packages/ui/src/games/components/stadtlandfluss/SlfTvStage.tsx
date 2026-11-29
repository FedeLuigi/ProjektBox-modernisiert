import {
  AlertCircle,
  ArrowRight,
  Ban,
  Check,
  Hand,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  EvaluatedAnswer,
  Player,
  StadtLandFlussMove,
  StadtLandFlussState,
} from '@projektbox/shared/types';
import { isValidSlfAnswerDraft } from '@projektbox/shared/utils';
import { Avatar } from '../../../components/Avatar';
import deskBackdropUrl from '../../../assets/textures/stadtlandfluss/desk_paper_backdrop.jpg';
import { SlfCategoryPicker } from './SlfCategoryPicker';
import { SlfLetterReveal } from './SlfLetterReveal';

interface SlfTvStageProps {
  gameState: StadtLandFlussState;
  allPlayers: Player[];
  myPlayer: Player;
  isTvScreen: boolean;
  timeLeft: number;
  disabled?: boolean;
  onMove: (move: StadtLandFlussMove) => void;
}

function getEvaluationBadge(ev?: EvaluatedAnswer) {
  if (!ev || !ev.text) {
    return {
      label: 'Leer',
      pointsText: '0',
      toneClass: 'text-[#64748B]',
      icon: null,
    };
  }
  if (ev.rejected) {
    return {
      label: 'Abgelehnt',
      pointsText: '0',
      toneClass: 'text-[#DC2626]',
      icon: Ban,
    };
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

export function SlfTvStage({
  gameState,
  allPlayers,
  myPlayer,
  isTvScreen,
  timeLeft,
  disabled = false,
  onMove,
}: SlfTvStageProps) {
  const activePlayers = allPlayers.filter((p) => !p.isTvScreen);
  const categories = gameState.categories ?? [];
  const phase = gameState.phase;
  const myId = myPlayer?.id || '';
  const isChooser = !isTvScreen && gameState.categoryChooserId === myId;
  const isReviewReady = gameState.reviewReadyIds.includes(myId);

  const paperStyle = {
    backgroundImage: `linear-gradient(180deg, rgba(250, 246, 238, 0.56) 0%, rgba(244, 237, 224, 0.72) 100%), url(${deskBackdropUrl})`,
  };

  if (phase === 'choosing_categories') {
    return (
      <div
        className="slf-paper-surface relative flex h-full w-full flex-1 min-h-0 flex-col overflow-hidden text-[#1E293B] select-none"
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

  return (
    <div
      className="slf-paper-surface relative flex h-full w-full flex-1 min-h-0 flex-col justify-between overflow-y-auto lg:overflow-hidden px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-5 text-[#1E293B] select-none sm:px-8"
      style={paperStyle}
    >
      <div className="mx-auto flex h-full w-full max-w-[1440px] min-h-0 flex-1 flex-col justify-between gap-4">
        {/* Offener Header-Streifen: pl-24 lg:pl-28 hält linke MENÜ-Zone sauber frei */}
        <header className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-4 border-b-2 border-[#1E3A8A]/20 pb-3 pl-24 lg:pl-28">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E3A8A]/45 bg-[#1E3A8A] font-serif text-2xl font-black leading-none text-amber-100 shadow-sm">
              {gameState.letter || '—'}
            </div>
            <div className="leading-tight">
              <div className="text-xs font-bold tracking-widest text-[#B45309] uppercase">
                Runde {gameState.round} von {gameState.maxRounds}
              </div>
              <h1 className="font-serif text-xl font-black text-[#0F172A] sm:text-2xl">
                {phase === 'writing'
                  ? 'Begriffe suchen'
                  : phase === 'review'
                    ? 'Auswertung & Einspruch'
                    : 'Runden-Ergebnis'}
              </h1>
            </div>
          </div>

          {/* Spieler-Punkteleiste mit Avatar (keine ● Name-Pills) + tabular-nums Timer */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            {activePlayers.map((p) => {
              const totalScore = gameState.scores[p.id] ?? 0;
              const roundDelta = gameState.roundScores[p.id] ?? 0;
              const isSubmitted = gameState.submittedPlayerIds.includes(p.id);
              const isReady = gameState.reviewReadyIds.includes(p.id);
              const showCheck =
                (phase === 'writing' && isSubmitted) || (phase === 'review' && isReady);

              return (
                <div key={p.id} className="flex items-center gap-2.5">
                  <Avatar config={p.avatar} size={34} />
                  <div className="leading-tight">
                    <div className="flex items-center gap-1 text-xs font-bold text-[#0F172A] sm:text-sm">
                      <span className="max-w-[110px] truncate">{p.name}</span>
                      {showCheck && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                          aria-label="Fertig"
                        />
                      )}
                    </div>
                    <div className="text-xs font-black tabular-nums text-[#1E3A8A]">
                      {totalScore} Pkt
                      {phase !== 'writing' && roundDelta > 0 && (
                        <span className="ml-1 text-emerald-700">(+{roundDelta})</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="h-7 w-px bg-[#1E3A8A]/20" aria-hidden="true" />

            <span
              className={`flex h-10 items-center font-serif text-2xl font-black leading-none tabular-nums sm:text-3xl ${
                timeLeft <= 8 && phase === 'writing' ? 'text-[#DC2626]' : 'text-[#1E3A8A]'
              }`}
            >
              {timeLeft}s
            </span>
          </div>
        </header>

        {/* Hauptbereich */}
        {phase === 'writing' ? (
          <div className="grid flex-1 min-h-0 grid-cols-1 items-center gap-8 lg:grid-cols-[440px_1fr] xl:grid-cols-[480px_1fr]">
            {/* Links: Taktiler Tintenstempel-Buchstabe + typografische Kategorie-Übersicht */}
            <div className="flex flex-col items-center justify-center gap-6 text-center">
              <SlfLetterReveal letter={gameState.letter} round={gameState.round} size="lg" />

              <ol className="flex w-full max-w-xl flex-wrap justify-center gap-x-4 gap-y-2.5">
                {categories.map((cat, idx) => (
                  <li
                    key={cat}
                    className="inline-flex items-baseline gap-1.5 border-b-2 border-[#1E3A8A]/30 px-1.5 pb-0.5 text-base font-bold text-[#0F172A] sm:text-lg"
                  >
                    <span className="font-serif text-sm font-black tabular-nums text-[#B45309]">
                      {idx + 1}.
                    </span>
                    <span>{cat}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Rechts: Ruhige Spieler-Fortschrittsbahnen direkt auf dem Papier */}
            <div className="flex flex-col justify-center gap-5">
              {gameState.stoppedByPlayerName && (
                <div className="slf-stop-banner inline-flex w-fit items-center gap-2 border-2 border-[#DC2626] bg-[#FEF2F2]/90 px-4 py-1.5 font-serif text-base font-black tracking-wide text-[#DC2626] uppercase shadow-sm">
                  <Hand className="h-5 w-5" aria-hidden="true" />
                  <span>STOPP durch {gameState.stoppedByPlayerName}!</span>
                </div>
              )}

              <div className="space-y-4">
                {activePlayers.map((p) => {
                  const filled = gameState.filledCounts[p.id] ?? 0;
                  const totalCats = Math.max(1, categories.length);
                  const pct = Math.min(100, Math.round((filled / totalCats) * 100));
                  const done = gameState.submittedPlayerIds.includes(p.id);

                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-4 border-b border-[#1E3A8A]/15 pb-3.5"
                    >
                      <Avatar config={p.avatar} size={42} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-3 text-base font-bold text-[#0F172A] sm:text-lg">
                          <span className="truncate">{p.name}</span>
                          <span
                            className={`inline-flex items-center gap-1.5 shrink-0 tabular-nums ${
                              done ? 'text-emerald-700' : 'text-[#1E3A8A]'
                            }`}
                          >
                            {done ? (
                              <>
                                <Check className="h-4 w-4" aria-hidden="true" />
                                <span>Abgegeben</span>
                              </>
                            ) : (
                              <span>
                                {filled} / {categories.length}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-[#1E3A8A]/12">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              done ? 'bg-emerald-600' : 'bg-[#1E3A8A]'
                            }`}
                            style={{ width: `${done ? 100 : pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Review / Round-Over: Vollbreite Open-Notebook-Auswertungsmatrix auf dem nahtlosen Papier */
          <div className="flex flex-1 min-h-0 flex-col justify-between gap-3">
            {gameState.stoppedByPlayerName && (
              <div className="inline-flex w-fit items-center gap-1.5 text-xs font-black tracking-wider text-[#DC2626] uppercase">
                <Hand className="h-4 w-4" aria-hidden="true" />
                <span>STOPP durch {gameState.stoppedByPlayerName}</span>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-auto px-1 sm:px-2">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b-2 border-[#1E3A8A]/35 text-xs font-black tracking-wider text-[#1E3A8A] uppercase sm:text-sm">
                    <th scope="col" className="py-2.5 pr-4 pl-1">
                      Spieler
                    </th>
                    {categories.map((cat) => (
                      <th key={cat} scope="col" className="px-3 py-2.5">
                        {cat}
                      </th>
                    ))}
                    <th scope="col" className="py-2.5 pr-2 pl-4 text-right">
                      Runde
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activePlayers.map((p) => (
                    <tr key={p.id} className="border-b border-[#1E3A8A]/15 align-top">
                      <th scope="row" className="py-3 pr-4 pl-1 font-bold text-[#0F172A]">
                        <div className="flex items-center gap-2.5">
                          <Avatar config={p.avatar} size={30} />
                          <span className="max-w-[130px] truncate text-sm sm:text-base">
                            {p.name}
                          </span>
                        </div>
                      </th>
                      {categories.map((cat) => {
                        const ev = gameState.evaluated[cat]?.[p.id];
                        const votes = gameState.rejectVotes[cat]?.[p.id] ?? [];
                        const iVoted = votes.includes(myId);
                        const canVote =
                          !isTvScreen &&
                          phase === 'review' &&
                          p.id !== myId &&
                          isValidSlfAnswerDraft(ev?.text || '', gameState.letter);
                        const badge = getEvaluationBadge(ev);
                        const StatusIcon = badge.icon;

                        return (
                          <td key={cat} className="px-3 py-2.5 align-top">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span
                                  className={`text-sm font-bold break-words sm:text-base ${
                                    ev?.rejected
                                      ? 'text-[#DC2626] line-through opacity-80'
                                      : ev?.valid
                                        ? 'text-[#0F172A]'
                                        : 'text-[#64748B]'
                                  }`}
                                >
                                  {ev?.text || '—'}
                                </span>
                                <span
                                  className={`shrink-0 text-xs font-black tabular-nums sm:text-sm ${badge.toneClass}`}
                                >
                                  {badge.pointsText}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${badge.toneClass}`}
                                >
                                  {StatusIcon && (
                                    <StatusIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  )}
                                  <span>{badge.label}</span>
                                </span>

                                {canVote && (
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() =>
                                      onMove({
                                        type: 'toggle_vote',
                                        targetPlayerId: p.id,
                                        category: cat,
                                      })
                                    }
                                    aria-pressed={iVoted}
                                    className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition disabled:opacity-50 ${
                                      iVoted
                                        ? 'border-[#DC2626] bg-[#DC2626] text-white'
                                        : 'border-[#DC2626]/35 bg-transparent text-[#B91C1C] hover:bg-[#DC2626]/10'
                                    }`}
                                  >
                                    <Ban className="h-3 w-3" aria-hidden="true" />
                                    <span>
                                      Einspruch{votes.length > 0 ? ` (${votes.length})` : ''}
                                    </span>
                                  </button>
                                )}

                                {isTvScreen && votes.length > 0 && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#DC2626]">
                                    <Ban className="h-3 w-3" aria-hidden="true" />
                                    <span>
                                      {votes.length} {votes.length === 1 ? 'Veto' : 'Vetos'}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                        );
                      })}
                      <td className="py-3 pr-2 pl-4 text-right font-serif text-lg font-black tabular-nums text-emerald-700 sm:text-xl">
                        +{gameState.roundScores[p.id] ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!isTvScreen ? (
              <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[#1E3A8A]/20 pt-3">
                <span className="text-xs font-bold tabular-nums text-[#475569] sm:text-sm">
                  {phase === 'review'
                    ? `${gameState.reviewReadyIds.length} von ${activePlayers.length} bereit`
                    : `Runde ${gameState.round} von ${gameState.maxRounds} abgeschlossen`}
                </span>
                <button
                  type="button"
                  disabled={disabled || (phase === 'review' && isReviewReady)}
                  onClick={() =>
                    onMove({ type: phase === 'review' ? 'review_ready' : 'next_round' })
                  }
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-b-4 border-[#14532D] bg-[#16A34A] px-7 py-2.5 text-base font-black text-white shadow-lg transition active:translate-y-0.5 disabled:opacity-55"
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
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center justify-end border-t border-[#1E3A8A]/15 pt-2.5 text-sm font-bold tabular-nums text-[#475569]">
                {phase === 'review'
                  ? `Bestätigungen: ${gameState.reviewReadyIds.length} / ${activePlayers.length}`
                  : 'Nächste Runde wird vorbereitet…'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
