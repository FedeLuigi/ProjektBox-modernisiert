import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CinematicBootCanvas } from './CinematicBootCanvas';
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

const TOTAL_INTRO_MS = 3500;
const REDUCED_INTRO_MS = 450;
const TRANSITION_MS = 460;
const TRANSITION_REDUCED_MS = 140;
const PREPARE_EXIT_AT_MS = 3100;

const WORD_PROJEKT = ['P', 'R', 'O', 'J', 'E', 'K', 'T'] as const;
const WORD_BOX = ['B', 'O', 'X'] as const;

const LETTER_OFFSETS = [
  { x: -16, y: -18, r: -8 },
  { x: -10, y: 20, r: 6 },
  { x: -4, y: -22, r: -5 },
  { x: 4, y: 18, r: 7 },
  { x: 10, y: -16, r: -6 },
  { x: 14, y: 20, r: 5 },
  { x: 18, y: -14, r: -4 },
];

const BOX_OFFSETS = [
  { x: -18, y: 22, r: -10 },
  { x: 0, y: -26, r: 8 },
  { x: 18, y: 22, r: -8 },
];

export function SplashScreen({
  onFinish,
  onPrepareExit,
  holdUntilReady = false,
}: SplashScreenProps) {
  const [phase, setPhase] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [glitchActive, setGlitchActive] = useState(false);
  const [sweepActive, setSweepActive] = useState(false);
  const [titleImpact, setTitleImpact] = useState(false);
  const [isMinBootDone, setIsMinBootDone] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const [prefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const elapsedMsRef = useRef(0);
  const isTransitioningRef = useRef(false);
  const transitionStartRef = useRef(0);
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

  const triggerTransition = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    triggerPrepareExit();

    isTransitioningRef.current = true;
    transitionStartRef.current = performance.now();
    setIsTransitioning(true);
    setPhase(5);
    playBootEnergyPulse();

    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
    }

    const dur = prefersReducedMotion ? TRANSITION_REDUCED_MS : TRANSITION_MS;
    fadeTimerRef.current = setTimeout(() => {
      setIsDone(true);
      onFinishRef.current?.();
    }, dur);
  }, [prefersReducedMotion, triggerPrepareExit]);

  // High-precision 60 FPS elapsed clock for the 3D Canvas
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      elapsedMsRef.current = now - start;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // 5-Phase Choreography Timeline
  useEffect(() => {
    if (prefersReducedMotion) {
      setPhase(3);
      const tPrepare = setTimeout(() => {
        if (!holdUntilReady) triggerPrepareExit();
      }, 220);
      const tDone = setTimeout(() => setIsMinBootDone(true), REDUCED_INTRO_MS);
      return () => {
        clearTimeout(tPrepare);
        clearTimeout(tDone);
      };
    }

    // Phase 1 (0–0.5s): Power On
    playBootPowerOn();

    // Phase 2 (0.5–1.5s): PB Fragment Assembly + Contour Laser Sweep + Glitch Impact
    const tPhase2 = setTimeout(() => setPhase(2), 480);
    const tSweep = setTimeout(() => setSweepActive(true), 1060);
    const tGlitchOn = setTimeout(() => {
      setGlitchActive(true);
      playBootLogoImpact();
    }, 1220);
    const tGlitchOff = setTimeout(() => setGlitchActive(false), 1460);

    // Phase 3 (1.5–2.5s): PROJEKT BOX Kinetic Reveal + 3D Cube Materialization
    const tPhase3 = setTimeout(() => setPhase(3), 1500);
    const tImpactOn = setTimeout(() => {
      setTitleImpact(true);
      playBootLogoImpact();
    }, 1960);
    const tImpactOff = setTimeout(() => setTitleImpact(false), 2200);

    // Phase 4 (2.5–3.5s): 3D Cube Spin, Scanlines & Magnetic Particle Energy
    const tPhase4 = setTimeout(() => setPhase(4), 2500);

    // Prepare underlying UI just before Phase 5 (if not held by TV QR loading)
    const tPrepare = setTimeout(() => {
      if (!holdUntilReady) triggerPrepareExit();
    }, PREPARE_EXIT_AT_MS);

    // Phase 5 eligible at 3.5s
    const tBootDone = setTimeout(() => setIsMinBootDone(true), TOTAL_INTRO_MS);

    return () => {
      clearTimeout(tPhase2);
      clearTimeout(tSweep);
      clearTimeout(tGlitchOn);
      clearTimeout(tGlitchOff);
      clearTimeout(tPhase3);
      clearTimeout(tImpactOn);
      clearTimeout(tImpactOff);
      clearTimeout(tPhase4);
      clearTimeout(tPrepare);
      clearTimeout(tBootDone);
    };
  }, [holdUntilReady, prefersReducedMotion, triggerPrepareExit]);

  // Launch Phase 5 Transition as soon as min intro elapsed AND target is ready (e.g. TV QR drawn)
  useEffect(() => {
    if (isMinBootDone && !holdUntilReady && !finishedRef.current) {
      triggerTransition();
    }
  }, [holdUntilReady, isMinBootDone, triggerTransition]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, []);

  // Instantly skippable via Escape / Enter / Space (when ready)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        if (e.key === ' ') e.preventDefault();
        if (!holdUntilReady) {
          triggerTransition();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [holdUntilReady, triggerTransition]);

  if (isDone) return null;

  const showLogo = phase >= 2;
  const showWordmark = phase >= 3;
  const fragmentEase = [0.16, 1, 0.3, 1] as const;

  return (
    <div
      role="status"
      aria-label="ProjektBox Konsole startet"
      onClick={() => {
        if (!holdUntilReady) triggerTransition();
      }}
      className={`fixed inset-0 z-[60] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#05060A] text-white select-none pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[max(20px,env(safe-area-inset-left,0px))] pr-[max(20px,env(safe-area-inset-right,0px))] transition-opacity duration-[460ms] ease-out ${
        isTransitioning ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* 60 FPS 3D Cyberpunk Canvas: Power-On, Particles, 3D Anthracite Cube, Scanlines, Shockwave */}
      <CinematicBootCanvas
        elapsedMsRef={elapsedMsRef}
        isTransitioningRef={isTransitioningRef}
        transitionStartRef={transitionStartRef}
        prefersReducedMotion={prefersReducedMotion}
      />

      {/* Cinematic Foreground Stage (Emblem + PROJEKT BOX Wordmark) */}
      <motion.div
        initial={false}
        animate={
          isTransitioning
            ? { scale: 0.84, opacity: 0, filter: 'blur(4px)' }
            : titleImpact
              ? { scale: 1.045, opacity: 1, filter: 'blur(0px)' }
              : { scale: 1, opacity: 1, filter: 'blur(0px)' }
        }
        transition={{
          duration: isTransitioning ? 0.42 : 0.16,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="relative z-10 flex flex-col items-center justify-center gap-5 sm:gap-7 landscape:gap-3 text-center"
      >
        {/* Phase 2: Multi-Fragment Sculptural PB Emblem */}
        <div
          className={`relative flex items-center justify-center ${
            glitchActive ? 'animate-boot-glitch' : ''
          }`}
        >
          {/* Volumetric crimson core aura behind emblem */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.4 }}
            animate={
              showLogo
                ? {
                    opacity: phase >= 4 ? [0.55, 0.9, 0.65] : 0.65,
                    scale: phase >= 4 ? [0.96, 1.1, 1.0] : 1,
                  }
                : { opacity: 0, scale: 0.4 }
            }
            transition={{
              duration: phase >= 4 ? 1.4 : 0.6,
              repeat: phase >= 4 ? Infinity : 0,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute -inset-6 rounded-full bg-[#E50914]/35 blur-3xl"
          />

          <div className="relative h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 landscape:h-18 landscape:w-18 overflow-hidden rounded-[24px] sm:rounded-[28px]">
            <svg
              viewBox="0 0 128 128"
              className="h-full w-full drop-shadow-[0_12px_28px_rgba(229,9,20,0.48)]"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="pbBevelBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1B1F2C" />
                  <stop offset="55%" stopColor="#0D0F17" />
                  <stop offset="100%" stopColor="#07080D" />
                </linearGradient>
                <linearGradient id="pbRimCrimson" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FF4D57" />
                  <stop offset="50%" stopColor="#E50914" />
                  <stop offset="100%" stopColor="#8F040C" />
                </linearGradient>
                <linearGradient id="pbWhiteMetallic" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#D8DCE6" />
                </linearGradient>
              </defs>

              {/* Fragment 1: Anthracite 3D Base Plate */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }
                    : { opacity: 0, x: -38, y: -28, scale: 0.65, rotate: -14 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 } : undefined}
                transition={{ duration: 0.56, ease: fragmentEase }}
              >
                <rect
                  x="8"
                  y="8"
                  width="112"
                  height="112"
                  rx="28"
                  fill="url(#pbBevelBg)"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="1.5"
                />
              </motion.g>

              {/* Fragment 2: Top-Left Glowing Crimson Rim Bracket */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0 }
                    : { opacity: 0, x: -42, y: -38, rotate: -18 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.58, delay: 0.06, ease: fragmentEase }}
              >
                <path
                  d="M12 68V34C12 21.85 21.85 12 34 12H70"
                  stroke="url(#pbRimCrimson)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Fragment 3: Bottom-Right Glowing Crimson Rim Bracket */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0 }
                    : { opacity: 0, x: 42, y: 38, rotate: 18 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.58, delay: 0.09, ease: fragmentEase }}
              >
                <path
                  d="M116 60V94C116 106.15 106.15 116 94 116H58"
                  stroke="url(#pbRimCrimson)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Fragment 4: P Vertical Stem */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0 }
                    : { opacity: 0, x: -52, y: 24, rotate: -12 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.52, delay: 0.14, ease: fragmentEase }}
              >
                <path d="M30 32H44V100H30V32Z" fill="url(#pbWhiteMetallic)" />
              </motion.g>

              {/* Fragment 5: P Upper Bowl */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0 }
                    : { opacity: 0, x: 26, y: -48, rotate: 14 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.52, delay: 0.19, ease: fragmentEase }}
              >
                <path
                  d="M42 32H62C76 32 86 41 86 54C86 67 76 76 62 76H42V64H61C68 64 72 60 72 54C72 48 68 44 61 44H42V32Z"
                  fill="url(#pbWhiteMetallic)"
                />
              </motion.g>

              {/* Fragment 6: B Spine & Lower Bowl */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, x: 0, y: 0 }
                    : { opacity: 0, x: 48, y: 36, rotate: 12 }
                }
                animate={showLogo ? { opacity: 1, x: 0, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.54, delay: 0.24, ease: fragmentEase }}
              >
                <path
                  d="M72 66H89C100.5 66 109 72.5 109 83C109 94.2 100.5 102 88.5 102H72V66ZM85 76V92H89.5C95 92 98 89.2 98 84C98 78.8 95 76 89.5 76H85Z"
                  fill="url(#pbWhiteMetallic)"
                  opacity="0.93"
                />
              </motion.g>

              {/* Fragment 7: Glowing Crimson Play-Core Triangle (Snaps in with Power-Lock!) */}
              <motion.g
                initial={
                  prefersReducedMotion
                    ? { opacity: 1, scale: 1 }
                    : { opacity: 0, scale: 0.15, x: -8 }
                }
                animate={
                  showLogo
                    ? { opacity: 1, scale: [0.15, 1.18, 1], x: 0 }
                    : undefined
                }
                style={{ transformOrigin: '55px 54px' }}
                transition={{ duration: 0.44, delay: 0.36, ease: fragmentEase }}
              >
                <path d="M48 46.5L63 54L48 61.5V46.5Z" fill="#E50914" />
                <path d="M50 49.5L59 54L50 58.5V49.5Z" fill="#FF6B73" opacity="0.85" />
              </motion.g>
            </svg>

            {/* Diagonal Crimson Laser Contour Sweep across assembled emblem */}
            {sweepActive && !prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="animate-boot-contour-sweep pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-transparent via-[#FF4D57]/85 to-transparent blur-[2px]"
              />
            )}
          </div>
        </div>

        {/* Phase 3: PROJEKT BOX Kinetic Per-Letter Reveal */}
        <div className="relative flex flex-col items-center">
          <h1
            className={`font-arcade flex items-center justify-center gap-3 sm:gap-5 text-4xl sm:text-6xl md:text-7xl landscape:text-4xl leading-none tracking-[0.1em] uppercase ${
              titleImpact ? 'animate-boot-glitch' : ''
            }`}
          >
            {/* PROJEKT in crisp white */}
            <span className="inline-flex">
              {WORD_PROJEKT.map((char, idx) => {
                const offset = LETTER_OFFSETS[idx];
                return (
                  <motion.span
                    key={`p-${idx}`}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, filter: 'blur(0px)' }
                        : {
                            opacity: 0,
                            x: offset.x,
                            y: offset.y,
                            scale: 0.72,
                            rotate: offset.r,
                            filter: 'blur(8px)',
                          }
                    }
                    animate={
                      showWordmark
                        ? {
                            opacity: 1,
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotate: 0,
                            filter: 'blur(0px)',
                          }
                        : undefined
                    }
                    transition={{
                      duration: 0.42,
                      delay: idx * 0.042,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="inline-block text-white drop-shadow-[0_4px_20px_rgba(255,255,255,0.2)]"
                  >
                    {char}
                  </motion.span>
                );
              })}
            </span>

            {/* BOX in intense cinema crimson with scale-impact */}
            <span className="inline-flex">
              {WORD_BOX.map((char, idx) => {
                const offset = BOX_OFFSETS[idx];
                return (
                  <motion.span
                    key={`b-${idx}`}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, filter: 'blur(0px)' }
                        : {
                            opacity: 0,
                            x: offset.x,
                            y: offset.y,
                            scale: 1.45,
                            rotate: offset.r,
                            filter: 'blur(10px)',
                          }
                    }
                    animate={
                      showWordmark
                        ? {
                            opacity: 1,
                            x: 0,
                            y: 0,
                            scale: 1,
                            rotate: 0,
                            filter: 'blur(0px)',
                          }
                        : undefined
                    }
                    transition={{
                      duration: 0.38,
                      delay: 0.34 + idx * 0.055,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="inline-block text-[#E50914] drop-shadow-[0_0_24px_rgba(229,9,20,0.75)]"
                  >
                    {char}
                  </motion.span>
                );
              })}
            </span>
          </h1>

          {/* Razor-thin glowing crimson laser accent underline (not a progress bar!) */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
            animate={showWordmark ? { scaleX: 1, opacity: 1 } : undefined}
            transition={{ duration: 0.55, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="mt-3.5 h-[2px] w-36 sm:w-52 origin-center rounded-full bg-gradient-to-r from-transparent via-[#E50914] to-transparent shadow-[0_0_16px_rgba(229,9,20,0.9)]"
          />
        </div>
      </motion.div>
    </div>
  );
}
