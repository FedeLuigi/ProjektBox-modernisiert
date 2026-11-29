import { useEffect, useRef, useState } from 'react';
import { PLAYABLE_SLF_LETTERS } from '@projektbox/shared/utils';

interface SlfLetterRevealProps {
  letter: string;
  round?: number;
  size?: 'sm' | 'md' | 'lg';
}

const REEL_DURATION_MS = 950;

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { outer: string; inner: string; text: string; label: string }> = {
  sm: {
    outer: 'h-24 w-24 border-[3px]',
    inner: 'inset-1.5 border',
    text: 'text-5xl',
    label: 'text-[9px]',
  },
  md: {
    outer: 'h-32 w-32 border-[3px]',
    inner: 'inset-2 border-[1.5px]',
    text: 'text-6xl',
    label: 'text-[10px]',
  },
  lg: {
    outer: 'h-44 w-44 xl:h-52 xl:w-52 border-4',
    inner: 'inset-2.5 border-2',
    text: 'text-8xl xl:text-[6.5rem]',
    label: 'text-[11px]',
  },
};

export function SlfLetterReveal({ letter, round = 1, size = 'lg' }: SlfLetterRevealProps) {
  const target = (letter || '?').toUpperCase();
  const [displayChar, setDisplayChar] = useState(target);
  const [isSpinning, setIsSpinning] = useState(false);
  const [snapSeq, setSnapSeq] = useState(0);

  const lastKeyRef = useRef<string>('');
  const tickIndexRef = useRef(0);

  useEffect(() => {
    const key = `${round}:${target}`;
    if (!target || target === '?') {
      setDisplayChar('?');
      setIsSpinning(false);
      return;
    }

    if (lastKeyRef.current === key) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      lastKeyRef.current = key;
      setDisplayChar(target);
      setIsSpinning(false);
      setSnapSeq((s) => s + 1);
      return;
    }

    let rafId = 0;
    let completed = false;
    const startTime = performance.now();
    let nextStepAt = 0;
    const pool = PLAYABLE_SLF_LETTERS.filter((c) => c !== target);
    let lastRandom = '';

    setIsSpinning(true);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / REEL_DURATION_MS);

      if (progress >= 1) {
        completed = true;
        lastKeyRef.current = key;
        setDisplayChar(target);
        setIsSpinning(false);
        setSnapSeq((s) => s + 1);
        return;
      }

      if (elapsed >= nextStepAt) {
        // Verlangsamender Glücksrad-Takt: 42ms am Anfang -> ~135ms kurz vor Einrasten
        const intervalMs = 42 + Math.pow(progress, 2) * 98;
        nextStepAt = elapsed + intervalMs;

        const candidates = pool.filter((c) => c !== lastRandom);
        const pick =
          candidates[(tickIndexRef.current * 7 + Math.floor(Math.random() * candidates.length)) % candidates.length] ||
          target;
        lastRandom = pick;
        tickIndexRef.current += 1;
        setDisplayChar(pick);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (!completed) {
        setIsSpinning(false);
      }
    };
  }, [target, round]);

  const cls = SIZE_CLASSES[size];

  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      aria-live="polite"
      aria-label={`Aktueller Buchstabe: ${target}`}
    >
      {!isSpinning && snapSeq > 0 && (
        <span
          key={`halo-${snapSeq}`}
          aria-hidden="true"
          className="slf-stamp-halo pointer-events-none absolute inset-0 rounded-full border-2 border-[#1E3A8A]/45"
        />
      )}

      <div
        key={isSpinning ? 'spinning' : `locked-${snapSeq}`}
        className={`relative flex flex-col items-center justify-center rounded-full border-dashed border-[#1E3A8A]/55 bg-[#FAF6EE]/88 shadow-[0_14px_34px_rgba(30,58,138,0.14)] ${cls.outer} ${
          isSpinning ? '' : 'slf-letter-locked'
        }`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-full border-[#1E3A8A]/25 ${cls.inner}`}
        />
        <span
          className={`font-bold tracking-[0.22em] text-[#B45309] uppercase leading-none mb-0.5 ${cls.label}`}
        >
          {isSpinning ? 'Ziehung' : 'Buchstabe'}
        </span>
        <span
          key={isSpinning ? `tick-${tickIndexRef.current}` : `final-${snapSeq}`}
          className={`font-serif font-black leading-none text-[#1E3A8A] ${cls.text} ${
            isSpinning ? 'slf-letter-cycling opacity-80' : ''
          }`}
        >
          {displayChar}
        </span>
      </div>
    </div>
  );
}
