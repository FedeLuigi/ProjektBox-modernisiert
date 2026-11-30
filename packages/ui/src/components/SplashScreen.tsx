import { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onFinish?: () => void;
  onPrepareExit?: () => void;
}

const BOOT_DURATION_MS = 520;
const BOOT_REDUCED_MS = 180;
const FADE_OUT_MS = 200;
const FADE_OUT_REDUCED_MS = 100;
const PREPARE_EXIT_BEFORE_MS = 160;
const PREPARE_EXIT_REDUCED_BEFORE_MS = 60;
const FONTS_WAIT_MAX_MS = 100;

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

  // Ultra-schneller Cinema-Boot (~520 ms regulär, ~180 ms bei reduzierter Bewegung)
  useEffect(() => {
    if (!isStageReady || finishedRef.current) return;

    const totalDuration = prefersReducedMotion ? BOOT_REDUCED_MS : BOOT_DURATION_MS;
    const prepareBefore = prefersReducedMotion
      ? PREPARE_EXIT_REDUCED_BEFORE_MS
      : PREPARE_EXIT_BEFORE_MS;
    const prepareAt = Math.max(40, totalDuration - prepareBefore);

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
        const eased = 1 - Math.pow(1 - ratio, 2.6);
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
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#090A0F] text-white select-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[max(24px,env(safe-area-inset-left,0px))] pr-[max(24px,env(safe-area-inset-right,0px))] ${
        prefersReducedMotion
          ? 'transition-opacity duration-100 ease-out'
          : 'transition-[opacity,transform] duration-200 ease-out'
      } ${
        isFadingOut
          ? prefersReducedMotion
            ? 'opacity-0 pointer-events-none'
            : 'opacity-0 scale-[1.015] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
    >
      {/* Cinema-Rot Lichtschein & kühler Indigo-Gegenschein */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 62% 48% at 50% 45%, rgba(229, 9, 20, 0.16) 0%, rgba(229, 9, 20, 0.045) 42%, transparent 74%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 84% 84%, rgba(99, 102, 241, 0.08) 0%, transparent 56%)',
          }}
        />
      </div>

      {/* Fokussierter Cinema-Schriftzug mit feinem rotem Lichtstreifen */}
      <div
        className={`relative z-10 flex flex-col items-center gap-4 landscape:gap-2.5 text-center ${
          prefersReducedMotion
            ? 'transition-opacity duration-100'
            : 'transition-[opacity,transform] duration-200 ease-out'
        } ${
          isStageReady
            ? 'opacity-100 translate-y-0'
            : prefersReducedMotion
              ? 'opacity-0'
              : 'opacity-0 translate-y-1.5'
        }`}
      >
        <h1 className="font-arcade text-4xl sm:text-6xl md:text-7xl landscape:text-4xl leading-none tracking-[0.08em] text-white uppercase">
          PROJEKT <span className="text-[#E50914]">BOX</span>
        </h1>

        <div className="relative mt-1 flex w-52 sm:w-72 flex-col items-center gap-2.5">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <div
              ref={fillRef}
              style={{
                transform: prefersReducedMotion || isFadingOut ? 'scaleX(1)' : 'scaleX(0)',
                background:
                  'linear-gradient(90deg, rgba(229, 9, 20, 0.5) 0%, #E50914 65%, #FF4D57 100%)',
                boxShadow: '0 0 18px rgba(229, 9, 20, 0.7)',
              }}
              className="h-full w-full origin-left rounded-full will-change-transform"
            />
          </div>
          <p className="text-xs sm:text-sm font-medium tracking-wide text-white/60">
            Konsole startet…
          </p>
        </div>
      </div>
    </div>
  );
}
