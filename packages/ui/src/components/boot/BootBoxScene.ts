import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
} from 'postprocessing';

/**
 * PROJEKT BOX – Ein einziges zentrales 3D-Objekt, eine durchgehende Bewegung.
 *
 * Choreografie auf einer einzigen kontinuierlichen Zeitachse (ms):
 *  Phase 1 (0–1300ms)    – Formation: Dunkler Monolith entsteht aus tiefem Schwarz;
 *                          EINE durchgehende rote Lichtlinie umfährt exakt die Außenkanten.
 *  Phase 2 (1300–2600ms) – Aktivierung: Rote Lichtlinien laufen über die Frontfugen zur Mitte;
 *                          die vier präzisen Frontplatten gleiten kontrolliert auseinander;
 *                          intensives rotes Licht entsteht im Inneren der Box.
 *  Phase 3 (2200–3380ms) – Logo Reveal: Das räumliche PB-Logo gleitet aus dem rot erleuchteten
 *                          Inneren bündig in die Box-Öffnung (fester Bestandteil der Box).
 *  Phase 4 (3100–4480ms) – Brand Reveal: Die Box gleitet in derselben Bewegungsrichtung ruhig
 *                          in den Hintergrund; darunter erscheint gestochen scharf PROJEKT BOX.
 *  Phase 5 (4480–5100ms) – Final State: Ruhiges Halten der fertigen Komposition, dann Übergang.
 */
export const BOOT_TIMELINE = {
  formStart: 60,
  formEnd: 1280,
  traceStart: 200,
  traceEnd: 1440,
  seamStart: 1320,
  seamEnd: 1860,
  openStart: 1780,
  openEnd: 2620,
  logoStart: 2200,
  logoEnd: 3360,
  retreatStart: 3100,
  retreatEnd: 4480,
  wordStart: 3480,
  wordEnd: 4320,
  holdUntil: 5080,
} as const;

// Präzise PB-Markengeometrie (viewBox 512, zentriert um 256, 256):
// P mit klarem Innenraum für das rote Play-Dreieck + vollständiges B mit oberem & unterem Bogen
const LOGO_P =
  'M136 152h86c42 0 70 25 70 62 0 37-28 62-70 62h-48v84h-38V152zm38 32v60h45c20 0 33-11 33-30s-13-30-33-30h-45z';
const LOGO_B =
  'M278 152h54c35 0 58 19 58 49 0 21-12 37-30 44 22 7 36 25 36 49 0 34-26 66-66 66h-84v-68h32v36h48c19 0 31-12 31-29 0-18-13-29-33-29h-34v-30h30c17 0 28-9 28-24 0-15-11-24-28-24h-20c4-11 4-28-12-40z';
const LOGO_PLAY = 'M192 194l38 20-38 20v-40z';
const LOGO_CENTER_X = 264;
const LOGO_CENTER_Y = 256;
const LOGO_SCALE = 1.06 / 236;

const HALF = 1.0;
const OUTER_R = 0.15;
const APERTURE = 0.77;
const APERTURE_R = 0.08;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const progress = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeInOutCubic = (x: number) =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOutQuart = (x: number) => 1 - Math.pow(1 - x, 4);
const easeInOutSine = (x: number) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export interface BootBoxScene {
  update: (tMs: number, exitProgress: number) => void;
  resize: (width: number, height: number) => void;
  getWordmarkAnchor: () => { x: number; y: number };
  dispose: () => void;
}

interface ShutterPlate {
  group: THREE.Group;
  dirX: number;
  dirY: number;
}

function createRoundedRectShape(halfW: number, halfH: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const rad = Math.min(r, halfW * 0.45, halfH * 0.45);
  s.moveTo(-halfW + rad, -halfH);
  s.lineTo(halfW - rad, -halfH);
  s.quadraticCurveTo(halfW, -halfH, halfW, -halfH + rad);
  s.lineTo(halfW, halfH - rad);
  s.quadraticCurveTo(halfW, halfH, halfW - rad, halfH);
  s.lineTo(-halfW + rad, halfH);
  s.quadraticCurveTo(-halfW, halfH, -halfW, halfH - rad);
  s.lineTo(-halfW, -halfH + rad);
  s.quadraticCurveTo(-halfW, -halfH, -halfW + rad, -halfH);
  return s;
}

function createRoundedHolePath(halfW: number, halfH: number, r: number): THREE.Path {
  const pts = createRoundedRectShape(halfW, halfH, r).getPoints(20).reverse();
  const p = new THREE.Path();
  p.setFromPoints(pts);
  return p;
}

function radialTexture(stops: [number, string][], size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSvgExtrusion(d: string, depth: number): THREE.ExtrudeGeometry {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="${d}"/></svg>`;
  const parsed = new SVGLoader().parse(svg);
  const mapVec = (v: THREE.Vector2) =>
    new THREE.Vector2((v.x - LOGO_CENTER_X) * LOGO_SCALE, -(v.y - LOGO_CENTER_Y) * LOGO_SCALE);

  const shapes: THREE.Shape[] = [];
  for (const p of parsed.paths) {
    for (const raw of SVGLoader.createShapes(p)) {
      const extracted = raw.extractPoints(14);
      const s = new THREE.Shape(extracted.shape.map(mapVec));
      for (const h of extracted.holes) {
        s.holes.push(new THREE.Path(h.map(mapVec)));
      }
      shapes.push(s);
    }
  }

  const bevel = 0.01;
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -(depth + bevel));
  return geo;
}

/**
 * Erzeugt EINE einzige geschlossene, mathematisch exakt auf der gefasten Frontkante
 * liegende 3D-Pfadkurve (inkl. präziser Eckradien).
 */
function createExactBezelPerimeterCurve(): THREE.CatmullRomCurve3 {
  const shape2D = createRoundedRectShape(HALF - 0.004, HALF - 0.004, OUTER_R + 0.014);
  const pts2D = shape2D.getSpacedPoints(160);
  const zFront = HALF + 0.004;
  const pts3D = pts2D.map((p) => new THREE.Vector3(p.x, p.y, zFront));
  return new THREE.CatmullRomCurve3(pts3D, true, 'centripetal', 0.1);
}

export function createBootBoxScene(canvas: HTMLCanvasElement): BootBoxScene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);
  // Exaktes Tiefschwarz (#000000 in sRGB)
  renderer.setClearColor(0x000000, 1);
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
  scene.environment = envTexture;

  // ── Konsistente Studio-Beleuchtung: ein fokussiertes Keylight + Rimlight + rotes Box-Innenlicht ──
  const keyLight = new THREE.DirectionalLight(0xf4f7ff, 0);
  keyLight.position.set(-3.4, 4.6, 4.4);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc8d2e8, 0);
  rimLight.position.set(3.2, 2.0, -3.2);
  scene.add(rimLight);

  // Edles tiefdunkles eloxiertes Anthrazit-Schwarz (kein flaches Hellgrau!)
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x08090d,
    roughness: 0.27,
    metalness: 0.78,
    envMapIntensity: 0,
  });

  const cavityMat = new THREE.MeshStandardMaterial({
    color: 0x050508,
    roughness: 0.62,
    metalness: 0.22,
    envMapIntensity: 0.06,
  });

  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x0a0c11,
    roughness: 0.25,
    metalness: 0.76,
    envMapIntensity: 0,
  });

  const box = new THREE.Group();
  scene.add(box);

  // ── 1. Gefastes Monolith-Gehäuse (Frontrahmen + Korpus + Rückwand) ──
  const bezelShape = createRoundedRectShape(HALF - 0.028, HALF - 0.028, OUTER_R);
  bezelShape.holes.push(createRoundedHolePath(APERTURE, APERTURE, APERTURE_R));
  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 20,
  });
  bezelGeo.translate(0, 0, HALF - 0.168);
  box.add(new THREE.Mesh(bezelGeo, outerMat));

  const sleeveShape = createRoundedRectShape(HALF, HALF, OUTER_R + 0.02);
  sleeveShape.holes.push(createRoundedHolePath(APERTURE + 0.03, APERTURE + 0.03, APERTURE_R));
  const sleeveGeo = new THREE.ExtrudeGeometry(sleeveShape, {
    depth: 1.84,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 20,
  });
  sleeveGeo.translate(0, 0, -HALF + 0.02);
  box.add(new THREE.Mesh(sleeveGeo, outerMat));

  // Dunkle Innenwände, damit das rote Kernlicht tief und plastisch im Gehäuse liegt
  const innerLiningShape = createRoundedRectShape(APERTURE + 0.04, APERTURE + 0.04, APERTURE_R);
  innerLiningShape.holes.push(createRoundedHolePath(APERTURE - 0.005, APERTURE - 0.005, APERTURE_R));
  const innerLiningGeo = new THREE.ExtrudeGeometry(innerLiningShape, {
    depth: 1.72,
    bevelEnabled: false,
    curveSegments: 16,
  });
  innerLiningGeo.translate(0, 0, -HALF + 0.08);
  box.add(new THREE.Mesh(innerLiningGeo, cavityMat));

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.76, 0.08), cavityMat);
  backWall.position.z = -HALF + 0.06;
  box.add(backWall);

  // ── 2. Vier präzise Front-Verschlussplatten ──
  const shutterRoot = new THREE.Group();
  box.add(shutterRoot);

  const gap = 0.006;
  const qSize = APERTURE - gap + 0.015;
  const plateGeo = new THREE.BoxGeometry(qSize, qSize, 0.055);
  const shutters: ShutterPlate[] = [];

  for (const [dirX, dirY] of [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, shutterMat);
    group.position.set(
      dirX * (qSize * 0.5 + gap * 0.5),
      dirY * (qSize * 0.5 + gap * 0.5),
      HALF - 0.036
    );
    group.add(plate);
    shutterRoot.add(group);
    shutters.push({ group, dirX, dirY });
  }

  // ── 3. EINE durchgehende rote Außenkanten-Lichtlinie exakt entlang der Frontfase ──
  const perimeterCurve = createExactBezelPerimeterCurve();
  const perimeterGeo = new THREE.TubeGeometry(perimeterCurve, 220, 0.0105, 8, false);
  const totalPerimeterIndices = perimeterGeo.index ? perimeterGeo.index.count : 0;
  perimeterGeo.setDrawRange(0, 0);

  const perimeterMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.6, 0.07, 0.1),
    toneMapped: false,
  });
  box.add(new THREE.Mesh(perimeterGeo, perimeterMat));

  const tipGeo = new THREE.SphereGeometry(0.022, 12, 12);
  const tipMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(6.5, 0.7, 0.75),
    toneMapped: false,
  });
  const traceTip = new THREE.Mesh(tipGeo, tipMat);
  traceTip.visible = false;
  box.add(traceTip);

  // ── 4. Rote Oberflächen-Fugenlinien (laufen in Phase 2 von den Kanten zur Mitte) ──
  const seamBarGeo = new THREE.BoxGeometry(1, 0.012, 0.012);
  const seamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.8, 0.08, 0.12),
    toneMapped: false,
  });
  const seamZ = HALF - 0.005;
  const X_UNIT = new THREE.Vector3(1, 0, 0);

  const seamLines = [
    new THREE.Vector3(-APERTURE, 0, seamZ),
    new THREE.Vector3(APERTURE, 0, seamZ),
    new THREE.Vector3(0, APERTURE, seamZ),
    new THREE.Vector3(0, -APERTURE, seamZ),
  ].map((start) => {
    const end = new THREE.Vector3(0, 0, seamZ);
    const delta = end.clone().sub(start);
    const len = delta.length();
    const dir = delta.normalize();
    const mesh = new THREE.Mesh(seamBarGeo, seamMat);
    mesh.quaternion.setFromUnitVectors(X_UNIT, dir);
    mesh.visible = false;
    box.add(mesh);
    return { mesh, start, dir, len };
  });

  // ── 5. Zentriertes rotes Kernlicht tief im Inneren der Box ──
  const coreGlowTex = radialTexture([
    [0, 'rgba(255, 45, 58, 0.95)'],
    [0.36, 'rgba(229, 9, 20, 0.72)'],
    [0.75, 'rgba(120, 4, 10, 0.22)'],
    [1, 'rgba(229, 9, 20, 0)'],
  ]);
  const coreGlowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 1.52),
    new THREE.MeshBasicMaterial({
      map: coreGlowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  coreGlowPlane.position.z = -HALF + 0.14;
  box.add(coreGlowPlane);

  const cavityLight = new THREE.PointLight(0xe50914, 0, 4.0, 1.8);
  cavityLight.position.set(0, 0, -0.15);
  box.add(cavityLight);

  const forwardSpillLight = new THREE.PointLight(0xe50914, 0, 5.2, 2.1);
  forwardSpillLight.position.set(0, -0.35, 1.45);
  box.add(forwardSpillLight);

  // ── 6. Räumliches PB-Logo (gestochen scharfes Weiß unterhalb der Bloom-Schwelle + HDR-Rot-Dreieck) ──
  const logoGroup = new THREE.Group();

  // Frontfläche klar weiß (~0.82 linear -> #F2F4F8 sRGB, KEIN Überstrahlen/Bloom!),
  // Extrusionsflanken etwas dunkler für echte 3D-Plastizität im roten Gegenlicht
  const logoFrontMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.84, 0.86, 0.9),
    toneMapped: false,
    transparent: true,
    opacity: 0,
  });
  const logoSideMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2b4,
    roughness: 0.35,
    metalness: 0.2,
    envMapIntensity: 0.25,
    transparent: true,
    opacity: 0,
  });
  const logoRedPlayMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.8, 0.08, 0.12),
    toneMapped: false,
    transparent: true,
    opacity: 0,
  });

  const meshP = new THREE.Mesh(buildSvgExtrusion(LOGO_P, 0.14), [logoFrontMat, logoSideMat]);
  const meshB = new THREE.Mesh(buildSvgExtrusion(LOGO_B, 0.14), [logoFrontMat, logoSideMat]);
  const meshPlay = new THREE.Mesh(buildSvgExtrusion(LOGO_PLAY, 0.1), logoRedPlayMat);
  meshPlay.position.z = 0.012;

  logoGroup.add(meshP);
  logoGroup.add(meshB);
  logoGroup.add(meshPlay);
  box.add(logoGroup);

  // ── 7. Tiefschwarzer Studio-Untergrund (nimmt NUR den dezenten roten Lichtschein unter der Box auf) ──
  const floorAlphaTex = radialTexture([
    [0, '#ffffff'],
    [0.32, '#666666'],
    [0.6, '#000000'],
    [1, '#000000'],
  ]);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x020203,
    roughness: 0.34,
    metalness: 0.55,
    envMapIntensity: 0,
    transparent: true,
    alphaMap: floorAlphaTex,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -HALF - 0.004;
  box.add(floor);

  // ── 8. Selektives HDR-Bloom (Schwelle > 1.05: NUR das rote Licht leuchtet, Weiß bleibt messerscharf!) ──
  const composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: dpr < 1.5 ? 4 : 2,
  });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(
    new EffectPass(
      camera,
      new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.08,
        luminanceSmoothing: 0.1,
        intensity: 0.95,
        radius: 0.62,
      })
    )
  );

  let width = 1;
  let height = 1;
  let fitFactor = 1;
  const lookTarget = new THREE.Vector3();
  const anchorVec = new THREE.Vector3();
  const tipPos = new THREE.Vector3();
  const camElev = THREE.MathUtils.degToRad(11.5);

  const resize = (w: number, h: number) => {
    width = Math.max(1, w);
    height = Math.max(1, h);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fitFactor = Math.max(1, 0.85 / camera.aspect);
    if (height < 520 && camera.aspect > 1.2) {
      fitFactor *= 1.15;
    }
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
  };

  const T = BOOT_TIMELINE;

  const update = (tMs: number, exitProgress: number) => {
    const exitK = easeInOutCubic(clamp01(exitProgress));

    // ── Durchgehende, ruhige Kamerabewegung & einheitliche Box-Drehrichtung ──
    const wholeFlow = easeInOutSine(clamp01(tMs / T.holdUntil));
    const retreatK = easeInOutCubic(progress(tMs, T.retreatStart, T.retreatEnd));

    const camDist = (lerp(6.9, 10.1, retreatK) + wholeFlow * 0.4 + exitK * 0.85) * fitFactor;
    const targetY = lerp(0.0, -0.62, retreatK);
    lookTarget.set(0, targetY, 0);

    camera.position.set(
      0,
      lookTarget.y + Math.sin(camElev) * camDist,
      Math.cos(camElev) * camDist
    );
    camera.lookAt(lookTarget);

    const idleDrift = tMs > T.retreatEnd ? Math.sin((tMs - T.retreatEnd) / 1500) * 0.012 : 0;
    box.rotation.y = lerp(-0.56, -0.12, easeInOutSine(clamp01(tMs / T.retreatEnd))) + idleDrift;
    box.rotation.x = lerp(0.05, 0.01, retreatK);

    // ── Phase 1: Formation aus tiefem Schwarz + EINE umlaufende rote Außenkantenlinie ──
    const formK = easeInOutSine(progress(tMs, T.formStart, T.formEnd));
    keyLight.intensity = 1.65 * formK;
    rimLight.intensity = 0.75 * formK;
    outerMat.envMapIntensity = 0.2 * formK;
    shutterMat.envMapIntensity = 0.2 * formK;
    floorMat.envMapIntensity = 0.03 * formK;

    const traceK = easeInOutCubic(progress(tMs, T.traceStart, T.traceEnd));
    const drawCount = Math.floor(totalPerimeterIndices * traceK);
    perimeterGeo.setDrawRange(0, drawCount - (drawCount % 3));

    if (traceK > 0.002 && traceK < 0.998) {
      traceTip.visible = true;
      perimeterCurve.getPointAt(traceK, tipPos);
      traceTip.position.copy(tipPos);
    } else {
      traceTip.visible = false;
    }

    const edgeCalm = lerp(1.0, 0.55, easeInOutSine(progress(tMs, T.logoStart, T.retreatEnd)));
    perimeterMat.color.setRGB(3.6 * edgeCalm, 0.07 * edgeCalm, 0.1 * edgeCalm);

    // ── Phase 2: Rote Linien zur Mitte + kontrolliertes Öffnen der 4 Frontplatten + rotes Innenlicht ──
    const seamK = easeInOutCubic(progress(tMs, T.seamStart, T.seamEnd));
    const seamFade = 1 - easeOutCubic(progress(tMs, T.openStart, T.openStart + 280));

    for (const s of seamLines) {
      const active = seamK > 0.002 && seamFade > 0.01;
      s.mesh.visible = active;
      if (active) {
        const curLen = Math.max(0.001, s.len * seamK);
        s.mesh.scale.x = curLen;
        s.mesh.position.copy(s.start).addScaledVector(s.dir, curLen * 0.5);
      }
    }
    seamMat.color.setRGB(3.8 * seamFade, 0.08 * seamFade, 0.12 * seamFade);

    const openK = easeInOutCubic(progress(tMs, T.openStart, T.openEnd));
    const recessK = easeOutCubic(progress(tMs, T.openStart, T.openStart + 220));
    const slideK = easeInOutCubic(progress(tMs, T.openStart + 90, T.openEnd));

    for (const sh of shutters) {
      const basePosX = sh.dirX * (qSize * 0.5 + gap * 0.5);
      const basePosY = sh.dirY * (qSize * 0.5 + gap * 0.5);
      const slideOffset = slideK * (qSize * 0.98);
      sh.group.position.set(
        basePosX + sh.dirX * slideOffset,
        basePosY + sh.dirY * slideOffset,
        HALF - 0.036 - recessK * 0.08
      );
      const shrink = 1 - slideK * 0.96;
      sh.group.scale.set(shrink, shrink, 1);
      sh.group.visible = openK < 0.995;
    }

    const holdBreath = tMs > T.retreatEnd ? Math.sin((tMs - T.retreatEnd) / 950) * 0.04 : 0;
    const innerGlowK = easeInOutSine(progress(tMs, T.openStart - 80, T.openEnd)) * (1 + holdBreath);
    cavityLight.intensity = 14.0 * innerGlowK;
    forwardSpillLight.intensity = 4.2 * innerGlowK;
    const glowMat = coreGlowPlane.material as THREE.MeshBasicMaterial;
    const gVal = 1.65 * innerGlowK;
    glowMat.color.setRGB(gVal, gVal, gVal);

    // ── Phase 3: PB-Logo gleitet aus dem Inneren bündig in die Öffnung der Box ──
    const logoK = easeOutQuart(progress(tMs, T.logoStart, T.logoEnd));
    const logoVis = easeOutCubic(progress(tMs, T.logoStart, T.logoStart + 380));
    logoGroup.position.z = lerp(-0.62, HALF - 0.028, logoK);
    logoGroup.scale.setScalar(lerp(0.86, 1.0, logoK));

    logoFrontMat.opacity = logoVis;
    logoFrontMat.transparent = logoVis < 0.999;
    logoSideMat.opacity = logoVis;
    logoSideMat.transparent = logoVis < 0.999;

    logoRedPlayMat.opacity = logoVis;
    logoRedPlayMat.transparent = logoVis < 0.999;

    composer.render();
  };

  const getWordmarkAnchor = () => {
    anchorVec.set(0, -HALF - 0.48, 0);
    box.localToWorld(anchorVec);
    anchorVec.project(camera);
    return {
      x: (anchorVec.x * 0.5 + 0.5) * width,
      y: (-anchorVec.y * 0.5 + 0.5) * height,
    };
  };

  const dispose = () => {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.alphaMap?.dispose();
          m.dispose();
        }
      }
    });
    envTexture.dispose();
    pmrem.dispose();
    composer.dispose();
    renderer.dispose();
  };

  return { update, resize, getWordmarkAnchor, dispose };
}
