import { useEffect, useRef, type MutableRefObject } from 'react';

interface CinematicBootCanvasProps {
  elapsedMsRef: MutableRefObject<number>;
  isTransitioningRef: MutableRefObject<boolean>;
  transitionStartRef: MutableRefObject<number>;
  prefersReducedMotion: boolean;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  bright: boolean;
  angle: number;
  orbitRadius: number;
  orbitSpeed: number;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const CUBE_VERTICES: Vec3[] = [
  { x: -1, y: -1, z: -1 },
  { x: 1, y: -1, z: -1 },
  { x: 1, y: 1, z: -1 },
  { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 },
  { x: 1, y: -1, z: 1 },
  { x: 1, y: 1, z: 1 },
  { x: -1, y: 1, z: 1 },
];

const CUBE_FACES: [number, number, number, number][] = [
  [0, 1, 2, 3], // back
  [4, 7, 6, 5], // front
  [0, 4, 5, 1], // top
  [3, 2, 6, 7], // bottom
  [0, 3, 7, 4], // left
  [1, 5, 6, 2], // right
];

function rotatePoint(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Rotate Y
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x1 = v.x * cosY - v.z * sinY;
  const z1 = v.x * sinY + v.z * cosY;

  // Rotate X
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const y2 = v.y * cosX - z1 * sinX;
  const z2 = v.y * sinX + z1 * cosX;

  // Rotate Z
  const cosZ = Math.cos(rz);
  const sinZ = Math.sin(rz);
  const x3 = x1 * cosZ - y2 * sinZ;
  const y3 = x1 * sinZ + y2 * cosZ;

  return { x: x3, y: y3, z: z2 };
}

function projectPoint(v: Vec3, cx: number, cy: number, scale: number, fov: number) {
  const depth = fov / (fov + v.z + 3.8);
  return {
    x: cx + v.x * scale * depth,
    y: cy + v.y * scale * depth,
    depth,
  };
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function CinematicBootCanvas({
  elapsedMsRef,
  isTransitioningRef,
  transitionStartRef,
  prefersReducedMotion,
}: CinematicBootCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Seed 92 dynamic ember particles
    const particles: EmberParticle[] = Array.from({ length: prefersReducedMotion ? 18 : 92 }, (_, idx) => {
      const angle = (idx / 92) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const speed = 2.4 + Math.random() * 6.5;
      return {
        x: width * 0.5,
        y: height * 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.1 + Math.random() * 2.3,
        alpha: 0.45 + Math.random() * 0.55,
        bright: idx % 5 === 0,
        angle,
        orbitRadius: 90 + Math.random() * Math.min(width, height) * 0.42,
        orbitSpeed: (0.28 + Math.random() * 0.55) * (idx % 2 === 0 ? 1 : -1),
      };
    });

    let rafId = 0;
    let lastFrameTime = performance.now();

    const drawCircuitGrid = (tMs: number, opacity: number) => {
      if (opacity <= 0.01) return;
      const horizonY = height * 0.56;
      const cx = width * 0.5;
      const gridAlpha = opacity * 0.24;

      ctx.save();
      ctx.strokeStyle = `rgba(229, 9, 20, ${gridAlpha})`;
      ctx.lineWidth = 1;

      // Perspective radiating lines
      const cols = 12;
      for (let i = -cols; i <= cols; i++) {
        const spread = i / cols;
        ctx.beginPath();
        ctx.moveTo(cx + spread * width * 0.14, horizonY);
        ctx.lineTo(cx + spread * width * 1.18, height + 20);
        ctx.stroke();
      }

      // Horizontal perspective depth lines with subtle forward motion
      const scroll = ((tMs * 0.00028) % 1);
      const rows = 9;
      for (let r = 0; r < rows; r++) {
        const depthT = (r + scroll) / rows;
        const y = horizonY + Math.pow(depthT, 1.95) * (height - horizonY + 20);
        ctx.strokeStyle = `rgba(229, 9, 20, ${gridAlpha * (0.35 + depthT * 0.85)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Subtle horizon vignette fade
      const fadeGrad = ctx.createLinearGradient(0, horizonY - 24, 0, horizonY + 90);
      fadeGrad.addColorStop(0, 'rgba(5, 6, 10, 1)');
      fadeGrad.addColorStop(1, 'rgba(5, 6, 10, 0)');
      ctx.fillStyle = fadeGrad;
      ctx.fillRect(0, horizonY - 24, width, 114);
      ctx.restore();
    };

    const drawCyberCube = (
      cx: number,
      cy: number,
      tMs: number,
      appearAlpha: number,
      pullbackScale: number
    ) => {
      if (appearAlpha <= 0.01) return;

      const minDim = Math.min(width, height);
      const baseSize = clamp01(minDim / 780) * 98 + 54;
      const cubeScale = baseSize * pullbackScale;
      const fov = 4.6;

      // Smooth cinematic rotation: steady tilt in Phase 3, energetic spin in Phase 4+
      const phase4T = Math.max(0, (tMs - 2400) / 1000);
      const ry = 0.62 + (tMs - 1450) * 0.00065 + easeInOutQuad(Math.min(1, phase4T)) * 1.45;
      const rx = 0.44 + Math.sin(tMs * 0.0012) * 0.14;
      const rz = Math.sin(tMs * 0.0008) * 0.08;

      const transformed = CUBE_VERTICES.map((v) => rotatePoint(v, rx, ry, rz));
      const projected = transformed.map((v) => projectPoint(v, cx, cy, cubeScale, fov));

      // Back volumetric red glow behind cube
      ctx.save();
      const haloR = cubeScale * 2.4;
      const halo = ctx.createRadialGradient(cx, cy, cubeScale * 0.15, cx, cy, haloR);
      halo.addColorStop(0, `rgba(229, 9, 20, ${0.42 * appearAlpha})`);
      halo.addColorStop(0.45, `rgba(229, 9, 20, ${0.14 * appearAlpha})`);
      halo.addColorStop(1, 'rgba(229, 9, 20, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Orbiting 3D crimson energy ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22 + Math.sin(tMs * 0.001) * 0.06);
      ctx.scale(1, 0.32);
      ctx.strokeStyle = `rgba(255, 59, 71, ${0.48 * appearAlpha})`;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = 'rgba(229, 9, 20, 0.85)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, cubeScale * 1.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Sort faces back-to-front by average Z
      const faceList = CUBE_FACES.map((indices) => {
        const v0 = transformed[indices[0]];
        const v1 = transformed[indices[1]];
        const v2 = transformed[indices[2]];
        const v3 = transformed[indices[3]];
        const avgZ = (v0.z + v1.z + v2.z + v3.z) * 0.25;

        // Cross product for backface culling & directional shading
        const ax = v1.x - v0.x;
        const ay = v1.y - v0.y;
        const az = v1.z - v0.z;
        const bx = v3.x - v0.x;
        const by = v3.y - v0.y;
        const bz = v3.z - v0.z;
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        const len = Math.hypot(nx, ny, nz) || 1;
        const nDotLight = (-nx * 0.35 - ny * 0.55 - nz * 0.75) / len;

        return { indices, avgZ, nz, light: clamp01(nDotLight) };
      })
        .filter((f) => f.nz < 0.12) // visible front-facing polygons
        .sort((a, b) => b.avgZ - a.avgZ);

      for (const face of faceList) {
        const pts = face.indices.map((i) => projected[i]);

        // Anthracite metallic face fill
        const shade = Math.round(14 + face.light * 22);
        ctx.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 10}, ${0.92 * appearAlpha})`;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 * appearAlpha})`;
        ctx.lineWidth = 1.25;

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.lineTo(pts[3].x, pts[3].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Draw two nested glowing crimson recessed bevel frames on each face (moodboard signature!)
        const faceCenterX = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
        const faceCenterY = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;

        for (const [inset, alphaMul, lineW] of [
          [0.74, 0.92, 2.1],
          [0.46, 0.55, 1.3],
        ] as const) {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 36, 48, ${alphaMul * appearAlpha})`;
          ctx.lineWidth = lineW;
          ctx.shadowColor = 'rgba(229, 9, 20, 0.95)';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          for (let k = 0; k < 4; k++) {
            const px = faceCenterX + (pts[k].x - faceCenterX) * inset;
            const py = faceCenterY + (pts[k].y - faceCenterY) * inset;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Vertical volumetric crimson laser beam piercing cube center in Phase 4
      const beamAlpha = clamp01((tMs - 2350) / 450) * appearAlpha;
      if (beamAlpha > 0.01) {
        const beamGrad = ctx.createLinearGradient(cx, cy - height * 0.45, cx, cy + height * 0.45);
        beamGrad.addColorStop(0, 'rgba(229, 9, 20, 0)');
        beamGrad.addColorStop(0.5, `rgba(255, 59, 71, ${0.38 * beamAlpha})`);
        beamGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(cx - 1.5, cy - height * 0.45, 3, height * 0.9);
      }

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      const tMs = elapsedMsRef.current;
      const isTransitioning = isTransitioningRef.current;
      const transMs = isTransitioning ? Math.max(0, now - transitionStartRef.current) : 0;
      const transProgress = isTransitioning ? clamp01(transMs / 460) : 0;

      const cx = width * 0.5;
      const cy = height * 0.5;

      // Clear to pure obsidian black (Phase 1 starts 100% black)
      ctx.fillStyle = '#05060A';
      ctx.fillRect(0, 0, width, height);

      // Ambient deep crimson depth gradient after initial power-on
      const ambientAlpha = easeOutCubic(tMs / 600) * (1 - transProgress * 0.85);
      if (ambientAlpha > 0.01) {
        const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.68);
        bgGrad.addColorStop(0, `rgba(229, 9, 20, ${0.15 * ambientAlpha})`);
        bgGrad.addColorStop(0.42, `rgba(90, 8, 16, ${0.08 * ambientAlpha})`);
        bgGrad.addColorStop(1, 'rgba(5, 6, 10, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Dynamic cyberpunk perspective circuit floor (fades in during Phase 2..4)
      const gridAlpha = easeOutCubic((tMs - 450) / 900) * (1 - transProgress);
      drawCircuitGrid(tMs, gridAlpha);

      // Phase 1 (0–500ms): Power-On red ignition core + horizontal digital wake-beam
      if (tMs < 750) {
        const igniteT = clamp01(tMs / 360);
        const fadeT = clamp01((tMs - 260) / 480);
        const pulseAlpha = easeOutCubic(igniteT) * (1 - easeOutCubic(fadeT));

        if (pulseAlpha > 0.01) {
          const r = 24 + easeOutCubic(igniteT) * Math.min(width, height) * 0.34;
          const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          core.addColorStop(0, `rgba(255, 255, 255, ${0.85 * pulseAlpha})`);
          core.addColorStop(0.16, `rgba(255, 59, 71, ${0.75 * pulseAlpha})`);
          core.addColorStop(0.5, `rgba(229, 9, 20, ${0.32 * pulseAlpha})`);
          core.addColorStop(1, 'rgba(229, 9, 20, 0)');
          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();

          // Horizontal cyber power-on beam
          const beamHalfW = easeOutCubic(igniteT) * width * 0.48;
          const lineGrad = ctx.createLinearGradient(cx - beamHalfW, cy, cx + beamHalfW, cy);
          lineGrad.addColorStop(0, 'rgba(229, 9, 20, 0)');
          lineGrad.addColorStop(0.5, `rgba(255, 90, 99, ${0.9 * pulseAlpha})`);
          lineGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');
          ctx.fillStyle = lineGrad;
          ctx.fillRect(cx - beamHalfW, cy - 1.2, beamHalfW * 2, 2.4);
        }
      }

      // Phase 2 Impact Ring (around t = 1220..1680ms when PB fragments snap together)
      if (tMs >= 1180 && tMs <= 1760) {
        const ringT = clamp01((tMs - 1180) / 560);
        const radius = 34 + easeOutCubic(ringT) * Math.min(width, height) * 0.42;
        const alpha = (1 - ringT) * 0.72;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 59, 71, ${alpha})`;
        ctx.lineWidth = 2.2 * (1 - ringT * 0.6);
        ctx.shadowColor = 'rgba(229, 9, 20, 0.9)';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Phase 3 & 4 (1500ms+): Rotating 3D Cyberpunk Cube behind the logo & title
      if (tMs >= 1480) {
        const cubeIn = easeOutCubic((tMs - 1480) / 550);
        const cubeAlpha = cubeIn * (1 - transProgress);
        const cubePullback = (0.82 + cubeIn * 0.18) * (1 - transProgress * 0.28);
        drawCyberCube(cx, cy - (height < 520 ? 6 : 16), tMs, cubeAlpha, cubePullback);
      }

      // Phase 4 (2450ms+): Red laser scanlines sweeping across background
      if (tMs >= 2450 && transProgress < 0.9) {
        const scanAlpha = easeOutCubic((tMs - 2450) / 350) * (1 - transProgress);
        const sweepY = ((tMs * 0.28) % (height + 160)) - 80;
        const scanGrad = ctx.createLinearGradient(0, sweepY - 26, 0, sweepY + 26);
        scanGrad.addColorStop(0, 'rgba(229, 9, 20, 0)');
        scanGrad.addColorStop(0.5, `rgba(229, 9, 20, ${0.24 * scanAlpha})`);
        scanGrad.addColorStop(1, 'rgba(229, 9, 20, 0)');
        ctx.fillStyle = scanGrad;
        ctx.fillRect(0, sweepY - 26, width, 52);

        // Crisp 1px core scanline
        ctx.fillStyle = `rgba(255, 77, 87, ${0.42 * scanAlpha})`;
        ctx.fillRect(0, sweepY, width, 1.2);
      }

      // Dynamic Ember Particles (Phase 1 outward burst -> Phase 2/3 drift -> Phase 4 inward attraction)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of particles) {
        if (!prefersReducedMotion) {
          if (tMs < 2450) {
            // Burst outward with smooth drag + subtle drift
            p.x += p.vx * (dt * 60);
            p.y += p.vy * (dt * 60);
            p.vx *= 0.965;
            p.vy *= 0.965;
            p.angle += p.orbitSpeed * dt;
            p.x += Math.cos(p.angle) * 0.35;
            p.y += Math.sin(p.angle) * 0.35;
          } else {
            // Phase 4: Magnetically drawn toward the center logo/cube
            const dx = cx - p.x;
            const dy = cy - p.y;
            const dist = Math.hypot(dx, dy) || 1;
            const pull = Math.min(3.4, 160 / (dist + 40));
            p.x += (dx / dist) * pull * (dt * 60) + (-dy / dist) * 0.75 * (dt * 60);
            p.y += (dy / dist) * pull * (dt * 60) + (dx / dist) * 0.75 * (dt * 60);
            if (dist < 28) {
              // Respawn at outer perimeter for continuous living stream
              const a = Math.random() * Math.PI * 2;
              const r = Math.min(width, height) * (0.42 + Math.random() * 0.22);
              p.x = cx + Math.cos(a) * r;
              p.y = cy + Math.sin(a) * r;
            }
          }
        }

        const pAlpha = p.alpha * easeOutCubic(tMs / 250) * (1 - transProgress);
        if (pAlpha <= 0.02) continue;

        ctx.fillStyle = p.bright
          ? `rgba(255, 220, 222, ${pAlpha})`
          : `rgba(229, 9, 20, ${pAlpha * 0.9})`;
        ctx.shadowColor = 'rgba(229, 9, 20, 0.85)';
        ctx.shadowBlur = p.bright ? 10 : 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Phase 5 Transition Shockwave Pulse expanding over the entire screen
      if (isTransitioning && transProgress > 0) {
        const maxR = Math.hypot(width, height) * 0.75;
        const waveR = easeOutCubic(transProgress) * maxR;
        const waveAlpha = (1 - transProgress) * 0.92;

        ctx.save();
        ctx.strokeStyle = `rgba(255, 59, 71, ${waveAlpha})`;
        ctx.lineWidth = 4 + (1 - transProgress) * 14;
        ctx.shadowColor = 'rgba(229, 9, 20, 1)';
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle crimson flash wash right at shockwave ignition
        const wash = (1 - easeOutCubic(transProgress)) * 0.22;
        ctx.fillStyle = `rgba(229, 9, 20, ${wash})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [elapsedMsRef, isTransitioningRef, prefersReducedMotion, transitionStartRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}
