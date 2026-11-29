import { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onFinish?: () => void;
  onPrepareExit?: () => void;
}

const BOOT_DURATION_MS = 1100;
const BOOT_REDUCED_MS = 400;
const FADE_OUT_MS = 240;
const FADE_OUT_REDUCED_MS = 120;
const PREPARE_EXIT_BEFORE_MS = 260;
const PREPARE_EXIT_REDUCED_BEFORE_MS = 140;
const FONTS_WAIT_MAX_MS = 150;

function ConsoleEmblem() {
  return (
    <div className="relative flex h-16 w-16 sm:h-20 sm:w-20 landscape:h-14 landscape:w-14 items-center justify-center rounded-2xl border border-white/15 bg-[#111A2E]/90 shadow-[0_18px_48px_rgba(2,6,23,0.65),0_0_40px_rgba(245,158,11,0.14)]">
      <svg
        viewBox="0 0 64 64"
        className="h-9 w-9 sm:h-11 sm:w-11 landscape:h-8 landscape:w-8"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pbConsoleCore" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
        </defs>
        <rect
          x="10"
          y="14"
          width="44"
          height="36"
          rx="10"
          fill="#0B1120"
          stroke="url(#pbConsoleCore)"
          strokeWidth="2.5"
        />
        <path
          d="M22 27 V37 M17 32 H27"
          stroke="#F8FAFC"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="43" cy="28" r="2.6" fill="#FBBF24" />
        <circle cx="43" cy="36" r="2.6" fill="#38BDF8" />
        <circle cx="38" cy="32" r="2.4" fill="#10B981" />
        <circle cx="48" cy="32" r="2.4" fill="#F472B6" />
      </svg>
    </div>
  );
}

export function SplashScreen({ onFinish, onPrepareExit }: SplashScreenProps) {
  const [isStageReady, setIsStageReady] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [prefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const fillRef = useRef<HTMLDivElement | null>(null);
  const preparedRef = useRef(false);
  const finishedRef = useRef(false);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFinishRef = useRef(onFinish);
  const onPrepareExitRef = useRef(onPrepareExit);

  onFinishRef.current = onFinish;
  onPrepareExitRef.current = onPrepareExit;

  const triggerPrepareExit = useCallback(() => {
    if (preparedRef.current) return;
    preparedRef.current = true;
    onPrepareExitRef.current?.();
  }, []);

  const triggerFadeOut = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    triggerPrepareExit();
    setIsFadingOut(true);

    if (fillRef.current) {
      fillRef.current.style.transform = 'scaleX(1)';
    }

    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
    }

    const fadeDuration = prefersReducedMotion ? FADE_OUT_REDUCED_MS : FADE_OUT_MS;
    fadeTimerRef.current = setTimeout(() => {
      setIsDone(true);
      onFinishRef.current?.();
    }, fadeDuration);
  }, [prefersReducedMotion, triggerPrepareExit]);

  // Kurzer Font-Sync (strikt gedeckelt) & Aktivierung sobald Tab sichtbar ist
  useEffect(() => {
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let fontFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let armed = false;

    const revealStage = () => {
      if (cancelled || armed) return;
      armed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      setIsStageReady(true);
    };

    const armWhenVisible = () => {
      if (cancelled || armed || document.visibilityState !== 'visible') return;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(revealStage);
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        armWhenVisible();
      }
    };

    const prepare = async () => {
      if (document.fonts?.ready) {
        try {
          await Promise.race([
            document.fonts.ready.then(() => undefined),
            new Promise<void>((resolve) => {
              fontFallbackTimer = setTimeout(resolve, FONTS_WAIT_MAX_MS);
            }),
          ]);
        } finally {
          if (fontFallbackTimer) {
            clearTimeout(fontFallbackTimer);
            fontFallbackTimer = null;
          }
        }
      }

      if (cancelled) return;
      if (document.visibilityState === 'visible') {
        armWhenVisible();
      } else {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
    };

    void prepare();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (fontFallbackTimer) clearTimeout(fontFallbackTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Konsolen-Boot-Timeline (~1100 ms regulär, ~400 ms bei reduzierter Bewegung)
  useEffect(() => {
    if (!isStageReady || finishedRef.current) return;

    const totalDuration = prefersReducedMotion ? BOOT_REDUCED_MS : BOOT_DURATION_MS;
    const prepareBefore = prefersReducedMotion
      ? PREPARE_EXIT_REDUCED_BEFORE_MS
      : PREPARE_EXIT_BEFORE_MS;
    const prepareAt = Math.max(80, totalDuration - prepareBefore);

    let progressRaf = 0;
    const startTime = performance.now();

    if (prefersReducedMotion) {
      if (fillRef.current) {
        fillRef.current.style.transform = 'scaleX(1)';
      }
    } else {
      const tick = (now: number) => {
        if (finishedRef.current) return;
        const ratio = Math.min(1, (now - startTime) / totalDuration);
        const eased = 1 - Math.pow(1 - ratio, 2.4);
        if (fillRef.current) {
          fillRef.current.style.transform = `scaleX(${eased})`;
        }
        if (ratio < 1) {
          progressRaf = requestAnimationFrame(tick);
        }
      };
      progressRaf = requestAnimationFrame(tick);
    }

    const prepareTimer = setTimeout(triggerPrepareExit, prepareAt);
    const bootTimer = setTimeout(triggerFadeOut, totalDuration);

    return () => {
      if (progressRaf) cancelAnimationFrame(progressRaf);
      clearTimeout(prepareTimer);
      clearTimeout(bootTimer);
    };
  }, [isStageReady, prefersReducedMotion, triggerFadeOut, triggerPrepareExit]);

  // Cleanup für den Ausblend-Timer bei Unmount
  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, []);

  // Sofort überspringbar per Escape, Enter oder Leertaste
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        if (e.key === ' ') {
          e.preventDefault();
        }
        triggerFadeOut();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFadeOut]);

  if (isDone) return null;

  return (
    <div
      role="status"
      aria-label="ProjektBox Konsole startet"
      onClick={triggerFadeOut}
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#0B1120] text-white select-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[max(24px,env(safe-area-inset-left,0px))] pr-[max(24px,env(safe-area-inset-right,0px))] ${
        prefersReducedMotion
          ? 'transition-opacity duration-150 ease-out'
          : 'transition-[opacity,transform] duration-250 ease-out'
      } ${
        isFadingOut
          ? prefersReducedMotion
            ? 'opacity-0 pointer-events-none'
            : 'opacity-0 scale-[1.015] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Warmes radiales Studio-Licht & sanfter Cobalt-Gegenschein */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 50% 46%, rgba(245, 158, 11, 0.13) 0%, rgba(245, 158, 11, 0.04) 42%, transparent 74%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 82% 82%, rgba(56, 189, 248, 0.08) 0%, transparent 55%)',
          }}
        />
      </div>

      {/* Fokussiertes PROJEKT BOX Konsole-Emblem & ruhige Status-Linie */}
      <div
        className={`relative z-10 flex flex-col items-center gap-5 landscape:gap-3 text-center ${
          prefersReducedMotion
            ? 'transition-opacity duration-150'
            : 'transition-[opacity,transform] duration-300 ease-out'
        } ${
          isStageReady
            ? 'opacity-100 translate-y-0'
            : prefersReducedMotion
              ? 'opacity-0'
              : 'opacity-0 translate-y-2'
        }`}
      >
        <ConsoleEmblem />

        <div className="flex flex-col items-center gap-1.5">
          <span className="font-arcade text-[10px] sm:text-xs tracking-[0.28em] text-slate-400 uppercase">
            PARTY-KONSOLE
          </span>
          <h1 className="font-arcade text-4xl sm:text-5xl md:text-6xl landscape:text-3xl leading-none tracking-[0.08em] text-white uppercase">
            PROJEKT <span className="text-[#FBBF24]">BOX</span>
          </h1>
        </div>

        <div className="mt-1 flex w-48 sm:w-64 flex-col items-center gap-2.5">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <div
              ref={fillRef}
              style={{
                transform: prefersReducedMotion || isFadingOut ? 'scaleX(1)' : 'scaleX(0)',
                background: 'linear-gradient(90deg, #F59E0B 0%, #FBBF24 65%, #38BDF8 100%)',
              }}
              className="h-full w-full origin-left rounded-full will-change-transform"
            />
          </div>
          <p className="text-xs sm:text-sm font-medium tracking-wide text-slate-300">
            Konsole startet…
          </p>
        </div>
      </div>
    </div>
  );
}
