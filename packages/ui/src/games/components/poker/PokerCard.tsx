import { useId } from 'react';
import type { PokerCard as PokerCardType, TexasHoldemState } from '@projektbox/shared/types';
import { formatRankLabel, getSuitSymbol } from '@projektbox/shared/utils';

export function formatEuro(amount: number): string {
  return `${Math.round(amount).toLocaleString('de-DE')} €`;
}

export function formatSignedEuro(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded).toLocaleString('de-DE');
  if (rounded > 0) return `+${abs} €`;
  if (rounded < 0) return `-${abs} €`;
  return '0 €';
}

export interface PokerPotSlice {
  label: string;
  amount: number;
  eligibleIds: string[];
}

/**
 * Berechnet Haupt-Pot und eventuelle Side-Pots aus den laufenden Hand-Beiträgen
 * exakt analog zur serverseitigen Side-Pot-Verteilung.
 */
export function computePokerPots(state: TexasHoldemState): PokerPotSlice[] {
  const contributions = state.handContributions || {};
  const foldedSet = new Set(state.foldedIds || []);
  const aliveIds = (state.activeHandIds || []).filter((id) => !foldedSet.has(id));

  const positiveLevels = Array.from(
    new Set(Object.values(contributions).filter((v) => typeof v === 'number' && v > 0))
  ).sort((a, b) => a - b);

  if (positiveLevels.length === 0) {
    return state.pot > 0
      ? [{ label: 'Hauptpot', amount: state.pot, eligibleIds: aliveIds }]
      : [];
  }

  const merged: Array<{ amount: number; eligibleIds: string[] }> = [];
  let prevLevel = 0;

  for (const level of positiveLevels) {
    let slicePot = 0;
    for (const pid of Object.keys(contributions)) {
      const contrib = contributions[pid] || 0;
      if (contrib > prevLevel) {
        slicePot += Math.min(contrib, level) - prevLevel;
      }
    }

    if (slicePot > 0) {
      const eligible = aliveIds.filter((id) => (contributions[id] || 0) >= level);
      const key = eligible.join(',');
      const last = merged[merged.length - 1];
      if (last && last.eligibleIds.join(',') === key) {
        last.amount += slicePot;
      } else {
        merged.push({ amount: slicePot, eligibleIds: eligible });
      }
    }
    prevLevel = level;
  }

  const distributed = merged.reduce((sum, p) => sum + p.amount, 0);
  if (distributed < state.pot && merged.length > 0) {
    merged[0].amount += state.pot - distributed;
  }

  return merged.map((slice, idx) => ({
    label: idx === 0 ? 'Hauptpot' : `Side-Pot ${idx}`,
    amount: slice.amount,
    eligibleIds: slice.eligibleIds,
  }));
}

export type PokerCardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const CARD_SIZE_CLASSES: Record<PokerCardSize, string> = {
  xs: 'h-9 w-6.5 rounded-[5px] text-[9px] p-[2px]',
  sm: 'h-12 w-8.5 rounded-md text-[10px] p-[3px]',
  md: 'h-16 w-11.5 sm:h-18 sm:w-13 rounded-lg text-xs sm:text-sm p-1',
  lg: 'h-19 w-13.5 sm:h-22 sm:w-15.5 rounded-xl text-sm sm:text-base p-1.5',
  xl: 'h-20 w-14 md:h-24 md:w-17 xl:h-28 xl:w-20 rounded-xl text-sm md:text-lg xl:text-xl p-1.5 md:p-2',
};

const SLOT_SIZE_CLASSES: Record<PokerCardSize, string> = {
  xs: 'h-9 w-6.5 rounded-[5px]',
  sm: 'h-12 w-8.5 rounded-md',
  md: 'h-16 w-11.5 sm:h-18 sm:w-13 rounded-lg',
  lg: 'h-19 w-13.5 sm:h-22 sm:w-15.5 rounded-xl',
  xl: 'h-20 w-14 md:h-24 md:w-17 xl:h-28 xl:w-20 rounded-xl',
};

interface PokerPlayingCardProps {
  card?: PokerCardType;
  faceDown?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  animateDeal?: boolean;
  size?: PokerCardSize;
  className?: string;
}

export function PokerPlayingCard({
  card,
  faceDown = false,
  highlighted = false,
  dimmed = false,
  animateDeal = false,
  size = 'md',
  className = '',
}: PokerPlayingCardProps) {
  const uid = useId().replace(/:/g, '');
  const backBgId = `pokerBackBg-${uid}`;
  const backLatticeId = `pokerBackLattice-${uid}`;
  const sizeClass = CARD_SIZE_CLASSES[size];

  if (faceDown || !card) {
    return (
      <div
        aria-label="Verdeckte Spielkarte"
        className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[#D4AF37]/65 bg-[#3A0D16] shadow-[0_8px_18px_rgba(0,0,0,0.55)] select-none ${sizeClass} ${
          dimmed ? 'opacity-40' : ''
        } ${animateDeal ? 'poker-card-enter' : ''} ${className}`}
      >
        <svg
          viewBox="0 0 60 84"
          className="h-full w-full"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={backBgId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6D1426" />
              <stop offset="50%" stopColor="#3B0914" />
              <stop offset="100%" stopColor="#1F040A" />
            </linearGradient>
            <pattern
              id={backLatticeId}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 4 0 L 8 4 L 4 8 L 0 4 Z"
                fill="none"
                stroke="#FBBF24"
                strokeOpacity="0.28"
                strokeWidth="0.65"
              />
            </pattern>
          </defs>
          <rect width="60" height="84" rx="4" fill={`url(#${backBgId})`} />
          <rect
            x="4"
            y="4"
            width="52"
            height="76"
            rx="2.5"
            fill={`url(#${backLatticeId})`}
            stroke="#FBBF24"
            strokeOpacity="0.55"
            strokeWidth="1"
          />
          <rect
            x="7"
            y="7"
            width="46"
            height="70"
            rx="1.5"
            fill="none"
            stroke="#FEF08A"
            strokeOpacity="0.25"
            strokeWidth="0.6"
          />
          <circle
            cx="30"
            cy="42"
            r="10.5"
            fill="#2B060E"
            stroke="#FBBF24"
            strokeOpacity="0.7"
            strokeWidth="1"
          />
          <path
            d="M30 34.5 L35.5 42 L30 49.5 L24.5 42 Z"
            fill="#FBBF24"
            fillOpacity="0.82"
          />
        </svg>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const suitSym = getSuitSymbol(card.suit);
  const rankLabel = formatRankLabel(card.rank);
  const isCourtOrAce = card.rank >= 11;

  return (
    <div
      aria-label={`${rankLabel} ${suitSym}`}
      className={`poker-card-surface relative flex shrink-0 flex-col justify-between overflow-hidden border font-bold select-none transition-transform duration-200 ${sizeClass} ${
        isRed ? 'text-[#B91C1C]' : 'text-[#0F172A]'
      } ${
        highlighted ? 'poker-card-highlight z-10' : 'border-[#E7DFC8]'
      } ${dimmed ? 'opacity-40 grayscale-[35%]' : ''} ${
        animateDeal ? 'poker-card-enter' : ''
      } ${className}`}
    >
      {/* Inner delicate frame for court & ace cards */}
      {isCourtOrAce && size !== 'xs' && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[3px] rounded-[inherit] border ${
            isRed ? 'border-[#B91C1C]/15' : 'border-[#0F172A]/12'
          }`}
        />
      )}

      {/* Top-Left Corner Pip */}
      <div className="relative z-10 flex flex-col items-center self-start leading-[0.86]">
        <span className="font-serif font-black tracking-tight tabular-nums">{rankLabel}</span>
        {size !== 'xs' && (
          <span className="mt-[1px] text-[0.74em] leading-none">{suitSym}</span>
        )}
      </div>

      {/* Central Suit Emblem */}
      <div
        className={`relative z-10 flex items-center justify-center self-center leading-none ${
          size === 'xs'
            ? 'text-[1.15em]'
            : size === 'sm'
              ? 'text-[1.35em]'
              : 'text-[1.7em]'
        }`}
        aria-hidden="true"
      >
        {suitSym}
      </div>

      {/* Bottom-Right Inverted Corner Pip */}
      {size !== 'xs' ? (
        <div
          className="relative z-10 flex rotate-180 flex-col items-center self-end leading-[0.86]"
          aria-hidden="true"
        >
          <span className="font-serif font-black tracking-tight tabular-nums">{rankLabel}</span>
          <span className="mt-[1px] text-[0.74em] leading-none">{suitSym}</span>
        </div>
      ) : (
        <div className="h-[1px]" aria-hidden="true" />
      )}
    </div>
  );
}

export function PokerEmptySlot({
  size = 'md',
  className = '',
}: {
  size?: PokerCardSize;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`shrink-0 border border-dashed border-[#A7F3D0]/28 bg-[#02261A]/45 shadow-inner ${SLOT_SIZE_CLASSES[size]} ${className}`}
    />
  );
}

export function PokerChipStack({
  amount,
  compact = false,
  className = '',
}: {
  amount?: number;
  compact?: boolean;
  className?: string;
}) {
  const chipSize = compact ? 'h-5 w-5' : 'h-7 w-7';
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <svg
        viewBox="0 0 32 32"
        className={`poker-chip-glow shrink-0 ${chipSize}`}
        aria-hidden="true"
      >
        {/* Bottom chip */}
        <ellipse cx="16" cy="23" rx="12" ry="5.5" fill="#7F1D1D" stroke="#FDE047" strokeWidth="1.2" />
        {/* Middle chip */}
        <ellipse cx="16" cy="17.5" rx="12" ry="5.5" fill="#065F46" stroke="#A7F3D0" strokeWidth="1.2" />
        {/* Top chip */}
        <ellipse cx="16" cy="12" rx="12" ry="5.5" fill="#D97706" stroke="#FEF08A" strokeWidth="1.4" />
        <ellipse
          cx="16"
          cy="12"
          rx="8"
          ry="3.4"
          fill="none"
          stroke="#FFFBEB"
          strokeOpacity="0.65"
          strokeWidth="1"
          strokeDasharray="2.5 2"
        />
      </svg>
      {typeof amount === 'number' && (
        <span className="font-casino font-black tabular-nums text-[#FDE68A]">
          {formatEuro(amount)}
        </span>
      )}
    </span>
  );
}
