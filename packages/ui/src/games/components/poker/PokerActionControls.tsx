import type { CSSProperties } from 'react';
import { Check, Flame, X } from 'lucide-react';
import type { PokerPhase, PokerShowdownPlayerResult } from '@projektbox/shared/types';
import { OpenButton } from '../../../components/OpenSubpageUI';
import { formatEuro, formatSignedEuro } from './PokerCard';

interface PokerActionControlsProps {
  phase: PokerPhase;
  handNumber: number;
  maxHands: number;
  smallBlind: number;
  bigBlind: number;
  pot: number;
  currentBet: number;
  isMyTurn: boolean;
  canRaise: boolean;
  toCall: number;
  myBalance: number;
  maxStreetBet: number;
  minRaiseTarget: number;
  effectiveRaiseTarget: number;
  currentTurnName: string;
  myShowdownRes?: PokerShowdownPlayerResult;
  isNextReady: boolean;
  nextReadyCount: number;
  eligibleNextCount: number;
  onChangeRaiseTarget: (target: number) => void;
  onAction: (action: 'fold' | 'check' | 'call' | 'raise' | 'all_in', targetBet?: number) => void;
  onNextRound: () => void;
  disabled?: boolean;
}

export function PokerActionControls({
  phase,
  handNumber,
  maxHands,
  smallBlind,
  bigBlind,
  pot,
  currentBet,
  isMyTurn,
  canRaise,
  toCall,
  myBalance,
  maxStreetBet,
  minRaiseTarget,
  effectiveRaiseTarget,
  currentTurnName,
  myShowdownRes,
  isNextReady,
  nextReadyCount,
  eligibleNextCount,
  onChangeRaiseTarget,
  onAction,
  onNextRound,
  disabled,
}: PokerActionControlsProps) {
  const calcPotTarget = (fraction: number) => {
    const potBase = Math.max(bigBlind, pot + toCall);
    const raw = currentBet + Math.round((potBase * fraction) / smallBlind) * smallBlind;
    return Math.min(maxStreetBet, Math.max(minRaiseTarget, raw));
  };

  const sliderStep =
    maxStreetBet - minRaiseTarget < Math.max(5, smallBlind) ? 1 : Math.max(5, smallBlind);

  const sliderCssVars = {
    '--attr-min': minRaiseTarget,
    '--attr-max': Math.max(minRaiseTarget + 1, maxStreetBet),
    '--control-value': effectiveRaiseTarget,
  } as CSSProperties;

  const nextButtonLabel = isNextReady
    ? `WARTE (${nextReadyCount}/${eligibleNextCount})...`
    : handNumber >= maxHands
      ? 'ERGEBNIS ZEIGEN'
      : 'NÄCHSTE HAND';

  return (
    <div className="flex shrink-0 flex-col justify-end gap-2 border-t border-[#D4AF37]/25 pt-2 landscape:justify-center landscape:border-t-0 landscape:border-l landscape:pt-0 landscape:pl-3 lg:border-t-0 lg:border-l lg:border-[#D4AF37]/25 lg:pt-0 lg:pl-5">
      {/* Call Requirement & Turn Strip */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span
          className={`text-xs font-black tracking-wider uppercase ${
            isMyTurn
              ? 'text-emerald-300'
              : phase === 'showdown'
                ? 'text-[#FDE047]'
                : 'text-amber-100/70'
          }`}
        >
          {phase === 'showdown'
            ? myShowdownRes?.isWinner
              ? 'HAND GEWONNEN!'
              : 'SHOWDOWN'
            : isMyTurn
              ? 'DEIN ZUG'
              : `WARTE AUF ${currentTurnName}`}
        </span>

        {phase !== 'showdown' && (
          <span
            className={`rounded-lg border px-2.5 py-1 text-xs font-black tracking-wide tabular-nums uppercase ${
              toCall > 0
                ? 'border-amber-300/60 bg-amber-500/20 text-[#FEF08A]'
                : 'border-emerald-300/35 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {toCall > 0 ? `DU MUSST: ${formatEuro(toCall)}` : 'CHECK MÖGLICH'}
          </span>
        )}
      </div>

      {phase === 'showdown' ? (
        <div className="flex flex-col gap-2.5">
          {myShowdownRes && (
            <div className="flex items-center justify-between rounded-2xl border border-[#D4AF37]/40 bg-black/35 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-amber-100/80 uppercase">
                  {myShowdownRes.handName}
                </div>
                <div className="text-[11px] text-amber-100/60">
                  Neuer Kontostand: {formatEuro(myBalance)}
                </div>
              </div>
              <span
                className={`font-casino shrink-0 text-xl font-black tabular-nums ${
                  myShowdownRes.netProfit > 0
                    ? 'text-emerald-300'
                    : myShowdownRes.netProfit < 0
                      ? 'text-rose-300'
                      : 'text-amber-100'
                }`}
              >
                {formatSignedEuro(myShowdownRes.netProfit)}
              </span>
            </div>
          )}

          <OpenButton
            size="lg"
            variant="primary"
            fullWidth
            disabled={isNextReady || Boolean(disabled)}
            onClick={onNextRound}
            className="min-h-[52px]"
          >
            <span>{nextButtonLabel}</span>
          </OpenButton>
        </div>
      ) : isMyTurn ? (
        <div className="flex flex-col gap-2">
          {/* Raise Sizing Presets + Slider */}
          {canRaise && (
            <div className="flex flex-col gap-1.5 rounded-2xl border border-[#D4AF37]/30 bg-black/30 px-2.5 py-2">
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'MIN', target: minRaiseTarget },
                  { label: '1/2 POT', target: calcPotTarget(0.5) },
                  { label: 'POT', target: calcPotTarget(1) },
                  { label: 'MAX', target: maxStreetBet },
                ].map((preset) => {
                  const isSelected = effectiveRaiseTarget === preset.target;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onChangeRaiseTarget(preset.target)}
                      className={`min-h-[44px] rounded-xl border px-1.5 text-[11px] font-black tracking-wide uppercase transition-colors active:scale-[0.97] cursor-pointer ${
                        isSelected
                          ? 'border-[#FDE047] bg-amber-500/30 text-[#FEF08A]'
                          : 'border-white/15 bg-white/[0.06] text-amber-100 hover:bg-white/12'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {maxStreetBet > minRaiseTarget && (
                <div className="flex items-center gap-2.5 px-1">
                  <input
                    type="range"
                    min={minRaiseTarget}
                    max={maxStreetBet}
                    step={sliderStep}
                    value={effectiveRaiseTarget}
                    onChange={(e) => onChangeRaiseTarget(Number(e.target.value))}
                    aria-label="Einsatzhöhe wählen"
                    aria-valuetext={`${effectiveRaiseTarget} Euro`}
                    style={sliderCssVars}
                    className="poker-raise-slider flex-1 min-w-0"
                  />
                  <span className="font-casino shrink-0 min-w-[64px] text-right text-sm font-black tabular-nums text-[#FEF08A]">
                    {formatEuro(effectiveRaiseTarget)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Primary Ergonomic Action Buttons (>= 48px height) */}
          <div className="grid grid-cols-2 gap-2">
            <OpenButton
              size="lg"
              variant="rose"
              disabled={Boolean(disabled)}
              onClick={() => onAction('fold')}
              className="min-h-[48px] px-3 text-xs sm:text-sm"
            >
              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>FOLD</span>
            </OpenButton>

            {toCall === 0 ? (
              <OpenButton
                size="lg"
                variant="secondary"
                disabled={Boolean(disabled)}
                onClick={() => onAction('check')}
                className="min-h-[48px] px-3 text-xs sm:text-sm"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>CHECK</span>
              </OpenButton>
            ) : (
              <OpenButton
                size="lg"
                variant="indigo"
                disabled={Boolean(disabled)}
                onClick={() => onAction('call')}
                className="min-h-[48px] px-2.5 text-xs sm:text-sm"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate tabular-nums">
                  {myBalance <= toCall
                    ? `ALL-IN ${formatEuro(myBalance)}`
                    : `CALL ${formatEuro(toCall)}`}
                </span>
              </OpenButton>
            )}

            {canRaise && (
              <OpenButton
                size="lg"
                variant="primary"
                disabled={Boolean(disabled)}
                onClick={() => onAction('raise', effectiveRaiseTarget)}
                className="min-h-[48px] px-2 text-[11px] sm:text-xs tracking-normal"
              >
                <span className="truncate tabular-nums">
                  {currentBet === 0 ? 'SETZEN' : 'ERHÖHEN AUF'}{' '}
                  {formatEuro(effectiveRaiseTarget)}
                </span>
              </OpenButton>
            )}

            {(canRaise || myBalance > toCall) && (
              <OpenButton
                size="lg"
                variant="amber"
                disabled={Boolean(disabled) || myBalance <= 0}
                onClick={() => onAction('all_in')}
                className={`min-h-[48px] px-2 text-[11px] sm:text-xs tracking-normal ${
                  !canRaise ? 'col-span-2' : ''
                }`}
              >
                <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate tabular-nums">
                  ALL-IN ({formatEuro(maxStreetBet)})
                </span>
              </OpenButton>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-2xl border border-[#D4AF37]/25 bg-black/30 px-4 py-3.5 text-xs font-bold tracking-wider text-amber-100/80 uppercase">
          <span>{currentTurnName} überlegt...</span>
          <span className="font-casino text-sm font-black tabular-nums text-[#FDE68A]">
            {formatEuro(myBalance)}
          </span>
        </div>
      )}
    </div>
  );
}
