import React, { useEffect, useRef } from 'react';
import { soundPlayer } from '../audio/soundPlayer';
import { resolveBreakfastFoodKind, resolveBunnyStagePlan, type ResolvedBunnyStagePlan } from './bunny/allDayMapping';
import { BASE_CLIPS, MORNING_ACTIONS } from './bunny/clips';
import { drawGuestAnimal } from './bunny/guestAnimals';
import {
  type ClayHomeRoomId,
  createClayHomeEngine,
  GARDEN_BUNNY_START,
  GARDEN_GUEST_START,
  GARDEN_PLAY_BOUNDS,
  GARDEN_YARN_START,
  resolveClayRoomForStage,
  SCHOOL_HOMECOMING_GUEST_PATH,
  SCHOOL_HOMECOMING_TO_GARDEN_PATH,
  SCHOOL_HOMECOMING_TO_HOUSE_START,
  shouldStayInCurrentRoomOnBoard,
} from './bunny/homeClay3d';
import {
  clamp,
  createPoseSmoother,
  DEG,
  drawBunny,
  lerp,
  ss,
  TAU,
  wrap,
} from './bunny/rigEngine';
import { createStarlightFxController } from './bunny/starlightFx';
import {
  buildSceneProps,
  computeBusCinema,
  drawCinematicBus,
  drawHoppingBackpack,
  drawStageBackground,
  drawYarnBall,
} from './bunny/stageProps';
import type { BaseClipId, DoudouBunnySceneProps, HeldFoodSpec, Pose, StarlightTier } from './bunny/types';

export type { SpecialSceneMode } from './bunny/types';

interface StageMetrics {
  w: number;
  h: number;
  isPortrait: boolean;
  isShortLandscape: boolean;
  visibleW: number;
  visibleH: number;
  homeX: number;
  homeY: number;
  baseScale: number;
}

type GardenSpecialClip = 'none' | 'purr360' | 'roll' | 'spinFall' | 'pawLeft' | 'pawRight';

interface GardenYarnState {
  active: boolean;
  /** World XZ meters inside GARDEN_PLAY_BOUNDS (3D mode) or clamped 2D fallback coords */
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotX: number;
  rotZ: number;
  dragging: boolean;
  pointerId: number | null;
  lastWx: number;
  lastWz: number;
  lastPx: number;
  lastTime: number;
  wiggleEnergy: number;
  lastDirX: number;
  tail: Array<{ x: number; z: number }>;
}

interface GardenActorState {
  x: number;
  z: number;
  yaw: number;
  runCycle: number;
  idleClock: number;
  specialClip: GardenSpecialClip;
  specialClock: number;
  pendingClip: GardenSpecialClip;
  pendingDelay: number;
  pawToggle: boolean;
  mouthFlash: number;
}

const GARDEN_BALL_PAD = 0.19;
const GARDEN_PET_PAD = 0.34;

function clampGardenBall(x: number, z: number): { x: number; z: number } {
  return {
    x: clamp(x, GARDEN_PLAY_BOUNDS.minX + GARDEN_BALL_PAD, GARDEN_PLAY_BOUNDS.maxX - GARDEN_BALL_PAD),
    z: clamp(z, GARDEN_PLAY_BOUNDS.minZ + GARDEN_BALL_PAD, GARDEN_PLAY_BOUNDS.maxZ - GARDEN_BALL_PAD),
  };
}

function clampGardenPet(x: number, z: number): { x: number; z: number } {
  return {
    x: clamp(x, GARDEN_PLAY_BOUNDS.minX + GARDEN_PET_PAD, GARDEN_PLAY_BOUNDS.maxX - GARDEN_PET_PAD),
    z: clamp(z, GARDEN_PLAY_BOUNDS.minZ + GARDEN_PET_PAD, GARDEN_PLAY_BOUNDS.maxZ - GARDEN_PET_PAD),
  };
}

function drawFallbackGardenBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  visibleW: number,
  visibleH: number
): { minX: number; maxX: number; minY: number; maxY: number } {
  const sky = ctx.createLinearGradient(0, 0, 0, visibleH * 0.42);
  sky.addColorStop(0, '#D7EEFD');
  sky.addColorStop(1, '#FFF8E6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const grassTop = Math.round(visibleH * 0.28);
  const grassGrad = ctx.createLinearGradient(0, grassTop, 0, h);
  grassGrad.addColorStop(0, '#A5DC82');
  grassGrad.addColorStop(1, '#84C56A');
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, grassTop, w, h - grassTop);

  // Cute white picket fence along the top edge of the lawn
  ctx.fillStyle = '#FFFDF9';
  ctx.strokeStyle = '#D7C4AB';
  ctx.lineWidth = 1.4;
  ctx.fillRect(0, grassTop - 22, visibleW + 40, 7);
  ctx.fillRect(0, grassTop - 9, visibleW + 40, 7);
  for (let fx = 10; fx < visibleW + 30; fx += 24) {
    ctx.beginPath();
    ctx.roundRect(fx, grassTop - 32, 11, 34, [5, 5, 0, 0]);
    ctx.fill();
    ctx.stroke();
  }

  return {
    minX: 48,
    maxX: Math.max(120, visibleW - 48),
    minY: grassTop + 38,
    maxY: Math.max(grassTop + 90, visibleH - 36),
  };
}

function computeStageMetrics(w: number, h: number): StageMetrics {
  const isPortrait = h > w;
  const isShortLandscape = !isPortrait && h <= 500;
  if (isPortrait) {
    const islandH = h <= 720 ? h * 0.61 : h * 0.56;
    const visibleH = Math.max(210, h - islandH);
    const visibleW = w;
    const homeX = w * 0.5;
    const homeY = visibleH * 0.78;
    const baseScale = clamp(Math.min(visibleW / 236, visibleH / 220), 0.96, 1.98);
    return { w, h, isPortrait, isShortLandscape, visibleW, visibleH, homeX, homeY, baseScale };
  }
  const islandW = isShortLandscape
    ? Math.min(w * 0.47, 380) + 18
    : Math.min(w * 0.41, 456) + 28;
  const visibleW = Math.max(260, w - islandW);
  const visibleH = h;
  const homeX = visibleW * 0.5;
  const homeY = isShortLandscape ? h * 0.75 : h * 0.705;
  const baseScale = clamp(Math.min(visibleW / 216, visibleH / 224), 1.05, 2.34);
  return { w, h, isPortrait, isShortLandscape, visibleW, visibleH, homeX, homeY, baseScale };
}

function planSignature(plan: ResolvedBunnyStagePlan): string {
  return `${plan.mode}:${plan.morningActionId ?? plan.baseClipId ?? ''}:${plan.propKind}:${plan.eatStage}`;
}

/**
 * Applies a warm, non-disruptive in-room reaction directly onto Guaiguai Bunny's live 3D pose
 * when a starlight courier arrives inside her 3D room (she NEVER flies out onto the UI card!).
 * Returns an optional world-meter vertical bounce lift.
 */
function applyInRoomStarlightReaction(
  pose: Pose,
  tier: StarlightTier,
  u: number,
  isTraveling: boolean,
  isSeatedOrTucked: boolean
): number {
  const env = ss(0, 0.16, u) * (1 - ss(0.68, 1, u));
  if (env <= 0.005) return 0;

  if (isTraveling) {
    // While hopping along hallways, layer a bright beaming smile & perky ears without breaking stride
    pose.eyes.happy = Math.max(pose.eyes.happy, env);
    pose.earL.pitch = lerp(pose.earL.pitch, 0.08, env * 0.55);
    pose.earR.pitch = lerp(pose.earR.pitch, 0.08, env * 0.55);
    pose.tail.wave = Math.max(pose.tail.wave, 0.45 * env);
    return 0;
  }

  if (tier === 'complete') {
    const doubleBounce = Math.abs(Math.sin(u * Math.PI * 2));
    const cheerArc = Math.sin(u * Math.PI);
    pose.eyes.happy = Math.max(pose.eyes.happy, clamp(env * 1.15, 0, 1));
    pose.mouth.open = Math.max(pose.mouth.open, 0.24 * cheerArc);
    pose.chest.y += 4.2 * cheerArc;
    pose.head.y += 5.5 * cheerArc;
    pose.head.pitch -= 8 * DEG * cheerArc;
    pose.head.roll += Math.sin(u * TAU * 1.5) * 10 * DEG * env;
    pose.earL.pitch = lerp(pose.earL.pitch, 0.04, env * 0.85);
    pose.earR.pitch = lerp(pose.earR.pitch, 0.04, env * 0.85);
    pose.earL.splay += 0.18 * cheerArc;
    pose.earR.splay += 0.18 * cheerArc;
    // Joyful raised two-paw cheer!
    pose.legFL.y += 18 * cheerArc;
    pose.legFR.y += 18 * cheerArc;
    pose.legFL.z += 5 * cheerArc;
    pose.legFR.z += 5 * cheerArc;
    pose.legFL.curl = Math.max(pose.legFL.curl, 0.35 * cheerArc);
    pose.legFR.curl = Math.max(pose.legFR.curl, 0.35 * cheerArc);
    pose.tail.wave = Math.max(pose.tail.wave, 0.72 * env);
    pose.tail.phase += u * TAU * 3;
    pose.fx.hearts = Math.max(pose.fx.hearts || 0, 0.65 * env);
    pose.fx.phase = u;
    return doubleBounce * (isSeatedOrTucked ? 0.022 : 0.072);
  }

  if (tier === 'wake') {
    const hop = Math.sin(u * Math.PI);
    pose.eyes.happy = Math.max(pose.eyes.happy, env);
    pose.mouth.open = Math.max(pose.mouth.open, 0.18 * hop);
    pose.chest.y += 3.0 * hop;
    pose.head.y += 4.2 * hop;
    pose.head.pitch -= 7 * DEG * hop;
    pose.head.roll += Math.sin(u * TAU) * 7 * DEG * env;
    pose.earL.pitch = lerp(pose.earL.pitch, 0.05, env * 0.8);
    pose.earR.pitch = lerp(pose.earR.pitch, 0.05, env * 0.8);
    pose.legFL.y += 11 * hop;
    pose.legFR.y += 11 * hop;
    pose.tail.wave = Math.max(pose.tail.wave, 0.55 * env);
    return hop * (isSeatedOrTucked ? 0.018 : 0.052);
  }

  // 'light': crisp, adorable head-nod + ear-perk acknowledgement without disrupting current task
  const nodWave = Math.sin(u * Math.PI);
  pose.eyes.happy = Math.max(pose.eyes.happy, env * 0.88);
  pose.head.y += 2.2 * nodWave;
  pose.head.pitch += Math.sin(u * TAU) * 8 * DEG * env;
  pose.head.roll += 6 * DEG * nodWave;
  pose.earL.pitch = lerp(pose.earL.pitch, 0.06, env * 0.7);
  pose.earR.pitch = lerp(pose.earR.pitch, 0.06, env * 0.7);
  pose.earR.splay += 0.22 * nodWave;
  pose.tail.wave = Math.max(pose.tail.wave, 0.35 * env);
  return nodWave * (isSeatedOrTucked ? 0.012 : 0.032);
}

/**
 * Full-bleed Soft-Clay 3D Real-Home Dollhouse + Original Volumetric Guaiguai Bunny Stage.
 * - Background Canvas (z-index: 0): True 3D warm storybook soft-clay diorama of the family's real home
 *   (Master Bedroom, Master Bathroom, Living Room, Dining Room, Entryway, Courtyard Garden & School Bus),
 *   supporting free 360° drag rotation & pinch/wheel zoom, smooth room focus glides, real 3D warm reaction
 *   lighting/halos, and the original volumetric Guaiguai Bunny rendered onto a live 3D depth-tested billboard.
 * - Overlay Canvas (z-index: 5, pointer-events: none): Renders luminous homing starlight couriers curving
 *   from pressed buttons right into Guaiguai Bunny's 3D room, plus soft bokeh sparkle & celebration emblems.
 */
const REVERSED_GUEST_HOMECOMING_PATH: ReadonlyArray<readonly [number, number]> = [
  ...SCHOOL_HOMECOMING_GUEST_PATH,
].reverse();

function samplePolyline(
  pts: ReadonlyArray<readonly [number, number]>,
  uRaw: number
): { x: number; z: number; yaw: number } {
  const u = clamp(uRaw, 0, 1);
  if (pts.length === 0) return { x: 0, z: 0, yaw: 0 };
  if (pts.length === 1) return { x: pts[0][0], z: pts[0][1], yaw: 0 };
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(len);
    total += len;
  }
  if (total < 1e-4) return { x: pts[0][0], z: pts[0][1], yaw: 0 };
  let target = u * total;
  for (let i = 0; i < segLens.length; i += 1) {
    const len = segLens[i];
    if (target <= len || i === segLens.length - 1) {
      const t = len > 1e-4 ? clamp(target / len, 0, 1) : 1;
      const dx = pts[i + 1][0] - pts[i][0];
      const dz = pts[i + 1][1] - pts[i][1];
      return {
        x: lerp(pts[i][0], pts[i + 1][0], t),
        z: lerp(pts[i][1], pts[i + 1][1], t),
        yaw: Math.atan2(dx, dz),
      };
    }
    target -= len;
  }
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  return { x: last[0], z: last[1], yaw: Math.atan2(last[0] - prev[0], last[1] - prev[1]) };
}

export const DoudouBunnyScene: React.FC<DoudouBunnySceneProps> = (props) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef<DoudouBunnySceneProps>(props);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  propsRef.current = props;

  useEffect(() => {
    wakeLoopRef.current?.();
  });

  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!bgCanvas || !overlayCanvas) return;

    const ovCtx = overlayCanvas.getContext('2d');
    if (!ovCtx) return;

    let rafId = 0;
    let isLoopRunning = false;
    let pendingImmediateWake = true;
    let currentFrameTier: 'high60' | 'calm24' | 'dormant15' = 'high60';
    let lastTs = performance.now();
    let overlayDirty = false;

    let stepFrameRef: FrameRequestCallback | null = null;
    const wakeRenderLoop = () => {
      pendingImmediateWake = true;
      currentFrameTier = 'high60';
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (!isLoopRunning && stepFrameRef) {
        isLoopRunning = true;
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(stepFrameRef);
      }
    };
    wakeLoopRef.current = wakeRenderLoop;

    // Initialize true 3D Soft-Clay Home Engine on bgCanvas (or safe 2D fallback if WebGL unavailable)
    const clayEngine = createClayHomeEngine(bgCanvas, wakeRenderLoop);
    const fallbackBgCtx = clayEngine ? null : bgCanvas.getContext('2d');
    if (!clayEngine && !fallbackBgCtx) return;

    const smoother = createPoseSmoother();
    const guestSmoother = createPoseSmoother();
    let metrics = computeStageMetrics(window.innerWidth, window.innerHeight);

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      metrics = computeStageMetrics(w, h);

      overlayCanvas.width = Math.max(1, Math.round(w * dpr));
      overlayCanvas.height = Math.max(1, Math.round(h * dpr));
      overlayCanvas.style.width = `${w}px`;
      overlayCanvas.style.height = `${h}px`;
      ovCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (clayEngine) {
        bgCanvas.style.width = `${w}px`;
        bgCanvas.style.height = `${h}px`;
        clayEngine.resize(w, h, metrics.visibleW, metrics.visibleH);
      } else if (fallbackBgCtx) {
        bgCanvas.width = Math.max(1, Math.round(w * dpr));
        bgCanvas.height = Math.max(1, Math.round(h * dpr));
        bgCanvas.style.width = `${w}px`;
        bgCanvas.style.height = `${h}px`;
        fallbackBgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      overlayDirty = true;
      wakeRenderLoop();
    };
    resize();
    window.addEventListener('resize', resize);

    // Core animation & physical garment continuity state
    const initialPlan = resolveBunnyStagePlan(propsRef.current);
    let settledPlan: ResolvedBunnyStagePlan = initialPlan;
    let settledKey = planSignature(initialPlan);
    let settledClayRoomId: ClayHomeRoomId = resolveClayRoomForStage({
      propKind: initialPlan.propKind,
      isNightDim: Boolean(propsRef.current.isNightDim),
      isRewardPlay: Boolean(propsRef.current.rewardPlayActive),
      specialMode: propsRef.current.specialMode,
    });
    let settledSleepInMasterBed =
      propsRef.current.specialMode === 'night_sleep' ||
      propsRef.current.specialMode === 'wake_ready' ||
      initialPlan.propKind === 'wakeup_bed';
    let wasClayTraveling = false;
    let travelHopCycle = 0;
    let actionClock = 0;
    let alreadyDressedInRun = false;
    let alreadyHattedInRun = false;
    let wearingVest = initialPlan.morningActionId === 'dress_1' ? false : initialPlan.targetVest;
    let wearingHat = initialPlan.morningActionId === 'shoes_1' ? false : initialPlan.targetHat;

    let wakeClipRemaining = 0;
    let lastAlertPulseId = propsRef.current.alertPulseId ?? 0;
    let alertPulseRemaining = 0;
    let alertPulseClock = 0;

    // Live projected screen anchors of Doudou Bunny, Guest Friend & 3D Yarn Ball in the 3D scene
    let liveScreenX = metrics.homeX;
    let liveScreenY = metrics.homeY;
    let liveScreenScale = metrics.baseScale;
    let liveGuestScreenX: number | null = null;
    let liveGuestScreenY: number | null = null;
    let liveYarnScreenX: number | null = null;
    let liveYarnScreenY: number | null = null;

    // Starlight courier & in-room volumetric bunny reaction state (bunny ALWAYS stays inside her 3D home!)
    let lastPatId = propsRef.current.patCommand?.id ?? 0;
    const starlightFx = createStarlightFxController();
    let inRoomReact: { tier: StarlightTier; age: number; dur: number } | null = null;
    let lastReactTriggerMs = 0;

    const triggerInRoomBunnyReaction = (tier: StarlightTier) => {
      const nowMs = performance.now();
      // Gentle anti-spam throttle while still letting a stronger tier ('complete'/'wake') upgrade a 'light' nod
      if (
        inRoomReact &&
        nowMs - lastReactTriggerMs < 240 &&
        tier === inRoomReact.tier
      ) {
        return;
      }
      lastReactTriggerMs = nowMs;
      inRoomReact = {
        tier,
        age: 0,
        dur: tier === 'complete' ? 0.72 : tier === 'wake' ? 0.62 : 0.48,
      };
      clayEngine?.triggerReactionGlow(tier);
    };

    let speechSmooth = 0;

    // Afternoon 2-minute 3D Courtyard Garden playground state (zero wall/sofa clipping!)
    let prevRewardActive = Boolean(propsRef.current.rewardPlayActive);
    let gardenPhase:
      | 'inactive'
      | 'homecoming_together'
      | 'playing'
      | 'farewell'
      | 'returning_home'
      | 'lieDown' = prevRewardActive ? 'homecoming_together' : 'inactive';
    let gardenPhaseClock = 0;
    let gardenBatCooldown = 0;
    let lastBatter: 'bunny' | 'guest' = 'guest';

    const gBunny: GardenActorState = {
      x: GARDEN_BUNNY_START[0],
      z: GARDEN_BUNNY_START[1],
      yaw: -0.95,
      runCycle: 0,
      idleClock: 0,
      specialClip: 'none',
      specialClock: 0,
      pendingClip: 'none',
      pendingDelay: 0,
      pawToggle: false,
      mouthFlash: 0,
    };

    const gGuest: GardenActorState = {
      x: GARDEN_GUEST_START[0],
      z: GARDEN_GUEST_START[1],
      yaw: 1.05,
      runCycle: 0,
      idleClock: 0,
      specialClip: 'none',
      specialClock: 0,
      pendingClip: 'none',
      pendingDelay: 0,
      pawToggle: false,
      mouthFlash: 0,
    };

    const yarn: GardenYarnState = {
      active: false,
      x: GARDEN_YARN_START[0],
      z: GARDEN_YARN_START[1],
      vx: 0,
      vz: 0,
      rotX: 0,
      rotZ: 0,
      dragging: false,
      pointerId: null,
      lastWx: GARDEN_YARN_START[0],
      lastWz: GARDEN_YARN_START[1],
      lastPx: 0,
      lastTime: 0,
      wiggleEnergy: 0,
      lastDirX: 0,
      tail: Array.from({ length: 8 }, (_, idx) => ({
        x: GARDEN_YARN_START[0] + idx * 0.09,
        z: GARDEN_YARN_START[1] + idx * 0.04,
      })),
    };

    const resetGardenActors = () => {
      gBunny.x = GARDEN_BUNNY_START[0];
      gBunny.z = GARDEN_BUNNY_START[1];
      gBunny.yaw = -0.95;
      gBunny.specialClip = 'none';
      gBunny.pendingClip = 'none';
      gBunny.pendingDelay = 0;

      gGuest.x = GARDEN_GUEST_START[0];
      gGuest.z = GARDEN_GUEST_START[1];
      gGuest.yaw = 1.05;
      gGuest.specialClip = 'none';
      gGuest.pendingClip = 'none';
      gGuest.pendingDelay = 0;
      gGuest.mouthFlash = 0;

      yarn.x = GARDEN_YARN_START[0];
      yarn.z = GARDEN_YARN_START[1];
      yarn.vx = 0;
      yarn.vz = 0;
      yarn.rotX = 0;
      yarn.rotZ = 0;
      yarn.dragging = false;
      yarn.pointerId = null;
      yarn.wiggleEnergy = 0;
      yarn.tail = Array.from({ length: 8 }, (_, idx) => ({
        x: yarn.x + idx * 0.09,
        z: yarn.z + idx * 0.04,
      }));
      gardenBatCooldown = 0.45;
      guestSmoother.reset();
    };

    // Fallback 2D coordinate conversion when WebGL is unavailable
    const fallbackBounds = () => {
      const grassTop = Math.round(metrics.visibleH * 0.28);
      return {
        minX: 48,
        maxX: Math.max(120, metrics.visibleW - 48),
        minY: grassTop + 38,
        maxY: Math.max(grassTop + 90, metrics.visibleH - 36),
      };
    };

    const gardenWorldToFallback2D = (wx: number, wz: number) => {
      const fb = fallbackBounds();
      const ux = (wx - GARDEN_PLAY_BOUNDS.minX) / (GARDEN_PLAY_BOUNDS.maxX - GARDEN_PLAY_BOUNDS.minX);
      const uz = (wz - GARDEN_PLAY_BOUNDS.minZ) / (GARDEN_PLAY_BOUNDS.maxZ - GARDEN_PLAY_BOUNDS.minZ);
      return {
        x: lerp(fb.minX, fb.maxX, clamp(ux, 0, 1)),
        y: lerp(fb.minY, fb.maxY, clamp(uz, 0, 1)),
      };
    };

    const clientToGardenWorld = (clientX: number, clientY: number): { x: number; z: number } | null => {
      if (clayEngine) {
        const hit = clayEngine.projectScreenToGardenGround(clientX, clientY);
        if (!hit) return null;
        return clampGardenBall(hit.x, hit.z);
      }
      const rect = bgCanvas.getBoundingClientRect();
      const fb = fallbackBounds();
      const px = clamp(clientX - rect.left, fb.minX, fb.maxX);
      const py = clamp(clientY - rect.top, fb.minY, fb.maxY);
      const ux = (px - fb.minX) / Math.max(1, fb.maxX - fb.minX);
      const uz = (py - fb.minY) / Math.max(1, fb.maxY - fb.minY);
      return clampGardenBall(
        lerp(GARDEN_PLAY_BOUNDS.minX, GARDEN_PLAY_BOUNDS.maxX, ux),
        lerp(GARDEN_PLAY_BOUNDS.minZ, GARDEN_PLAY_BOUNDS.maxZ, uz)
      );
    };

    // Pointer listeners on bgCanvas for the 2-minute 3D Courtyard Garden playground
    const onPointerDown = (e: PointerEvent) => {
      wakeRenderLoop();
      if (gardenPhase !== 'playing') return;
      const rect = bgCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (px > metrics.visibleW || py > metrics.visibleH) return;

      const cur = propsRef.current;
      const curGuestId = cur.guestId ?? 'orange_cat';

      const dYarn =
        liveYarnScreenX !== null && liveYarnScreenY !== null
          ? Math.hypot(px - liveYarnScreenX, py - liveYarnScreenY)
          : Infinity;
      const dBunny = Math.hypot(px - liveScreenX, py - (liveScreenY - 26 * liveScreenScale));
      const dGuest =
        liveGuestScreenX !== null && liveGuestScreenY !== null
          ? Math.hypot(px - liveGuestScreenX, py - liveGuestScreenY)
          : Infinity;

      const worldPt = clientToGardenWorld(e.clientX, e.clientY);

      if (dYarn <= 52 && worldPt) {
        yarn.dragging = true;
        yarn.pointerId = e.pointerId;
        yarn.lastWx = worldPt.x;
        yarn.lastWz = worldPt.z;
        yarn.lastPx = px;
        yarn.lastTime = performance.now();
        yarn.vx = 0;
        yarn.vz = 0;
        try {
          bgCanvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      } else if (dGuest <= 54 * clamp(liveScreenScale, 0.9, 1.5) && dGuest <= dBunny) {
        gGuest.specialClip = 'purr360';
        gGuest.specialClock = 0;
        gGuest.mouthFlash = 0.45;
        guestSmoother.trigger(0.18);
        starlightFx.emitLocalBloom(px, py, 'complete');
        cur.onGuestInteraction?.(curGuestId);
      } else if (dBunny <= 58 * clamp(liveScreenScale, 0.9, 1.5)) {
        gBunny.specialClip = 'purr360';
        gBunny.specialClock = 0;
        smoother.trigger(0.18);
        starlightFx.emitLocalBloom(px, py, 'complete');
        cur.onRewardInteraction?.('pet');
      } else if (worldPt) {
        const dx = worldPt.x - yarn.x;
        const dz = worldPt.z - yarn.z;
        const dist = Math.hypot(dx, dz) || 1;
        const spd = clamp(dist * 2.1, 1.6, 4.4);
        yarn.vx = (dx / dist) * spd;
        yarn.vz = (dz / dist) * spd;
        starlightFx.emitLocalBloom(px, py, 'light');
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (gardenPhase !== 'playing' || !yarn.dragging || yarn.pointerId !== e.pointerId) return;
      wakeRenderLoop();
      const worldPt = clientToGardenWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      const rect = bgCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const now = performance.now();
      const dtSec = Math.max(0.008, (now - yarn.lastTime) * 0.001);
      const dwx = worldPt.x - yarn.lastWx;
      const dwz = worldPt.z - yarn.lastWz;
      const dpx = px - yarn.lastPx;

      yarn.vx = clamp(dwx / dtSec, -7.5, 7.5);
      yarn.vz = clamp(dwz / dtSec, -7.5, 7.5);
      yarn.x = worldPt.x;
      yarn.z = worldPt.z;
      yarn.rotZ -= dwx * 5.8;
      yarn.rotX += dwz * 5.8;

      if (Math.abs(dpx) > 7) {
        const dir = dpx > 0 ? 1 : -1;
        if (yarn.lastDirX !== 0 && dir !== yarn.lastDirX) {
          yarn.wiggleEnergy = Math.min(6, yarn.wiggleEnergy + 1.35);
          const worldSpd = Math.hypot(yarn.vx, yarn.vz);
          if (yarn.wiggleEnergy >= 4.2 && gBunny.specialClip === 'none') {
            const clipKind: GardenSpecialClip = worldSpd > 3.6 ? 'spinFall' : 'roll';
            gBunny.specialClip = clipKind;
            gBunny.specialClock = 0;
            if (gGuest.specialClip === 'none') {
              gGuest.pendingClip = clipKind;
              gGuest.pendingDelay = 0.16;
            }
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.16);
            propsRef.current.onRewardInteraction?.(clipKind === 'spinFall' ? 'dizzy' : 'roll');
          } else if (yarn.wiggleEnergy >= 2.3 && gBunny.specialClip === 'none' && worldSpd < 2.6) {
            gBunny.specialClip = 'purr360';
            gBunny.specialClock = 0;
            if (gGuest.specialClip === 'none') {
              gGuest.pendingClip = 'purr360';
              gGuest.pendingDelay = 0.18;
            }
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.18);
            propsRef.current.onRewardInteraction?.('pet');
          }
        }
        yarn.lastDirX = dir;
      }

      yarn.lastWx = worldPt.x;
      yarn.lastWz = worldPt.z;
      yarn.lastPx = px;
      yarn.lastTime = now;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!yarn.dragging || yarn.pointerId !== e.pointerId) return;
      yarn.dragging = false;
      yarn.pointerId = null;
      const speed = Math.hypot(yarn.vx, yarn.vz);
      if (speed > 3.4 && gBunny.specialClip === 'none') {
        gBunny.specialClip = 'roll';
        gBunny.specialClock = 0;
        if (gGuest.specialClip === 'none') {
          gGuest.pendingClip = 'roll';
          gGuest.pendingDelay = 0.18;
        }
        smoother.trigger(0.15);
        propsRef.current.onRewardInteraction?.('roll');
      }
      try {
        bgCanvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    bgCanvas.addEventListener('pointerdown', onPointerDown);
    bgCanvas.addEventListener('pointermove', onPointerMove);
    bgCanvas.addEventListener('pointerup', onPointerUp);
    bgCanvas.addEventListener('pointercancel', onPointerUp);

    const renderOverlayIfNeeded = (
      dt: number,
      liveTarget: { x: number; y: number; scale: number } | null
    ) => {
      if (starlightFx.isActive()) {
        ovCtx.clearRect(0, 0, metrics.w, metrics.h);
        starlightFx.stepAndRender(ovCtx, dt, liveTarget);
        overlayDirty = true;
      } else if (overlayDirty) {
        ovCtx.clearRect(0, 0, metrics.w, metrics.h);
        overlayDirty = false;
      }
    };

    const stepFrame = (nowTs: number) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        rafId = 0;
        isLoopRunning = false;
        return;
      }

      const cur = propsRef.current;
      const hasUrgentPropChange =
        Boolean(cur.rewardPlayActive) !== prevRewardActive ||
        Boolean(cur.patCommand && cur.patCommand.id !== lastPatId) ||
        Boolean(cur.alertPulseId && cur.alertPulseId !== lastAlertPulseId) ||
        soundPlayer.isSpeaking();

      const minIntervalMs =
        pendingImmediateWake || hasUrgentPropChange || currentFrameTier === 'high60'
          ? 15.5
          : currentFrameTier === 'calm24'
          ? 40.5
          : 65.0;

      if (nowTs - lastTs < minIntervalMs) {
        rafId = window.requestAnimationFrame(stepFrame);
        return;
      }

      const dt = clamp((nowTs - lastTs) * 0.001, 1 / 240, 0.1);
      lastTs = nowTs;
      pendingImmediateWake = false;

      const coatId = cur.coatId ?? 'sakura';
      const guestId = cur.guestId ?? 'orange_cat';
      const outfitId = cur.outfitId ?? 'sunny_cardigan';
      const dinnerVariantId = cur.dinnerVariantId ?? 'pumpkin_riceball';
      const foodKind = resolveBreakfastFoodKind(cur.breakfastId);
      const isNightDim = Boolean(cur.isNightDim);
      const rewardActive = Boolean(cur.rewardPlayActive);
      const desiredPlan = resolveBunnyStagePlan(cur);
      const desiredKey = planSignature(desiredPlan);

      // 1. Handle Afternoon 2-Minute Courtyard Garden Playground lifecycle
      if (rewardActive !== prevRewardActive) {
        prevRewardActive = rewardActive;
        if (rewardActive) {
          alertPulseRemaining = 0;
          wakeClipRemaining = 0;
          inRoomReact = null;
          resetGardenActors();
          if (clayEngine) {
            gardenPhase = 'homecoming_together';
            gardenPhaseClock = 0;
            gBunny.x = SCHOOL_HOMECOMING_TO_GARDEN_PATH[0][0];
            gBunny.z = SCHOOL_HOMECOMING_TO_GARDEN_PATH[0][1];
            gBunny.yaw = Math.PI * 0.5;
            gGuest.x = SCHOOL_HOMECOMING_GUEST_PATH[0][0];
            gGuest.z = SCHOOL_HOMECOMING_GUEST_PATH[0][1];
            gGuest.yaw = Math.PI * 0.5;
          } else {
            gardenPhase = 'playing';
            yarn.active = true;
            cur.onGardenArrived?.();
          }
          smoother.trigger(0.2);
          guestSmoother.trigger(0.2);
        } else {
          yarn.active = false;
          yarn.dragging = false;
          yarn.pointerId = null;
          if (gardenPhase === 'playing') {
            gardenPhase = 'farewell';
            gardenPhaseClock = 0;
            gBunny.specialClip = 'none';
            gGuest.specialClip = 'none';
            gGuest.pendingClip = 'none';
            smoother.trigger(0.18);
            guestSmoother.trigger(0.18);
          } else if (gardenPhase === 'homecoming_together') {
            if (clayEngine) {
              clayEngine.syncBunnyWorldPos(gBunny.x, gBunny.z, gBunny.yaw);
              gardenPhase = 'returning_home';
              gardenPhaseClock = 0;
            } else {
              gardenPhase = 'inactive';
              gardenPhaseClock = 0;
            }
          }
        }
      }

      const isGardenOrbitLocked =
        gardenPhase === 'homecoming_together' ||
        gardenPhase === 'playing' ||
        gardenPhase === 'farewell';
      clayEngine?.setOrbitEnabled(!isGardenOrbitLocked);

      const baseDesiredRoomId = resolveClayRoomForStage({
        propKind: desiredPlan.propKind,
        isNightDim,
        isRewardPlay: false,
        specialMode: cur.specialMode,
      });
      const desiredRoomId: ClayHomeRoomId =
        gardenPhase === 'homecoming_together' ||
        gardenPhase === 'playing' ||
        gardenPhase === 'farewell'
          ? 'garden_reward'
          : gardenPhase === 'returning_home' || gardenPhase === 'lieDown'
          ? 'living_reward'
          : baseDesiredRoomId;

      const desiredSleepInMasterBed =
        gardenPhase === 'inactive' &&
        (cur.specialMode === 'night_sleep' ||
          cur.specialMode === 'wake_ready' ||
          desiredPlan.propKind === 'wakeup_bed' ||
          desiredPlan.propKind === 'bed_lotion' ||
          desiredPlan.propKind === 'bed_story' ||
          desiredPlan.propKind === 'bed_pretend');
      const isRoomChange =
        desiredRoomId !== settledClayRoomId || desiredSleepInMasterBed !== settledSleepInMasterBed;

      // 2. Detect new button interaction command -> launch luminous starlight courier to Guaiguai Bunny in her 3D room!
      if (gardenPhase === 'inactive' && cur.patCommand && cur.patCommand.id !== lastPatId) {
        lastPatId = cur.patCommand.id;
        const tier: StarlightTier =
          cur.patCommand.tier ?? (cur.patCommand.kind === 'both' ? 'complete' : 'light');
        const startX = clamp(cur.patCommand.clientX, 24, metrics.w - 24);
        const startY = clamp(cur.patCommand.clientY, 32, metrics.h - 20);
        const bunnyInHomeNow = !settledPlan.hideBunnyInHome && !desiredPlan.hideBunnyInHome;
        if (!bunnyInHomeNow) {
          starlightFx.emitLocalBloom(startX, startY, tier);
        } else {
          const targetScale = clamp(liveScreenScale, 0.95, 2.2);
          starlightFx.launchCourier({
            startX,
            startY,
            tier,
            target: {
              x: clamp(liveScreenX, 36, metrics.w - 36),
              y: clamp(liveScreenY - 26 * targetScale, 44, metrics.h - 40),
              scale: targetScale,
            },
            onArrive: (arrivedTier) => {
              triggerInRoomBunnyReaction(arrivedTier);
            },
          });
        }
        alertPulseRemaining = 0;
      }

      // 3. Detect alert reminder pulse
      if (cur.alertPulseId && cur.alertPulseId !== lastAlertPulseId) {
        lastAlertPulseId = cur.alertPulseId;
        if (gardenPhase === 'inactive' && desiredPlan.allowAlertThump) {
          alertPulseRemaining = BASE_CLIPS.meow.duration;
          alertPulseClock = 0;
          smoother.trigger(0.18);
        }
      }

      // 4. Sync settled plan immediately (no blocking out-of-house card-pat phase!)
      if (desiredKey !== settledKey || isRoomChange) {
        const wasAwayAtSchool = Boolean(settledPlan.hideBunnyInHome);
        const wasSleeping = settledPlan.baseClipId === 'sleep';
        const nowAwakeMorning =
          desiredPlan.mode === 'morning_action' && desiredPlan.morningActionId === 'wakeup_0';
        settledPlan = desiredPlan;
        settledKey = desiredKey;
        settledClayRoomId = desiredRoomId;
        settledSleepInMasterBed = desiredSleepInMasterBed;
        actionClock = 0;
        alreadyDressedInRun = false;
        alreadyHattedInRun = false;
        wearingVest = settledPlan.morningActionId === 'dress_1' ? false : settledPlan.targetVest;
        wearingHat = settledPlan.morningActionId === 'shoes_1' ? false : settledPlan.targetHat;
        // Returning home from kindergarten when afternoon story window arrives (or rehearsal story preview starts):
        // walk cleanly in from the front sidewalk!
        if (
          clayEngine &&
          gardenPhase === 'inactive' &&
          wasAwayAtSchool &&
          !desiredPlan.hideBunnyInHome &&
          (cur.specialMode === 'afternoon_story' || cur.specialMode === 'home_rest_late')
        ) {
          clayEngine.syncBunnyWorldPos(
            SCHOOL_HOMECOMING_TO_HOUSE_START[0],
            SCHOOL_HOMECOMING_TO_HOUSE_START[1],
            Math.PI * 0.5
          );
        }
        if (wasSleeping && !nowAwakeMorning && desiredPlan.baseClipId !== 'sleep') {
          wakeClipRemaining = BASE_CLIPS.wake.duration;
        }
        smoother.trigger(0.24);
      }

      const getLiveStarlightTarget = () => {
        if (gardenPhase !== 'inactive' || settledPlan.hideBunnyInHome) return null;
        const sc = clamp(liveScreenScale, 0.95, 2.2);
        return {
          x: clamp(liveScreenX, 36, metrics.w - 36),
          y: clamp(liveScreenY - 26 * sc, 44, metrics.h - 40),
          scale: sc,
        };
      };

      if (fallbackBgCtx) fallbackBgCtx.clearRect(0, 0, metrics.w, metrics.h);

      // ============================================================
      // AFTER-SCHOOL HOMECOMING TOGETHER INTO THE COURTYARD GARDEN!
      // Both Doudou Bunny & her kindergarten guest friend trot home
      // side-by-side from the sunny street, through the wooden arch gate,
      // and right onto the garden meadow to play with the yarn ball!
      // ============================================================
      if (gardenPhase === 'homecoming_together' && clayEngine) {
        const HOMECOMING_DUR = 3.2;
        gardenPhaseClock += dt;
        const u = clamp(gardenPhaseClock / HOMECOMING_DUR, 0, 1);
        const bPt = samplePolyline(SCHOOL_HOMECOMING_TO_GARDEN_PATH, u);
        const gPt = samplePolyline(SCHOOL_HOMECOMING_GUEST_PATH, clamp((u - 0.03) / 0.97, 0, 1));
        gBunny.x = bPt.x;
        gBunny.z = bPt.z;
        gBunny.yaw = wrap(gBunny.yaw + wrap(bPt.yaw - gBunny.yaw) * (1 - Math.exp(-dt * 14)));
        gGuest.x = gPt.x;
        gGuest.z = gPt.z;
        gGuest.yaw = wrap(gGuest.yaw + wrap(gPt.yaw - gGuest.yaw) * (1 - Math.exp(-dt * 14)));

        const runDef = BASE_CLIPS.run;
        gBunny.runCycle = (gBunny.runCycle + dt / runDef.duration) % 1;
        gGuest.runCycle = (gGuest.runCycle + dt / (runDef.duration * 1.05)) % 1;
        const bPoseRaw = runDef.pose(gBunny.runCycle);
        bPoseRaw.eyes.happy = 0.95;
        bPoseRaw.fx.hearts = 0.55 * Math.sin(u * Math.PI);
        bPoseRaw.fx.phase = (gardenPhaseClock * 0.7) % 1;
        const gPoseRaw = runDef.pose(gGuest.runCycle);
        gPoseRaw.eyes.happy = 0.95;
        const bPose = smoother.apply(bPoseRaw, dt);
        const gPose = guestSmoother.apply(gPoseRaw, dt);
        const bHop = (0.5 + 0.5 * Math.cos((2 * gBunny.runCycle - 0.74) * Math.PI)) * 0.052;
        const gHop = (0.5 + 0.5 * Math.cos((2 * gGuest.runCycle - 0.74) * Math.PI)) * 0.048;

        const camBlend = ss(0.45, 1.0, u);
        const camMidX = lerp((bPt.x + gPt.x) * 0.5, -8.28, camBlend);
        const camMidY = lerp(0.48, 0.34, camBlend);
        const camMidZ = lerp((bPt.z + gPt.z) * 0.5, -0.46, camBlend);

        const frameInfo = clayEngine.renderFrame({
          dt,
          roomId: 'garden_reward',
          propKind: 'none',
          eatStage: 0,
          foodKind,
          dinnerVariantId,
          isNightDim: false,
          isSleepInMasterBed: false,
          hideInSceneBunny: false,
          bunnyVisible: true,
          bunnyWorldOverride: [gBunny.x, 0.04, gBunny.z],
          bunnyWorldYawOverride: gBunny.yaw,
          cameraTargetOverride: [camMidX, camMidY, camMidZ],
          hopLiftY: bHop,
          pose: bPose,
          coatId,
          outfitId,
          wearsVest: true,
          wearsHat: u < 0.90,
          heldFood: null,
          guest: {
            visible: true,
            guestId,
            worldPos: [gGuest.x, 0.04, gGuest.z],
            worldYaw: gGuest.yaw,
            hopLiftY: gHop,
            pose: gPose,
          },
          yarnBall: null,
        });
        liveScreenX = frameInfo.bunnyScreenX;
        liveScreenY = frameInfo.bunnyScreenY;
        liveScreenScale = frameInfo.bunnyScreenScale;
        liveGuestScreenX = frameInfo.guestScreenX;
        liveGuestScreenY = frameInfo.guestScreenY;

        if (u >= 1) {
          gBunny.x = GARDEN_BUNNY_START[0];
          gBunny.z = GARDEN_BUNNY_START[1];
          gBunny.yaw = -0.95;
          gGuest.x = GARDEN_GUEST_START[0];
          gGuest.z = GARDEN_GUEST_START[1];
          gGuest.yaw = 1.05;
          clayEngine.syncBunnyWorldPos(gBunny.x, gBunny.z, gBunny.yaw);
          gardenPhase = 'playing';
          gardenPhaseClock = 0;
          yarn.active = true;
          smoother.trigger(0.18);
          guestSmoother.trigger(0.18);
          cur.onGardenArrived?.();
        }
        renderOverlayIfNeeded(dt, null);
        currentFrameTier = 'high60';
        rafId = window.requestAnimationFrame(stepFrame);
        return;
      }

      // ============================================================
      // 3D COURTYARD GARDEN PLAYGROUND (PLAYING & FAREWELL PHASES)
      // Strictly clamped inside GARDEN_PLAY_BOUNDS — ZERO clipping!
      // ============================================================
      if (gardenPhase === 'playing' || gardenPhase === 'farewell') {
        gardenPhaseClock += dt;
        gardenBatCooldown = Math.max(0, gardenBatCooldown - dt);
        gGuest.mouthFlash = Math.max(0, gGuest.mouthFlash - dt);

        if (gardenPhase === 'playing') {
          // 1. Advance 3D yarn ball physics inside fence bounds
          yarn.wiggleEnergy = Math.max(0, yarn.wiggleEnergy - dt * 1.4);
          if (!yarn.dragging) {
            yarn.x += yarn.vx * dt;
            yarn.z += yarn.vz * dt;
            yarn.rotZ -= yarn.vx * dt * 5.8;
            yarn.rotX += yarn.vz * dt * 5.8;
            const damp = Math.exp(-dt * 2.45);
            yarn.vx *= damp;
            yarn.vz *= damp;

            const bMinX = GARDEN_PLAY_BOUNDS.minX + GARDEN_BALL_PAD;
            const bMaxX = GARDEN_PLAY_BOUNDS.maxX - GARDEN_BALL_PAD;
            const bMinZ = GARDEN_PLAY_BOUNDS.minZ + GARDEN_BALL_PAD;
            const bMaxZ = GARDEN_PLAY_BOUNDS.maxZ - GARDEN_BALL_PAD;
            if (yarn.x < bMinX) {
              yarn.x = bMinX;
              yarn.vx = Math.abs(yarn.vx) * 0.72;
            } else if (yarn.x > bMaxX) {
              yarn.x = bMaxX;
              yarn.vx = -Math.abs(yarn.vx) * 0.72;
            }
            if (yarn.z < bMinZ) {
              yarn.z = bMinZ;
              yarn.vz = Math.abs(yarn.vz) * 0.72;
            } else if (yarn.z > bMaxZ) {
              yarn.z = bMaxZ;
              yarn.vz = -Math.abs(yarn.vz) * 0.72;
            }
          }

          // Update trailing yarn cord lying flat on the grass
          yarn.tail[0].x = yarn.x;
          yarn.tail[0].z = yarn.z;
          for (let i = 1; i < yarn.tail.length; i += 1) {
            const prev = yarn.tail[i - 1];
            const curr = yarn.tail[i];
            const dx = curr.x - prev.x;
            const dz = curr.z - prev.z;
            const dist = Math.hypot(dx, dz) || 1;
            const seg = 0.085;
            if (dist > seg) {
              curr.x = prev.x + (dx / dist) * seg;
              curr.z = prev.z + (dz / dist) * seg;
            }
          }

          // Trigger guest staggered wiggle trick if queued
          if (gGuest.pendingClip !== 'none') {
            gGuest.pendingDelay -= dt;
            if (gGuest.pendingDelay <= 0) {
              gGuest.specialClip = gGuest.pendingClip;
              gGuest.specialClock = 0;
              gGuest.pendingClip = 'none';
              guestSmoother.trigger(0.16);
            }
          }

          // Gentle separation so Doudou Bunny and Guest Friend never stack on each other
          const sepDx = gBunny.x - gGuest.x;
          const sepDz = gBunny.z - gGuest.z;
          const sepDist = Math.hypot(sepDx, sepDz);
          if (sepDist > 1e-4 && sepDist < 0.86) {
            const push = (0.86 - sepDist) * 0.45 * dt * 6;
            const nx = sepDx / sepDist;
            const nz = sepDz / sepDist;
            const bClamped = clampGardenPet(gBunny.x + nx * push, gBunny.z + nz * push);
            const gClamped = clampGardenPet(gGuest.x - nx * push, gGuest.z - nz * push);
            gBunny.x = bClamped.x;
            gBunny.z = bClamped.z;
            gGuest.x = gClamped.x;
            gGuest.z = gClamped.z;
          }

          const stepActor = (
            actor: GardenActorState,
            other: GardenActorState,
            role: 'bunny' | 'guest',
            actorSmoother: ReturnType<typeof createPoseSmoother>,
            angleOffsetRad: number
          ): { pose: Pose; hopLiftY: number } => {
            let hopLiftY = 0;
            let pose: Pose;

            if (actor.specialClip !== 'none') {
              const def = BASE_CLIPS[actor.specialClip];
              actor.specialClock += dt;
              const dur = actor.specialClip === 'roll' ? def.duration * 1.85 : def.duration;
              const tNorm = clamp((actor.specialClock % def.duration) / def.duration, 0, 1);
              pose = def.pose(tNorm);
              if (actor.specialClip === 'roll') {
                const rollStep = 0.72 * dt;
                const nextP = clampGardenPet(
                  actor.x + Math.sin(actor.yaw) * rollStep,
                  actor.z + Math.cos(actor.yaw) * rollStep
                );
                actor.x = nextP.x;
                actor.z = nextP.z;
              }
              if (actor.specialClock >= dur) {
                actor.specialClip = 'none';
                actorSmoother.trigger(0.2);
              }
            } else {
              // Staggered approach target beside the yarn ball so both friends chase joyfully from left & right!
              const toBallX = yarn.x - actor.x;
              const toBallZ = yarn.z - actor.z;
              const rawDist = Math.hypot(toBallX, toBallZ);
              const baseHeading = Math.atan2(toBallX, toBallZ);
              const offsetDist = rawDist > 1.05 ? 0.38 : 0.16;
              const targetP = clampGardenPet(
                yarn.x - Math.sin(baseHeading + angleOffsetRad) * offsetDist,
                yarn.z - Math.cos(baseHeading + angleOffsetRad) * offsetDist
              );
              const dx = targetP.x - actor.x;
              const dz = targetP.z - actor.z;
              const distToTarget = Math.hypot(dx, dz);
              const batReach = 0.62;
              const ballSpeed = Math.hypot(yarn.vx, yarn.vz);

              const wantsBat =
                !yarn.dragging &&
                ballSpeed < 0.72 &&
                rawDist <= batReach &&
                gardenBatCooldown <= 0 &&
                (lastBatter !== role || Math.hypot(yarn.x - other.x, yarn.z - other.z) > 1.15);

              if (wantsBat) {
                actor.pawToggle = !actor.pawToggle;
                actor.specialClip = actor.pawToggle ? 'pawLeft' : 'pawRight';
                actor.specialClock = 0;
                gardenBatCooldown = 0.62;
                lastBatter = role;
                actor.yaw = Math.atan2(toBallX, toBallZ);

                // Playfully swat yarn ball toward open meadow or gently pass toward the other friend!
                const passBias = Math.random() < 0.55 ? 0.52 : 0.12;
                const centerX = (GARDEN_PLAY_BOUNDS.minX + GARDEN_PLAY_BOUNDS.maxX) * 0.5;
                const centerZ = (GARDEN_PLAY_BOUNDS.minZ + GARDEN_PLAY_BOUNDS.maxZ) * 0.5;
                const aimX = lerp(centerX + (Math.random() - 0.5) * 2.2, other.x, passBias) - yarn.x;
                const aimZ = lerp(centerZ + (Math.random() - 0.5) * 1.8, other.z, passBias) - yarn.z;
                const aimLen = Math.hypot(aimX, aimZ) || 1;
                const kickSpd = 2.6 + Math.random() * 0.9;
                yarn.vx = (aimX / aimLen) * kickSpd;
                yarn.vz = (aimZ / aimLen) * kickSpd;

                actorSmoother.trigger(0.14);
                pose = BASE_CLIPS[actor.specialClip].pose(0.1);
                if (role === 'bunny') {
                  cur.onRewardInteraction?.('bat');
                } else {
                  actor.mouthFlash = 0.35;
                  cur.onGuestInteraction?.(guestId);
                }
              } else if (distToTarget > 0.28) {
                const desiredYaw = Math.atan2(dx, dz);
                actor.yaw = wrap(actor.yaw + wrap(desiredYaw - actor.yaw) * (1 - Math.exp(-dt * 11)));
                const isFast = distToTarget > 1.05 || ballSpeed > 1.2;
                const speed = isFast ? (role === 'bunny' ? 2.55 : 2.38) : 1.38;
                const step = Math.min(distToTarget - 0.2, speed * dt);
                const nextP = clampGardenPet(
                  actor.x + (dx / distToTarget) * step,
                  actor.z + (dz / distToTarget) * step
                );
                actor.x = nextP.x;
                actor.z = nextP.z;
                const clip = isFast ? BASE_CLIPS.run : BASE_CLIPS.walk;
                actor.runCycle = (actor.runCycle + dt / clip.duration) % 1;
                pose = clip.pose(actor.runCycle);
                hopLiftY = isFast
                  ? (0.5 + 0.5 * Math.cos((2 * actor.runCycle - 0.74) * Math.PI)) * 0.048
                  : Math.max(0, Math.sin(actor.runCycle * TAU)) * 0.024;
              } else {
                actor.idleClock += dt;
                const sitDef = BASE_CLIPS.sit;
                pose = sitDef.pose((actor.idleClock / sitDef.duration) % 1);
                const lookYaw = Math.atan2(toBallX, toBallZ);
                actor.yaw = wrap(actor.yaw + wrap(lookYaw - actor.yaw) * (1 - Math.exp(-dt * 7)));
                pose.eyes.happy = 0.65;
              }
            }

            if (role === 'bunny') {
              const rawSpeech = soundPlayer.getSpeechLevel();
              speechSmooth = lerp(speechSmooth, rawSpeech, 1 - Math.exp(-dt * 24));
              if (speechSmooth > 0.03) {
                pose.mouth.open = Math.max(pose.mouth.open, clamp(speechSmooth * 0.62, 0, 0.72));
              }
            } else if (actor.mouthFlash > 0) {
              pose.mouth.open = Math.max(pose.mouth.open, clamp(actor.mouthFlash * 1.4, 0, 0.58));
            }

            return { pose: actorSmoother.apply(pose, dt), hopLiftY };
          };

          const bunnyRes = stepActor(gBunny, gGuest, 'bunny', smoother, 0.42);
          const guestRes = stepActor(gGuest, gBunny, 'guest', guestSmoother, -0.44);

          if (clayEngine) {
            const frameInfo = clayEngine.renderFrame({
              dt,
              roomId: 'garden_reward',
              propKind: 'none',
              eatStage: 0,
              foodKind,
              isNightDim: false,
              isSleepInMasterBed: false,
              hideInSceneBunny: false,
              bunnyVisible: true,
              bunnyWorldOverride: [gBunny.x, 0.04, gBunny.z],
              bunnyWorldYawOverride: gBunny.yaw,
              hopLiftY: bunnyRes.hopLiftY,
              pose: bunnyRes.pose,
              coatId,
              outfitId,
              wearsVest: true,
              wearsHat: false,
              heldFood: null,
              guest: {
                visible: true,
                guestId,
                worldPos: [gGuest.x, 0.04, gGuest.z],
                worldYaw: gGuest.yaw,
                hopLiftY: guestRes.hopLiftY,
                pose: guestRes.pose,
              },
              yarnBall: {
                visible: true,
                x: yarn.x,
                z: yarn.z,
                rotX: yarn.rotX,
                rotZ: yarn.rotZ,
                tail: yarn.tail,
              },
            });
            liveScreenX = frameInfo.bunnyScreenX;
            liveScreenY = frameInfo.bunnyScreenY;
            liveScreenScale = frameInfo.bunnyScreenScale;
            liveGuestScreenX = frameInfo.guestScreenX;
            liveGuestScreenY = frameInfo.guestScreenY;
            liveYarnScreenX = frameInfo.yarnScreenX;
            liveYarnScreenY = frameInfo.yarnScreenY;
          } else if (fallbackBgCtx) {
            drawFallbackGardenBackdrop(fallbackBgCtx, metrics.w, metrics.h, metrics.visibleW, metrics.visibleH);
            const b2 = gardenWorldToFallback2D(gBunny.x, gBunny.z);
            const g2 = gardenWorldToFallback2D(gGuest.x, gGuest.z);
            const y2 = gardenWorldToFallback2D(yarn.x, yarn.z);
            liveScreenX = b2.x;
            liveScreenY = b2.y;
            liveScreenScale = metrics.baseScale;
            liveGuestScreenX = g2.x;
            liveGuestScreenY = g2.y - 24 * metrics.baseScale;
            liveYarnScreenX = y2.x;
            liveYarnScreenY = y2.y;
            const drawOrder: Array<{ y: number; draw: () => void }> = [
              {
                y: y2.y,
                draw: () =>
                  drawYarnBall(
                    fallbackBgCtx,
                    y2.x,
                    y2.y,
                    yarn.rotZ,
                    yarn.tail.map((pt) => gardenWorldToFallback2D(pt.x, pt.z))
                  ),
              },
              {
                y: b2.y,
                draw: () => {
                  bunnyRes.pose.root.yaw += gBunny.yaw;
                  drawBunny(fallbackBgCtx, bunnyRes.pose, {
                    x: b2.x,
                    y: b2.y,
                    scale: metrics.baseScale,
                    coatId,
                    outfitId,
                    wearsVest: true,
                    wearsHat: false,
                    outline: false,
                    shadow: true,
                    fx: true,
                  });
                },
              },
              {
                y: g2.y,
                draw: () => {
                  guestRes.pose.root.yaw += gGuest.yaw;
                  drawGuestAnimal(fallbackBgCtx, guestRes.pose, {
                    x: g2.x,
                    y: g2.y,
                    scale: metrics.baseScale,
                    guestId,
                    shadow: true,
                    fx: true,
                  });
                },
              },
            ];
            drawOrder.sort((a, b) => a.y - b.y);
            drawOrder.forEach((item) => item.draw());
          }
          renderOverlayIfNeeded(dt, null);
          currentFrameTier = 'high60';
          rafId = window.requestAnimationFrame(stepFrame);
          return;
        }

        // Farewell beat (~0.78s): both friends face each other and wave goodbye with little hearts!
        const bToG = Math.atan2(gGuest.x - gBunny.x, gGuest.z - gBunny.z);
        const gToB = Math.atan2(gBunny.x - gGuest.x, gBunny.z - gGuest.z);
        gBunny.yaw = wrap(gBunny.yaw + wrap(bToG - gBunny.yaw) * (1 - Math.exp(-dt * 10)));
        gGuest.yaw = wrap(gGuest.yaw + wrap(gToB - gGuest.yaw) * (1 - Math.exp(-dt * 10)));
        const tWave = clamp((gardenPhaseClock % 0.78) / 0.78, 0, 1);
        const bPose = smoother.apply(BASE_CLIPS.pawLeft.pose(tWave), dt);
        bPose.eyes.happy = 1;
        bPose.fx.hearts = 0.85;
        bPose.fx.phase = (gardenPhaseClock * 0.8) % 1;
        const gPose = guestSmoother.apply(BASE_CLIPS.pawRight.pose(tWave), dt);
        gPose.eyes.happy = 1;
        gPose.fx.hearts = 0.85;
        gPose.fx.phase = (gardenPhaseClock * 0.8 + 0.35) % 1;

        if (clayEngine) {
          clayEngine.renderFrame({
            dt,
            roomId: 'garden_reward',
            propKind: 'none',
            eatStage: 0,
            foodKind,
            isNightDim: false,
            isSleepInMasterBed: false,
            hideInSceneBunny: false,
            bunnyVisible: true,
            bunnyWorldOverride: [gBunny.x, 0.04, gBunny.z],
            bunnyWorldYawOverride: gBunny.yaw,
            pose: bPose,
            coatId,
            outfitId,
            wearsVest: true,
            wearsHat: false,
            heldFood: null,
            guest: {
              visible: true,
              guestId,
              worldPos: [gGuest.x, 0.04, gGuest.z],
              worldYaw: gGuest.yaw,
              pose: gPose,
            },
            yarnBall: null,
          });
        }

        if (gardenPhaseClock >= 0.78) {
          if (clayEngine) {
            clayEngine.syncBunnyWorldPos(gBunny.x, gBunny.z, gBunny.yaw);
            gardenPhase = 'returning_home';
            gardenPhaseClock = 0;
          } else {
            gardenPhase = 'lieDown';
            gardenPhaseClock = 0;
          }
          smoother.trigger(0.2);
        }
        renderOverlayIfNeeded(dt, null);
        currentFrameTier = 'high60';
        rafId = window.requestAnimationFrame(stepFrame);
        return;
      }

      // ============================================================
      // NORMAL / MORNING / DINNER / CORRIDOR-HOPPING / GARDEN TRANSIT / BUS
      // ============================================================
      const activePlan = settledPlan;
      const isBusScene = gardenPhase === 'inactive' && activePlan.propKind === 'bus_cinema';

      let pose: Pose;
      let heldFood: HeldFoodSpec | null = null;
      let renderVest = gardenPhase !== 'inactive' ? true : wearingVest;
      let renderHat = gardenPhase !== 'inactive' ? false : wearingHat;
      let isSleepingNow = false;
      let busProgress = 0;

      // Advance 3D doorway-respecting locomotion FIRST so we drive the authentic hopping gait!
      const clayNav = clayEngine
        ? clayEngine.advanceNavigation({
            dt,
            roomId: desiredRoomId,
            isSleepInMasterBed: desiredSleepInMasterBed,
            holdPosition: gardenPhase === 'lieDown',
            stayInCurrentRoom: gardenPhase === 'inactive' && shouldStayInCurrentRoomOnBoard(cur.specialMode),
          })
        : null;

      if (clayNav) {
        if (!wasClayTraveling && clayNav.isTraveling) {
          smoother.trigger(0.14);
          travelHopCycle = 0;
          wakeClipRemaining = 0;
          alertPulseRemaining = 0;
        } else if (wasClayTraveling && !clayNav.isTraveling) {
          smoother.trigger(0.22);
          if (activePlan.propKind !== 'bus_cinema') {
            actionClock = 0;
          }
        }
        wasClayTraveling = clayNav.isTraveling;
      }

      // Detect arrival back on living room rug after garden playtime ends!
      if (gardenPhase === 'returning_home' && (!clayNav || !clayNav.isTraveling)) {
        gardenPhase = 'lieDown';
        gardenPhaseClock = 0;
        smoother.trigger(0.24);
      }

      let hopLiftY = 0;

      if (gardenPhase === 'lieDown') {
        gardenPhaseClock += dt;
        const ld = BASE_CLIPS.lieDown;
        const tNorm = clamp(gardenPhaseClock / ld.duration, 0, 1);
        pose = ld.pose(tNorm);
        pose.root.yaw += settledPlan.baseYaw;
        if (gardenPhaseClock >= ld.duration) {
          gardenPhase = 'inactive';
          smoother.trigger(0.28);
          cur.onRewardPlayEnd?.();
        }
      } else if (clayNav?.isTraveling) {
        // Hop briskly along real 3D doorways, hallways & garden stepping-stone path!
        const hopClip = clayNav.travelStyle === 'run' ? BASE_CLIPS.run : BASE_CLIPS.walk;
        travelHopCycle = (travelHopCycle + dt / hopClip.duration) % 1;
        pose = hopClip.pose(travelHopCycle);
        hopLiftY =
          clayNav.travelStyle === 'run'
            ? (0.5 + 0.5 * Math.cos((2 * travelHopCycle - 0.74) * Math.PI)) * 0.058
            : Math.max(0, Math.sin(travelHopCycle * TAU)) * 0.032;
        if (activePlan.propKind === 'bus_cinema' && activePlan.morningActionId) {
          const act = MORNING_ACTIONS[activePlan.morningActionId];
          actionClock = Math.min(actionClock + dt, act.duration * 0.24);
          busProgress = clamp(actionClock / act.duration, 0, 1);
        } else if (activePlan.propKind === 'walk_to_school') {
          actionClock = 0;
          busProgress = 0;
        }
      } else if (alertPulseRemaining > 0) {
        alertPulseClock += dt;
        alertPulseRemaining -= dt;
        const mDef = BASE_CLIPS.meow;
        const tNorm = clamp(alertPulseClock / mDef.duration, 0, 1);
        pose = mDef.pose(tNorm);
        pose.root.yaw += activePlan.baseYaw;
        if (alertPulseRemaining <= 0) smoother.trigger(0.22);
      } else if (wakeClipRemaining > 0) {
        const wDef = BASE_CLIPS.wake;
        wakeClipRemaining -= dt;
        const tNorm = clamp(1 - wakeClipRemaining / wDef.duration, 0, 1);
        pose = wDef.pose(tNorm);
        pose.root.yaw += activePlan.baseYaw;
        if (wakeClipRemaining <= 0) smoother.trigger(0.22);
      } else if (activePlan.propKind === 'walk_to_school') {
        // Missed the school bus: pause briefly waving beside empty bus stop, then walk briskly off to kindergarten!
        const walkTotalDur = 4.2;
        actionClock += dt;
        busProgress = clamp(actionClock / walkTotalDur, 0, 1);
        if (busProgress < 0.22) {
          pose = BASE_CLIPS.pawLeft.pose(clamp(busProgress / 0.22, 0, 1));
          pose.eyes.happy = 0.8;
        } else {
          const walkClip = BASE_CLIPS.walk;
          pose = walkClip.pose((actionClock / walkClip.duration) % 1);
          hopLiftY = Math.max(0, Math.sin(((actionClock / walkClip.duration) % 1) * TAU)) * 0.026;
          pose.eyes.happy = 0.7;
        }
      } else if (activePlan.mode === 'morning_action' && activePlan.morningActionId) {
        const act = MORNING_ACTIONS[activePlan.morningActionId];
        actionClock += dt;
        const tNorm = act.isBusCinema
          ? clamp(actionClock / act.duration, 0, 1)
          : (actionClock % act.duration) / act.duration;
        busProgress = tNorm;

        if (act.putOnVestAtT != null && !alreadyDressedInRun && tNorm >= act.putOnVestAtT) {
          wearingVest = true;
          alreadyDressedInRun = true;
        }
        if (act.putOnHatAtT != null && !alreadyHattedInRun && tNorm >= act.putOnHatAtT) {
          wearingHat = true;
          alreadyHattedInRun = true;
        }
        renderVest = wearingVest;
        renderHat = wearingHat;

        const alreadyOn =
          act.id === 'dress_1' ? alreadyDressedInRun : act.id === 'shoes_1' ? alreadyHattedInRun : false;
        pose = act.pose(tNorm, alreadyOn);
        pose.root.yaw += act.baseYaw;
        if (act.heldFood) heldFood = act.heldFood(tNorm, foodKind);
      } else {
        const clipId: BaseClipId = activePlan.baseClipId ?? 'sit';
        const clip = BASE_CLIPS[clipId];
        actionClock += dt;
        const tNorm = clip.loop
          ? (actionClock % clip.duration) / clip.duration
          : clamp(actionClock / clip.duration, 0, 1);
        pose = clip.pose(tNorm);
        pose.root.yaw += activePlan.baseYaw;
        isSleepingNow = clipId === 'sleep';
      }

      // Gentle, calm bedtime pose nuances when settled in room (never jolts sleep or travel!)
      if (!clayNav?.isTraveling && !isSleepingNow && gardenPhase === 'inactive') {
        const stIdx = cur.stageIndex ?? 0;
        if (activePlan.propKind === 'bed_footbath' && stIdx === 0) {
          // Warm happy crescent eyes & relaxed gentle ear sway while soaking feet
          pose.eyes.happy = Math.max(pose.eyes.happy, 0.85);
          pose.earL.splay += 0.14 * Math.sin(actionClock * 1.8);
          pose.earR.splay -= 0.14 * Math.sin(actionClock * 1.8);
          pose.head.roll += 4 * DEG * Math.sin(actionClock * 1.3);
        } else if (activePlan.propKind === 'bed_bath_hair' && stIdx === 0) {
          // Tightly closed eyes & slightly tilted-back head so shampoo bubbles never get in eyes!
          pose.eyes.open = 0;
          pose.eyes.happy = 1;
          pose.head.pitch -= 12 * DEG;
        } else if (activePlan.propKind === 'bed_blowdry' && stIdx === 0) {
          // Soft warm airflow gently fluttering long ears before the mirror
          const flutter = Math.sin(actionClock * 7.2);
          pose.earL.pitch += 0.22 + 0.16 * flutter;
          pose.earR.pitch += 0.18 - 0.14 * flutter;
          pose.earL.splay += 0.18 + 0.12 * flutter;
          pose.earR.splay += 0.18 - 0.12 * flutter;
        } else if (activePlan.propKind === 'bed_story') {
          // Ultra-calm slow-breathing book listening posture (zero distracting hops or ear flips)
          pose.head.pitch += 8 * DEG;
          pose.earL.pitch = 0.22;
          pose.earR.pitch = 0.22;
          pose.earL.splay = 0.04;
          pose.earR.splay = 0.04;
          pose.eyes.happy = 0.35;
        } else if (activePlan.propKind === 'bed_pretend') {
          // Soft lullaby rocking sway beside plush bear
          pose.head.roll += 6 * DEG * Math.sin(actionClock * 1.5);
          pose.chest.roll += 0.04 * Math.sin(actionClock * 1.5);
          pose.eyes.happy = 0.72;
        }
      }

      // Layer authentic in-room volumetric reaction when starlight arrives (never jolts sleep!)
      if (inRoomReact) {
        inRoomReact.age += dt;
        const ru = clamp(inRoomReact.age / inRoomReact.dur, 0, 1);
        if (ru >= 1) {
          inRoomReact = null;
        } else if (!isSleepingNow && gardenPhase === 'inactive') {
          const isSeatedOrTucked =
            activePlan.propKind === 'breakfast_table' ||
            activePlan.propKind === 'dinner_table' ||
            activePlan.propKind === 'toilet_potty' ||
            activePlan.propKind === 'wakeup_bed' ||
            activePlan.propKind === 'bed_footbath' ||
            activePlan.propKind === 'bed_bath' ||
            activePlan.propKind === 'bed_bath_hair' ||
            activePlan.propKind === 'bed_story' ||
            activePlan.propKind === 'bed_pretend';
          hopLiftY += applyInRoomStarlightReaction(
            pose,
            inRoomReact.tier,
            ru,
            Boolean(clayNav?.isTraveling),
            isSeatedOrTucked
          );
        }
      }

      // Real-time RMS voice lip-sync (never opens mouth during sleep!)
      const rawSpeech = isSleepingNow ? 0 : soundPlayer.getSpeechLevel();
      speechSmooth = lerp(speechSmooth, rawSpeech, 1 - Math.exp(-dt * 24));
      if (speechSmooth > 0.03) {
        pose.mouth.open = Math.max(pose.mouth.open, clamp(speechSmooth * 0.62, 0, 0.72));
      }

      pose = smoother.apply(pose, dt);

      // After garden farewell, the guest friend trots cheerfully back out through the garden arch gate toward home
      // while Doudou Bunny heads inside the front door to rest on her living room rug!
      let transitGuest: {
        visible: boolean;
        guestId: typeof guestId;
        worldPos: readonly [number, number, number];
        worldYaw: number;
        hopLiftY?: number;
        pose: Pose;
      } | null = null;
      if (gardenPhase === 'returning_home') {
        gardenPhaseClock += dt;
        const gu = clamp(gardenPhaseClock / 2.6, 0, 1);
        if (gu < 0.98) {
          const gPt = samplePolyline(REVERSED_GUEST_HOMECOMING_PATH, gu);
          gGuest.x = gPt.x;
          gGuest.z = gPt.z;
          gGuest.yaw = wrap(gGuest.yaw + wrap(gPt.yaw - gGuest.yaw) * (1 - Math.exp(-dt * 12)));
          const runDef = BASE_CLIPS.run;
          gGuest.runCycle = (gGuest.runCycle + dt / runDef.duration) % 1;
          const gPose = guestSmoother.apply(runDef.pose(gGuest.runCycle), dt);
          gPose.eyes.happy = 0.85;
          const gHop = (0.5 + 0.5 * Math.cos((2 * gGuest.runCycle - 0.74) * Math.PI)) * 0.044;
          transitGuest = {
            visible: true,
            guestId,
            worldPos: [gGuest.x, 0.04, gGuest.z],
            worldYaw: gGuest.yaw,
            hopLiftY: gHop,
            pose: gPose,
          };
        }
      }

      // Hide bunny inside the house while she is away at kindergarten (after school bus or walking to school!)
      const isBunnyVisibleNow = gardenPhase !== 'inactive' ? true : !activePlan.hideBunnyInHome;

      // ============================================================
      // RENDER TRUE 3D SOFT-CLAY HOME + COURTYARD GARDEN + GUAIGUAI BUNNY!
      // ============================================================
      if (clayEngine) {
        const frameInfo = clayEngine.renderFrame({
          dt,
          roomId: desiredRoomId,
          propKind: gardenPhase === 'inactive' ? desiredPlan.propKind : 'none',
          stageIndex: cur.stageIndex ?? 0,
          eatStage: desiredPlan.eatStage,
          foodKind,
          dinnerVariantId,
          isNightDim,
          isSleepInMasterBed: desiredSleepInMasterBed,
          hideInSceneBunny: false,
          bunnyVisible: isBunnyVisibleNow,
          hopLiftY,
          pose,
          coatId,
          outfitId,
          wearsVest: renderVest,
          wearsHat: renderHat,
          heldFood: clayNav?.isTraveling || gardenPhase !== 'inactive' ? null : heldFood,
          busProgress,
          guest: transitGuest,
          yarnBall: null,
        });

        liveScreenX = frameInfo.bunnyScreenX;
        liveScreenY = frameInfo.bunnyScreenY;
        liveScreenScale = frameInfo.bunnyScreenScale;
        liveGuestScreenX = frameInfo.guestScreenX;
        liveGuestScreenY = frameInfo.guestScreenY;
        liveYarnScreenX = frameInfo.yarnScreenX;
        liveYarnScreenY = frameInfo.yarnScreenY;

        renderOverlayIfNeeded(dt, getLiveStarlightTarget());

        const isHighMotion =
          frameInfo.isSceneActive ||
          gardenPhase !== 'inactive' ||
          starlightFx.isActive() ||
          inRoomReact !== null ||
          smoother.isActive() ||
          guestSmoother.isActive() ||
          wakeClipRemaining > 0 ||
          alertPulseRemaining > 0 ||
          isBusScene ||
          activePlan.propKind === 'walk_to_school' ||
          Boolean(cur.isCelebrating) ||
          soundPlayer.isSpeaking() ||
          speechSmooth > 0.03;

        // Demand-driven 0fps static sleep during daytime school dormant hours when the house is
        // 100% converged and Guaiguai Bunny is away at kindergarten (wakes in <1ms on any input/prop)!
        if (!isHighMotion && !isBunnyVisibleNow && transitGuest === null) {
          rafId = 0;
          isLoopRunning = false;
          return;
        }

        const isDormantMode =
          Boolean(cur.isPaused) ||
          cur.specialMode === 'night_sleep' ||
          cur.specialMode === 'wake_ready' ||
          cur.specialMode === 'home_rest_late' ||
          cur.specialMode === 'afternoon_story';
        currentFrameTier = isHighMotion ? 'high60' : isDormantMode ? 'dormant15' : 'calm24';
        rafId = window.requestAnimationFrame(stepFrame);
        return;
      }

      // ============================================================
      // SAFE CANVAS 2D FALLBACK (Only if WebGL is unavailable)
      // ============================================================
      const bgCtx = fallbackBgCtx!;
      drawStageBackground(
        bgCtx,
        metrics.w,
        metrics.h,
        metrics.homeX,
        metrics.homeY,
        isNightDim,
        isBusScene,
        metrics.isPortrait,
        metrics.visibleW,
        activePlan.propKind
      );

      if (isBusScene) {
        const bus = computeBusCinema(busProgress, metrics.homeX, metrics.homeY, metrics.baseScale, metrics.w);
        drawCinematicBus(bgCtx, bus, outfitId, busProgress, coatId);
        drawHoppingBackpack(bgCtx, bus, outfitId);
        if (bus.bunnyVisibleOutside) {
          drawBunny(bgCtx, pose, {
            x: bus.bunnyScreenX,
            y: bus.bunnyScreenY,
            scale: bus.bunnyScale,
            coatId,
            outfitId,
            wearsVest: true,
            wearsHat: true,
            outline: false,
            shadow: true,
            fx: true,
          });
        }
        renderOverlayIfNeeded(dt, null);
        currentFrameTier = 'high60';
        rafId = window.requestAnimationFrame(stepFrame);
        return;
      }

      const actDur =
        activePlan.mode === 'morning_action' && activePlan.morningActionId
          ? MORNING_ACTIONS[activePlan.morningActionId].duration
          : 3.0;
      const propT = (actionClock % actDur) / actDur;
      const propsList = buildSceneProps({
        kind: activePlan.propKind,
        outfitId,
        foodKind,
        tNorm: propT,
        eatStage: activePlan.eatStage,
        showFoldedVest: !renderVest,
        showWaitingCap: !renderHat,
        isDressTapBeat: activePlan.morningActionId === 'dress_0',
        isShoesTapBeat: activePlan.morningActionId === 'shoes_0',
        isHatPopBeat: activePlan.morningActionId === 'shoes_1',
        pottyYaw: activePlan.baseYaw,
      });
      const backProps = propsList.filter((p) => p.depth <= 0).sort((a, b) => a.depth - b.depth);
      const frontProps = propsList.filter((p) => p.depth > 0).sort((a, b) => a.depth - b.depth);

      const drawPropsScaled = (list: typeof propsList) => {
        if (list.length === 0) return;
        bgCtx.save();
        bgCtx.translate(metrics.homeX, metrics.homeY);
        bgCtx.scale(metrics.baseScale, metrics.baseScale);
        for (const pr of list) pr.draw(bgCtx);
        bgCtx.restore();
      };

      liveScreenX = metrics.homeX;
      liveScreenY = metrics.homeY;
      liveScreenScale = metrics.baseScale;

      drawPropsScaled(backProps);
      if (isBunnyVisibleNow) {
        drawBunny(bgCtx, pose, {
          x: metrics.homeX,
          y: metrics.homeY - hopLiftY * 140,
          scale: metrics.baseScale,
          coatId,
          outfitId,
          wearsVest: renderVest,
          wearsHat: renderHat,
          heldFood,
          outline: false,
          shadow: true,
          fx: true,
        });
      }
      drawPropsScaled(frontProps);
      renderOverlayIfNeeded(dt, getLiveStarlightTarget());
      const isFallbackHigh =
        starlightFx.isActive() ||
        inRoomReact !== null ||
        smoother.isActive() ||
        wakeClipRemaining > 0 ||
        alertPulseRemaining > 0 ||
        Boolean(cur.isCelebrating) ||
        soundPlayer.isSpeaking() ||
        speechSmooth > 0.03;
      if (!isFallbackHigh && !isBunnyVisibleNow) {
        rafId = 0;
        isLoopRunning = false;
        return;
      }
      const isFallbackDormant =
        Boolean(cur.isPaused) ||
        cur.specialMode === 'night_sleep' ||
        cur.specialMode === 'wake_ready' ||
        cur.specialMode === 'home_rest_late' ||
        cur.specialMode === 'afternoon_story';
      currentFrameTier = isFallbackHigh ? 'high60' : isFallbackDormant ? 'dormant15' : 'calm24';
      rafId = window.requestAnimationFrame(stepFrame);
    };

    stepFrameRef = stepFrame;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        isLoopRunning = false;
      } else {
        wakeRenderLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const unsubAudio = soundPlayer.subscribe(() => {
      wakeRenderLoop();
    });

    isLoopRunning = true;
    rafId = window.requestAnimationFrame(stepFrame);

    return () => {
      wakeLoopRef.current = null;
      stepFrameRef = null;
      isLoopRunning = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      unsubAudio();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', resize);
      bgCanvas.removeEventListener('pointerdown', onPointerDown);
      bgCanvas.removeEventListener('pointermove', onPointerMove);
      bgCanvas.removeEventListener('pointerup', onPointerUp);
      bgCanvas.removeEventListener('pointercancel', onPointerUp);
      clayEngine?.destroy();
    };
  }, []);

  // Render bg & overlay as direct Fragment siblings (NO stacking-context wrapper!) so
  // .bunny-stage-overlay (z-index: 5) ALWAYS paints cleanly ABOVE .frosted-island (z-index: 2).
  return (
    <>
      <canvas
        ref={bgCanvasRef}
        className={`bunny-stage-bg ${props.isNightDim ? 'is-night' : ''} ${
          props.rewardPlayActive ? 'is-reward-play' : ''
        }`}
        aria-hidden="true"
      />
      <canvas ref={overlayCanvasRef} className="bunny-stage-overlay" aria-hidden="true" />
    </>
  );
};
