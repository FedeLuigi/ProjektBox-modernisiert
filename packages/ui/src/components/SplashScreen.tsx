import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BOOT_TIMELINE,
  createBootBoxScene,
  type BootBoxScene,
} from './boot/BootBoxScene';
import {
  playBootEnergyPulse,
  playBootLogoImpact,
  playBootPowerOn,
} from '../utils/soundEffects';

interface SplashScreenProps {
  onFinish?: () => void;
  onPrepareExit?: () => void;
  holdUntilReady?: boolean;
}

const REDUCED_HOLD_MS = 550;
const EXIT_DURATION_MS = 520;
const EXIT_REDUCED_MS = 160;
const PREPARE_EXIT_AT_MS = 4550;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

export function SplashScreen({
  onFinish,
  onPrepareExit,
  holdUntilReady = false,
}: SplashScreenProps) {
  const [isMinBootDone, setIsMinBootDone] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);

  const [prefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BootBoxScene | null>(null);

  const exitStartRef = useRef<number | null>(null);
  const preparedRef = useRef(false);
  const finishedRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFinishRef = useRef(onFinish);
  const onPrepareExitRef = useRef(onPrepareExit);

  onFinishRef.current = onFinish;
  onPrepareExitRef.current = onPrepareExit;

  const triggerPrepareExit = useCallback(() => {
    if (preparedRef.current) return;
    preparedRef.current = true;
    onPrepareExitRef.current?.();
  }, []);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    triggerPrepareExit();

    exitStartRef.current = performance.now();
    setIsExiting(true);

    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
    }

    const dur = prefersReducedMotion ? EXIT_REDUCED_MS : EXIT_DURATION_MS;
    exitTimerRef.current = setTimeout(() => {
      setIsDone(true);
      onFinishRef.current?.();
    }, dur);
  }, [prefersReducedMotion, triggerPrepareExit]);

  // WebGL 3D-Box-Szene und durchgehende 60-FPS-Choreografie
  useEffect(() => {
    if (prefersReducedMotion) {
      setWebglFallback(true);
      const tPrep = setTimeout(() => {
        if (!holdUntilReady) triggerPrepareExit();
      }, 250);
      const tDone = setTimeout(() => setIsMinBootDone(true), REDUCED_HOLD_MS);
      return () => {
        clearTimeout(tPrep);
        clearTimeout(tDone);
      };
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = createBootBoxScene(canvas);
    if (!scene) {
      setWebglFallback(true);
      const tFallback = setTimeout(() => setIsMinBootDone(true), 900);
      return () => clearTimeout(tFallback);
    }

    sceneRef.current = scene;
    scene.resize(window.innerWidth, window.innerHeight);

    const onResize = () => {
      scene.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    // Dezente, exakt auf die Box- Mechanik abgestimmte Klangpunkte
    playBootPowerOn();
    const tSoundOpen = setTimeout(() => playBootLogoImpact(), BOOT_TIMELINE.openStart);
    const tSoundBrand = setTimeout(() => playBootEnergyPulse(), BOOT_TIMELINE.wordStart);

    const tPrepare = setTimeout(() => {
      if (!holdUntilReady) triggerPrepareExit();
    }, PREPARE_EXIT_AT_MS);

    const tSettle = setTimeout(() => {
      setIsMinBootDone(true);
    }, BOOT_TIMELINE.holdUntil);

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = now - start;
      const exitElapsed =
        exitStartRef.current !== null ? Math.max(0, now - exitStartRef.current) : 0;
      const exitProgress =
        exitStartRef.current !== null ? clamp01(exitElapsed / EXIT_DURATION_MS) : 0;

      scene.update(elapsed, exitProgress);

      // Phase 4: Gestochen scharfer Schriftzug direkt an die 3D-Box gekoppelt (ohne Blur)
      const wm = wordmarkRef.current;
      if (wm) {
        const wordRaw = clamp01(
          (elapsed - BOOT_TIMELINE.wordStart) /
            (BOOT_TIMELINE.wordEnd - BOOT_TIMELINE.wordStart)
        );
        const wordK = easeOutCubic(wordRaw);
        const anchor = scene.getWordmarkAnchor();
        const clampedY = Math.min(window.innerHeight - 54, Math.max(anchor.y, window.innerHeight * 0.54));
        const liftY = (1 - wordK) * 12;

        wm.style.opacity = String(wordK * (1 - exitProgress));
        wm.style.transform = `translate3d(-50%, ${Math.round((clampedY + liftY) * 10) / 10}px, 0)`;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      clearTimeout(tSoundOpen);
      clearTimeout(tSoundBrand);
      clearTimeout(tPrepare);
      clearTimeout(tSettle);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [holdUntilReady, prefersReducedMotion, triggerPrepareExit]);

  // Übergang auslösen, sobald die Finalkomposition kurz stand UND die Zielansicht bereit ist
  useEffect(() => {
    if (isMinBootDone && !holdUntilReady && !finishedRef.current) {
      triggerExit();
    }
  }, [holdUntilReady, isMinBootDone, triggerExit]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  // Überspringbar per Escape, Enter oder Leertaste (sobald bereit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        if (e.key === ' ') e.preventDefault();
        if (!holdUntilReady) {
          triggerExit();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdUntilReady, triggerExit]);

  if (isDone) return null;

  return (
    <div
      role="status"
      aria-label="ProjektBox startet"
      onClick={() => {
        if (!holdUntilReady) triggerExit();
      }}
      className={`fixed inset-0 z-[60] overflow-hidden bg-black text-white select-none cursor-pointer transition-opacity duration-500 ease-out ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {!webglFallback ? (
        <>
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="block h-full w-full"
          />

          {/* Gestochen scharfe Markeninszenierung, räumlich direkt unter der 3D-Box verankert */}
          <div
            ref={wordmarkRef}
            style={{
              opacity: 0,
              transform: 'translate3d(-50%, 66vh, 0)',
            }}
            className="pointer-events-none fixed top-0 left-1/2 z-10 w-max max-w-[92vw] text-center will-change-[transform,opacity]"
          >
            <h1 className="font-arcade text-2xl sm:text-4xl md:text-5xl landscape:text-2xl leading-none tracking-[0.18em] uppercase antialiased">
              <span className="text-white">PROJEKT</span>{' '}
              <span className="text-[#E50914]">BOX</span>
            </h1>
          </div>
        </>
      ) : (
        /* Ruhiger, kohärenter Fallback für prefers-reduced-motion oder Geräte ohne WebGL */
        <div className="flex h-full w-full flex-col items-center justify-center gap-6 px-6">
          <div className="flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl border border-[#E50914]/65 bg-[#101219] shadow-[0_0_40px_rgba(229,9,20,0.22)]">
            <svg viewBox="0 0 512 512" className="h-16 w-16 sm:h-20 sm:w-20" fill="none" aria-hidden="true">
              <path
                d="M136 152h86c42 0 70 25 70 62 0 37-28 62-70 62h-48v84h-38V152zm38 32v60h45c20 0 33-11 33-30s-13-30-33-30h-45z"
                fill="#FFFFFF"
              />
              <path d="M192 194l38 20-38 20v-40z" fill="#E50914" />
              <path
                d="M278 152h54c35 0 58 19 58 49 0 21-12 37-30 44 22 7 36 25 36 49 0 34-26 66-66 66h-84v-68h32v36h48c19 0 31-12 31-29 0-18-13-29-33-29h-34v-30h30c17 0 28-9 28-24 0-15-11-24-28-24h-20c4-11 4-28-12-40z"
                fill="#FFFFFF"
              />
            </svg>
          </div>
          <h1 className="font-arcade text-2xl sm:text-4xl md:text-5xl leading-none tracking-[0.18em] uppercase antialiased">
            <span className="text-white">PROJEKT</span>{' '}
            <span className="text-[#E50914]">BOX</span>
          </h1>
        </div>
      )}
    </div>
  );
}
