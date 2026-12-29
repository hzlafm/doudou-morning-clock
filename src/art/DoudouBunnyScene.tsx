import React, { useEffect, useRef } from 'react';
import { soundPlayer } from '../audio/soundPlayer';
import { resolveBreakfastFoodKind, resolveBunnyStagePlan, type ResolvedBunnyStagePlan } from './bunny/allDayMapping';
import { BASE_CLIPS, MORNING_ACTIONS } from './bunny/clips';
import {
  type ClayHomeRoomId,
  createClayHomeEngine,
  resolveClayRoomForStage,
  shouldStayInCurrentRoomOnBoard,
} from './bunny/homeClay3d';
import {
  clamp,
  createPoseSmoother,
  drawBunny,
  lerp,
  ss,
  TAU,
  wrap,
} from './bunny/rigEngine';
import {
  buildSceneProps,
  computeBusCinema,
  drawCinematicBus,
  drawHoppingBackpack,
  drawStageBackground,
  drawYarnBall,
} from './bunny/stageProps';
import type { BaseClipId, DoudouBunnySceneProps, HeldFoodSpec, Pose } from './bunny/types';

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

interface BurstEffect {
  x: number;
  y: number;
  age: number;
  dur: number;
  isDouble: boolean;
}

interface YarnState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  dragging: boolean;
  pointerId: number | null;
  lastPx: number;
  lastPy: number;
  lastTime: number;
  wiggleEnergy: number;
  lastDirX: number;
  tail: Array<{ x: number; y: number }>;
}

const PAW_REACH: Record<'pawLeft' | 'pawRight' | 'pawBoth', { dx: number; dy: number }> = {
  pawLeft: { dx: 33.0, dy: -15.5 },
  pawRight: { dx: 19.5, dy: -9.5 },
  pawBoth: { dx: 29.8, dy: -5.8 },
};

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

function drawTapBurst(ctx: CanvasRenderingContext2D, burst: BurstEffect): void {
  const u = clamp(burst.age / burst.dur, 0, 1);
  if (u >= 1) return;
  const alpha = (1 - ss(0.42, 1, u)) * 0.96;
  const maxR = burst.isDouble ? 44 : 34;
  const r = lerp(8, maxR, ss(0, 0.72, u));
  ctx.save();
  ctx.translate(burst.x, burst.y);
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = burst.isDouble ? '#F5B83D' : '#F3A14D';
  ctx.lineWidth = lerp(4.2, 1.1, u);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();

  const rays = burst.isDouble ? 8 : 6;
  for (let i = 0; i < rays; i += 1) {
    const ang = (i / rays) * TAU + 0.25;
    const d0 = r * 0.55;
    const d1 = r * 1.15;
    ctx.strokeStyle = i % 2 === 0 ? '#FFE27A' : '#F58EA2';
    ctx.lineWidth = lerp(3.2, 1.0, u);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * d0, Math.sin(ang) * d0);
    ctx.lineTo(Math.cos(ang) * d1, Math.sin(ang) * d1);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Full-bleed Soft-Clay 3D Real-Home Dollhouse + Original Volumetric Doudou Bunny Stage.
 * - Background Canvas (z-index: 0): True 3D warm storybook soft-clay diorama of the family's real home
 *   (Master Bedroom, Master Bathroom, Living Room, Dining Room, Entryway & outdoor School Bus stop),
 *   supporting free 360° drag rotation & pinch/wheel zoom, smooth room focus glides, and the original
 *   volumetric Doudou Bunny rendered onto a live 3D depth-tested camera-synced billboard.
 *   (Automatically falls back to Canvas 2D room rendering if WebGL is unavailable.)
 * - Overlay Canvas (z-index: 5, pointer-events: none): Elevates the original Doudou Bunny cleanly above
 *   the right frosted operation island when hopping out to pat clicked cards/buttons, and hosts the
 *   2-minute afternoon yarn-ball reward playground over the 3D living room rug.
 */
export const DoudouBunnyScene: React.FC<DoudouBunnySceneProps> = (props) => {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef<DoudouBunnySceneProps>(props);
  propsRef.current = props;

  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!bgCanvas || !overlayCanvas) return;

    const ovCtx = overlayCanvas.getContext('2d');
    if (!ovCtx) return;

    // Initialize true 3D Soft-Clay Home Engine on bgCanvas (or safe 2D fallback if WebGL unavailable)
    const clayEngine = createClayHomeEngine(bgCanvas);
    const fallbackBgCtx = clayEngine ? null : bgCanvas.getContext('2d');
    if (!clayEngine && !fallbackBgCtx) return;

    const smoother = createPoseSmoother();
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

    // Live projected screen anchor of Doudou Bunny in the 3D soft-clay home (used for pat-button launches!)
    let liveScreenX = metrics.homeX;
    let liveScreenY = metrics.homeY;
    let liveScreenScale = metrics.baseScale;

    // Button-patting courier state
    let lastPatId = propsRef.current.patCommand?.id ?? 0;
    let patPhase: 'idle' | 'toCard' | 'patCard' | 'toHome' = 'idle';
    let patFrozenPlan: ResolvedBunnyStagePlan = initialPlan;
    let patFrozenVest = wearingVest;
    let patFrozenHat = wearingHat;
    let patClip: 'pawLeft' | 'pawRight' | 'pawBoth' = 'pawLeft';
    let patTargetX = metrics.homeX;
    let patTargetY = metrics.homeY;
    let patBtnX = metrics.homeX;
    let patBtnY = metrics.homeY;
    let patYaw = 1.25;
    let patTimer = 0;
    let patSlapBurstFired = false;
    let bunnyX = metrics.homeX;
    let bunnyY = metrics.homeY;
    let bunnyYaw = initialPlan.baseYaw;
    let runCycle = 0;
    const bursts: BurstEffect[] = [];

    let speechSmooth = 0;

    // Afternoon 2-minute reward playground state
    let prevRewardActive = Boolean(propsRef.current.rewardPlayActive);
    let settleClipPhase: 'none' | 'returning' | 'lieDown' = 'none';
    let settleClock = 0;
    let rewardSpecialClip: 'none' | 'purr360' | 'roll' | 'spinFall' | 'pawLeft' | 'pawRight' = 'none';
    let rewardSpecialClock = 0;
    let rewardPawToggle = false;
    const yarn: YarnState = {
      active: prevRewardActive,
      x: metrics.homeX - 75,
      y: metrics.homeY + 12,
      vx: 0,
      vy: 0,
      rot: 0,
      dragging: false,
      pointerId: null,
      lastPx: 0,
      lastPy: 0,
      lastTime: 0,
      wiggleEnergy: 0,
      lastDirX: 0,
      tail: Array.from({ length: 9 }, () => ({ x: metrics.homeX - 75, y: metrics.homeY + 12 })),
    };

    const resetYarnPosition = () => {
      yarn.x = clamp(metrics.homeX - 78 * (metrics.baseScale / 1.8), 54, metrics.visibleW - 54);
      yarn.y = clamp(metrics.homeY + 10, 100, metrics.visibleH - 42);
      yarn.vx = 0;
      yarn.vy = 0;
      yarn.rot = 0;
      yarn.dragging = false;
      yarn.pointerId = null;
      yarn.wiggleEnergy = 0;
      yarn.tail = Array.from({ length: 9 }, () => ({ x: yarn.x, y: yarn.y }));
    };

    // Pointer listeners on bgCanvas for afternoon 2-minute yarn ball playground
    const onPointerDown = (e: PointerEvent) => {
      if (!propsRef.current.rewardPlayActive) return;
      const rect = bgCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const dYarn = Math.hypot(px - yarn.x, py - yarn.y);
      const dBunny = Math.hypot(px - bunnyX, py - (bunnyY - 26 * metrics.baseScale));
      if (dYarn <= 46) {
        yarn.dragging = true;
        yarn.pointerId = e.pointerId;
        yarn.lastPx = px;
        yarn.lastPy = py;
        yarn.lastTime = performance.now();
        yarn.vx = 0;
        yarn.vy = 0;
        try {
          bgCanvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      } else if (dBunny <= 58 * metrics.baseScale) {
        rewardSpecialClip = 'purr360';
        rewardSpecialClock = 0;
        smoother.trigger(0.18);
        bursts.push({ x: px, y: py, age: 0, dur: 0.42, isDouble: true });
      } else if (px < metrics.visibleW && py < metrics.visibleH) {
        const dx = px - yarn.x;
        const dy = py - yarn.y;
        const dist = Math.hypot(dx, dy) || 1;
        const spd = clamp(dist * 2.2, 160, 440);
        yarn.vx = (dx / dist) * spd;
        yarn.vy = (dy / dist) * spd;
        bursts.push({ x: px, y: py, age: 0, dur: 0.34, isDouble: false });
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!propsRef.current.rewardPlayActive || !yarn.dragging || yarn.pointerId !== e.pointerId) return;
      const rect = bgCanvas.getBoundingClientRect();
      const px = clamp(e.clientX - rect.left, 28, metrics.visibleW - 28);
      const py = clamp(e.clientY - rect.top, 64, metrics.visibleH - 28);
      const now = performance.now();
      const dtMs = Math.max(8, now - yarn.lastTime);
      const dx = px - yarn.lastPx;
      const dy = py - yarn.lastPy;
      yarn.vx = clamp((dx / dtMs) * 1000, -900, 900);
      yarn.vy = clamp((dy / dtMs) * 1000, -900, 900);
      yarn.x = px;
      yarn.y = py;
      yarn.rot += dx * 0.045;

      if (Math.abs(dx) > 6) {
        const dir = dx > 0 ? 1 : -1;
        if (yarn.lastDirX !== 0 && dir !== yarn.lastDirX) {
          yarn.wiggleEnergy = Math.min(6, yarn.wiggleEnergy + 1.35);
          if (yarn.wiggleEnergy >= 4.2 && rewardSpecialClip === 'none') {
            rewardSpecialClip = Math.hypot(yarn.vx, yarn.vy) > 540 ? 'spinFall' : 'roll';
            rewardSpecialClock = 0;
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.16);
          } else if (
            yarn.wiggleEnergy >= 2.3 &&
            rewardSpecialClip === 'none' &&
            Math.hypot(yarn.vx, yarn.vy) < 380
          ) {
            rewardSpecialClip = 'purr360';
            rewardSpecialClock = 0;
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.18);
          }
        }
        yarn.lastDirX = dir;
      }

      yarn.lastPx = px;
      yarn.lastPy = py;
      yarn.lastTime = now;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!yarn.dragging || yarn.pointerId !== e.pointerId) return;
      yarn.dragging = false;
      yarn.pointerId = null;
      const speed = Math.hypot(yarn.vx, yarn.vy);
      if (speed > 420 && rewardSpecialClip === 'none') {
        rewardSpecialClip = 'roll';
        rewardSpecialClock = 0;
        smoother.trigger(0.15);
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

    let rafId = 0;
    let lastTs = performance.now();

    const stepFrame = (nowTs: number) => {
      rafId = window.requestAnimationFrame(stepFrame);
      const dt = clamp((nowTs - lastTs) * 0.001, 1 / 240, 0.05);
      lastTs = nowTs;

      const cur = propsRef.current;
      const coatId = cur.coatId ?? 'sakura';
      const outfitId = cur.outfitId ?? 'sunny_cardigan';
      const foodKind = resolveBreakfastFoodKind(cur.breakfastId);
      const isNightDim = Boolean(cur.isNightDim);
      const rewardActive = Boolean(cur.rewardPlayActive);
      const desiredPlan = resolveBunnyStagePlan(cur);
      const desiredKey = planSignature(desiredPlan);

      // Pause 3D orbit while dragging yarn ball during afternoon reward
      clayEngine?.setOrbitEnabled(!rewardActive);

      const desiredRoomId = resolveClayRoomForStage({
        propKind: desiredPlan.propKind,
        isNightDim,
        isRewardPlay: rewardActive,
        specialMode: cur.specialMode,
      });
      const desiredSleepInMasterBed =
        !rewardActive &&
        (cur.specialMode === 'night_sleep' ||
          cur.specialMode === 'wake_ready' ||
          desiredPlan.propKind === 'wakeup_bed');
      const isRoomChange =
        desiredRoomId !== settledClayRoomId || desiredSleepInMasterBed !== settledSleepInMasterBed;

      // 1. Handle Afternoon 2-Minute Reward Playground toggle
      if (rewardActive !== prevRewardActive) {
        prevRewardActive = rewardActive;
        if (rewardActive) {
          patPhase = 'idle';
          alertPulseRemaining = 0;
          settleClipPhase = 'none';
          rewardSpecialClip = 'none';
          yarn.active = true;
          bunnyX = metrics.homeX;
          bunnyY = metrics.homeY;
          resetYarnPosition();
          smoother.trigger(0.22);
        } else {
          yarn.active = false;
          yarn.dragging = false;
          rewardSpecialClip = 'none';
          settleClipPhase =
            Math.hypot(bunnyX - metrics.homeX, bunnyY - metrics.homeY) > 16 ? 'returning' : 'lieDown';
          settleClock = 0;
          smoother.trigger(0.24);
        }
      }

      // 2. Detect new pat command from user clicking any option / button
      if (!rewardActive && cur.patCommand && cur.patCommand.id !== lastPatId) {
        lastPatId = cur.patCommand.id;
        if (clayEngine && isRoomChange) {
          // Room-switching tap: crisp golden burst on the tapped button, and immediately let
          // Doudou Bunny hop across the real 3D home through doorways into the target room!
          bursts.push({
            x: clamp(cur.patCommand.clientX, 24, metrics.w - 24),
            y: clamp(cur.patCommand.clientY, 32, metrics.h - 20),
            age: 0,
            dur: 0.42,
            isDouble: cur.patCommand.kind === 'both',
          });
          patPhase = 'idle';
          alertPulseRemaining = 0;
          wakeClipRemaining = 0;
          settleClipPhase = 'none';
        } else {
          if (patPhase === 'idle') {
            patFrozenPlan = settledPlan;
            patFrozenVest = wearingVest;
            patFrozenHat = wearingHat;
            bunnyX = clamp(liveScreenX, 40, metrics.w - 40);
            bunnyY = clamp(liveScreenY, 64, metrics.h - 24);
          }
          patClip =
            cur.patCommand.kind === 'both'
              ? 'pawBoth'
              : cur.patCommand.kind === 'right'
              ? 'pawRight'
              : 'pawLeft';
          patBtnX = clamp(cur.patCommand.clientX, 24, metrics.w - 24);
          patBtnY = clamp(cur.patCommand.clientY, 32, metrics.h - 20);
          const reach = PAW_REACH[patClip];
          const patScale = clamp(liveScreenScale, 1.05, 1.95);
          const dir = patBtnX >= bunnyX - 24 ? 1 : -1;
          patYaw = dir * 1.28;
          patTargetX = clamp(patBtnX - dir * reach.dx * patScale, 46, metrics.w - 46);
          patTargetY = clamp(patBtnY - reach.dy * patScale, 76, metrics.h - 18);
          patPhase = 'toCard';
          patTimer = 0;
          patSlapBurstFired = false;
          alertPulseRemaining = 0;
          wakeClipRemaining = 0;
          settleClipPhase = 'none';
          smoother.trigger(0.16);
        }
      }

      // 3. Detect alert reminder pulse
      if (cur.alertPulseId && cur.alertPulseId !== lastAlertPulseId) {
        lastAlertPulseId = cur.alertPulseId;
        if (!rewardActive && patPhase === 'idle' && desiredPlan.allowAlertThump) {
          alertPulseRemaining = BASE_CLIPS.meow.duration;
          alertPulseClock = 0;
          smoother.trigger(0.18);
        }
      }

      // 4. Sync settled plan when not mid-pat
      if (patPhase === 'idle' && (desiredKey !== settledKey || isRoomChange)) {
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
        if (wasSleeping && !nowAwakeMorning && desiredPlan.baseClipId !== 'sleep') {
          wakeClipRemaining = BASE_CLIPS.wake.duration;
        }
        smoother.trigger(0.24);
      }

      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        bursts[i].age += dt;
        if (bursts[i].age >= bursts[i].dur) bursts.splice(i, 1);
      }

      ovCtx.clearRect(0, 0, metrics.w, metrics.h);
      if (fallbackBgCtx) fallbackBgCtx.clearRect(0, 0, metrics.w, metrics.h);

      const activePlan = patPhase !== 'idle' ? patFrozenPlan : settledPlan;
      const isBusScene = !rewardActive && patPhase === 'idle' && activePlan.propKind === 'bus_cinema';

      let pose: Pose;
      let heldFood: HeldFoodSpec | null = null;
      let renderVest = patPhase !== 'idle' ? patFrozenVest : wearingVest;
      let renderHat = patPhase !== 'idle' ? patFrozenHat : wearingHat;
      let drawBunnyOnOverlay = false;
      let isSleepingNow = false;
      let busProgress = 0;

      if (rewardActive) {
        // ============================================================
        // AFTERNOON 2-MINUTE REWARD PLAYGROUND (Over 3D Living Room!)
        // ============================================================
        yarn.wiggleEnergy = Math.max(0, yarn.wiggleEnergy - dt * 1.4);
        if (!yarn.dragging) {
          yarn.x += yarn.vx * dt;
          yarn.y += yarn.vy * dt;
          yarn.rot += yarn.vx * dt * 0.045;
          const damp = Math.exp(-dt * 2.5);
          yarn.vx *= damp;
          yarn.vy *= damp;
          const minX = 28;
          const maxX = Math.max(80, metrics.visibleW - 28);
          const minY = 66;
          const maxY = Math.max(120, metrics.visibleH - 28);
          if (yarn.x < minX) {
            yarn.x = minX;
            yarn.vx = Math.abs(yarn.vx) * 0.72;
          } else if (yarn.x > maxX) {
            yarn.x = maxX;
            yarn.vx = -Math.abs(yarn.vx) * 0.72;
          }
          if (yarn.y < minY) {
            yarn.y = minY;
            yarn.vy = Math.abs(yarn.vy) * 0.72;
          } else if (yarn.y > maxY) {
            yarn.y = maxY;
            yarn.vy = -Math.abs(yarn.vy) * 0.72;
          }
        }
        yarn.tail[0].x = yarn.x;
        yarn.tail[0].y = yarn.y;
        for (let i = 1; i < yarn.tail.length; i += 1) {
          const prev = yarn.tail[i - 1];
          const curr = yarn.tail[i];
          const dx = curr.x - prev.x;
          const dy = curr.y - prev.y;
          const dist = Math.hypot(dx, dy) || 1;
          const seg = 6.5;
          if (dist > seg) {
            curr.x = prev.x + (dx / dist) * seg;
            curr.y = prev.y + (dy / dist) * seg;
          }
        }

        renderVest = true;
        renderHat = false;

        if (rewardSpecialClip !== 'none') {
          const def = BASE_CLIPS[rewardSpecialClip];
          rewardSpecialClock += dt;
          const dur = rewardSpecialClip === 'roll' ? def.duration * 2 : def.duration;
          const tNorm = clamp((rewardSpecialClock % def.duration) / def.duration, 0, 1);
          pose = def.pose(tNorm);
          if (rewardSpecialClip === 'roll') {
            const rollDir = Math.sin(bunnyYaw) >= 0 ? 1 : -1;
            bunnyX = clamp(bunnyX + rollDir * 55 * dt, 64, metrics.visibleW - 64);
          }
          pose.root.yaw += bunnyYaw;
          if (rewardSpecialClock >= dur) {
            rewardSpecialClip = 'none';
            smoother.trigger(0.2);
          }
        } else {
          const dx = yarn.x - bunnyX;
          const dy = yarn.y - bunnyY;
          const dist = Math.hypot(dx, dy);
          const batReach = 34 * metrics.baseScale;
          if (dist > batReach + 12) {
            const desiredYaw = Math.atan2(dx, Math.max(20, dy * 1.4));
            bunnyYaw = wrap(bunnyYaw + wrap(desiredYaw - bunnyYaw) * (1 - Math.exp(-dt * 9)));
            const isFast = dist > 120;
            const speed = isFast ? 210 : 115;
            const step = Math.min(dist - batReach, speed * dt);
            bunnyX = clamp(bunnyX + (dx / dist) * step, 56, metrics.visibleW - 56);
            bunnyY = clamp(bunnyY + (dy / dist) * step, 108, metrics.visibleH - 22);
            const clip = isFast ? BASE_CLIPS.run : BASE_CLIPS.walk;
            runCycle = (runCycle + dt / clip.duration) % 1;
            pose = clip.pose(runCycle);
            pose.root.yaw += bunnyYaw;
          } else {
            const ballSpeed = Math.hypot(yarn.vx, yarn.vy);
            if (!yarn.dragging && ballSpeed < 45 && dist <= batReach + 14) {
              rewardPawToggle = !rewardPawToggle;
              rewardSpecialClip = rewardPawToggle ? 'pawLeft' : 'pawRight';
              rewardSpecialClock = 0;
              const pushX = dx === 0 && dy === 0 ? 1 : dx / (dist || 1);
              const pushY = dx === 0 && dy === 0 ? 0.2 : dy / (dist || 1);
              yarn.vx = pushX * 260 + (Math.random() - 0.5) * 90;
              yarn.vy = pushY * 220 + (Math.random() - 0.5) * 80;
              smoother.trigger(0.14);
              pose = BASE_CLIPS[rewardSpecialClip].pose(0.1);
              pose.root.yaw += bunnyYaw;
            } else {
              actionClock += dt;
              const sitDef = BASE_CLIPS.sit;
              pose = sitDef.pose((actionClock / sitDef.duration) % 1);
              const lookYaw = Math.atan2(dx, Math.max(30, dy));
              bunnyYaw = wrap(bunnyYaw + wrap(lookYaw - bunnyYaw) * (1 - Math.exp(-dt * 6)));
              pose.root.yaw += bunnyYaw;
              pose.eyes.lookX = clamp(dx / 140, -1, 1);
              pose.eyes.lookY = clamp(-dy / 140, -1, 1);
              pose.eyes.happy = 0.7;
            }
          }
        }
        pose = smoother.apply(pose, dt);

        if (clayEngine) {
          clayEngine.renderFrame({
            dt,
            roomId: 'living_reward',
            propKind: 'none',
            eatStage: 0,
            foodKind,
            isNightDim: false,
            isSleepInMasterBed: false,
            hideInSceneBunny: true,
            bunnyVisible: false,
            pose,
            coatId,
            outfitId,
            wearsVest: true,
            wearsHat: false,
            heldFood: null,
          });
        } else if (fallbackBgCtx) {
          drawStageBackground(
            fallbackBgCtx,
            metrics.w,
            metrics.h,
            metrics.homeX,
            metrics.homeY,
            false,
            false,
            metrics.isPortrait,
            metrics.visibleW,
            'none'
          );
        }

        const playCtx = clayEngine ? ovCtx : fallbackBgCtx!;
        if (yarn.y < bunnyY) {
          drawYarnBall(playCtx, yarn.x, yarn.y, yarn.rot, yarn.tail);
          drawBunny(playCtx, pose, {
            x: bunnyX,
            y: bunnyY,
            scale: metrics.baseScale,
            coatId,
            outfitId,
            wearsVest: true,
            wearsHat: false,
            outline: false,
            shadow: true,
            fx: true,
          });
        } else {
          drawBunny(playCtx, pose, {
            x: bunnyX,
            y: bunnyY,
            scale: metrics.baseScale,
            coatId,
            outfitId,
            wearsVest: true,
            wearsHat: false,
            outline: false,
            shadow: true,
            fx: true,
          });
          drawYarnBall(playCtx, yarn.x, yarn.y, yarn.rot, yarn.tail);
        }
        for (const b of bursts) drawTapBurst(ovCtx, b);
        return;
      }

      // ============================================================
      // NORMAL / MORNING / PAT-COURIER / CORRIDOR-HOPPING / SCHOOL BUS
      // ============================================================
      // Advance 3D doorway-respecting locomotion FIRST so we drive the authentic hopping gait!
      const clayNav = clayEngine
        ? clayEngine.advanceNavigation({
            dt,
            roomId: desiredRoomId,
            isSleepInMasterBed: desiredSleepInMasterBed,
            holdPosition: patPhase !== 'idle' || settleClipPhase !== 'none',
            stayInCurrentRoom: shouldStayInCurrentRoomOnBoard(cur.specialMode),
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

      let hopLiftY = 0;

      if (patPhase !== 'idle') {
        drawBunnyOnOverlay = true;
        if (patPhase === 'toCard') {
          const dx = patTargetX - bunnyX;
          const dy = patTargetY - bunnyY;
          const dist = Math.hypot(dx, dy);
          const speed = clamp(dist * 9.5, 760, 1950);
          const step = speed * dt;
          if (dist <= step + 8) {
            bunnyX = patTargetX;
            bunnyY = patTargetY;
            bunnyYaw = patYaw;
            patPhase = 'patCard';
            patTimer = 0;
            smoother.trigger(0.08);
            pose = BASE_CLIPS[patClip].pose(0);
            pose.root.yaw += patYaw;
          } else {
            bunnyX += (dx / dist) * step;
            bunnyY += (dy / dist) * step;
            const moveYaw = Math.atan2(dx, Math.max(18, dy * 0.9));
            bunnyYaw = wrap(bunnyYaw + wrap(moveYaw - bunnyYaw) * (1 - Math.exp(-dt * 20)));
            runCycle = (runCycle + dt / (BASE_CLIPS.run.duration * 0.65)) % 1;
            pose = BASE_CLIPS.run.pose(runCycle);
            pose.root.yaw += bunnyYaw;
          }
        } else if (patPhase === 'patCard') {
          patTimer += dt;
          const patDur = 0.28;
          const tNorm = clamp(patTimer / patDur, 0, 1);
          pose = BASE_CLIPS[patClip].pose(tNorm);
          pose.root.yaw += patYaw;
          if (!patSlapBurstFired && tNorm >= 0.35) {
            patSlapBurstFired = true;
            bursts.push({
              x: patBtnX,
              y: patBtnY,
              age: 0,
              dur: 0.42,
              isDouble: patClip === 'pawBoth',
            });
          }
          if (patTimer >= patDur) {
            if (desiredPlan.propKind === 'bus_cinema') {
              patPhase = 'idle';
              settledPlan = desiredPlan;
              settledKey = desiredKey;
              actionClock = 0;
              wearingVest = desiredPlan.targetVest;
              wearingHat = desiredPlan.targetHat;
              smoother.reset();
            } else {
              patPhase = 'toHome';
              patTimer = 0;
              smoother.trigger(0.12);
            }
          }
        } else {
          const homeTargetX = clamp(liveScreenX, 40, metrics.w - 40);
          const homeTargetY = clamp(liveScreenY, 64, metrics.h - 24);
          const dx = homeTargetX - bunnyX;
          const dy = homeTargetY - bunnyY;
          const dist = Math.hypot(dx, dy);
          const speed = clamp(dist * 9.5, 760, 1950);
          const step = speed * dt;
          if (dist <= step + 8) {
            bunnyX = homeTargetX;
            bunnyY = homeTargetY;
            patPhase = 'idle';
            settledPlan = desiredPlan;
            settledKey = desiredKey;
            actionClock = 0;
            alreadyDressedInRun = false;
            alreadyHattedInRun = false;
            wearingVest = settledPlan.morningActionId === 'dress_1' ? false : settledPlan.targetVest;
            wearingHat = settledPlan.morningActionId === 'shoes_1' ? false : settledPlan.targetHat;
            bunnyYaw = settledPlan.baseYaw;
            smoother.trigger(0.18);
            pose = BASE_CLIPS.sit.pose(0);
            pose.root.yaw += bunnyYaw;
          } else {
            bunnyX += (dx / dist) * step;
            bunnyY += (dy / dist) * step;
            const moveYaw = Math.atan2(dx, Math.max(18, dy * 0.9));
            bunnyYaw = wrap(bunnyYaw + wrap(moveYaw - bunnyYaw) * (1 - Math.exp(-dt * 20)));
            runCycle = (runCycle + dt / (BASE_CLIPS.run.duration * 0.65)) % 1;
            pose = BASE_CLIPS.run.pose(runCycle);
            pose.root.yaw += bunnyYaw;
          }
        }
      } else if (settleClipPhase !== 'none') {
        drawBunnyOnOverlay = true;
        if (settleClipPhase === 'returning') {
          const homeTargetX = clamp(liveScreenX, 40, metrics.w - 40);
          const homeTargetY = clamp(liveScreenY, 64, metrics.h - 24);
          const dx = homeTargetX - bunnyX;
          const dy = homeTargetY - bunnyY;
          const dist = Math.hypot(dx, dy);
          const step = 150 * dt;
          if (dist <= step + 4) {
            bunnyX = homeTargetX;
            bunnyY = homeTargetY;
            settleClipPhase = 'lieDown';
            settleClock = 0;
            smoother.trigger(0.24);
            pose = BASE_CLIPS.lieDown.pose(0);
            pose.root.yaw += settledPlan.baseYaw;
          } else {
            bunnyX += (dx / dist) * step;
            bunnyY += (dy / dist) * step;
            const moveYaw = Math.atan2(dx, Math.max(20, dy));
            bunnyYaw = wrap(bunnyYaw + wrap(moveYaw - bunnyYaw) * (1 - Math.exp(-dt * 10)));
            runCycle = (runCycle + dt / BASE_CLIPS.walk.duration) % 1;
            pose = BASE_CLIPS.walk.pose(runCycle);
            pose.root.yaw += bunnyYaw;
          }
        } else {
          settleClock += dt;
          const ld = BASE_CLIPS.lieDown;
          const tNorm = clamp(settleClock / ld.duration, 0, 1);
          pose = ld.pose(tNorm);
          pose.root.yaw += settledPlan.baseYaw;
          bunnyX = clamp(liveScreenX, 40, metrics.w - 40);
          bunnyY = clamp(liveScreenY, 64, metrics.h - 24);
          if (settleClock >= ld.duration) {
            settleClipPhase = 'none';
            smoother.trigger(0.28);
            cur.onRewardPlayEnd?.();
          }
        }
      } else if (clayNav?.isTraveling) {
        // Hop briskly along real 3D doorways & hallways using the iconic bunny hop gait!
        const hopClip = clayNav.travelStyle === 'run' ? BASE_CLIPS.run : BASE_CLIPS.walk;
        travelHopCycle = (travelHopCycle + dt / hopClip.duration) % 1;
        pose = hopClip.pose(travelHopCycle);
        // Subtle 3D floor bounce synced to airborne phase (yaw is aligned automatically to travel heading in homeClay3d!)
        hopLiftY =
          clayNav.travelStyle === 'run'
            ? (0.5 + 0.5 * Math.cos((2 * travelHopCycle - 0.74) * Math.PI)) * 0.058
            : Math.max(0, Math.sin(travelHopCycle * TAU)) * 0.032;
        if (activePlan.propKind === 'bus_cinema' && activePlan.morningActionId) {
          const act = MORNING_ACTIONS[activePlan.morningActionId];
          actionClock = Math.min(actionClock + dt, act.duration * 0.24);
          busProgress = clamp(actionClock / act.duration, 0, 1);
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

      // Real-time RMS voice lip-sync (never opens mouth during sleep!)
      const rawSpeech = isSleepingNow ? 0 : soundPlayer.getSpeechLevel();
      speechSmooth = lerp(speechSmooth, rawSpeech, 1 - Math.exp(-dt * 24));
      if (speechSmooth > 0.03) {
        pose.mouth.open = Math.max(pose.mouth.open, clamp(speechSmooth * 0.62, 0, 0.72));
      }

      pose = smoother.apply(pose, dt);

      // ============================================================
      // RENDER TRUE 3D SOFT-CLAY HOME + ORIGINAL FINE DOUDOU BUNNY!
      // ============================================================
      if (clayEngine) {
        const frameInfo = clayEngine.renderFrame({
          dt,
          roomId: desiredRoomId,
          propKind: desiredPlan.propKind,
          eatStage: desiredPlan.eatStage,
          foodKind,
          isNightDim,
          isSleepInMasterBed: desiredSleepInMasterBed,
          hideInSceneBunny: drawBunnyOnOverlay,
          bunnyVisible: true,
          hopLiftY,
          pose,
          coatId,
          outfitId,
          wearsVest: renderVest,
          wearsHat: renderHat,
          heldFood: drawBunnyOnOverlay || clayNav?.isTraveling ? null : heldFood,
          busProgress,
        });

        liveScreenX = frameInfo.bunnyScreenX;
        liveScreenY = frameInfo.bunnyScreenY;
        liveScreenScale = frameInfo.bunnyScreenScale;

        if (drawBunnyOnOverlay) {
          drawBunny(ovCtx, pose, {
            x: bunnyX,
            y: bunnyY,
            scale: clamp(liveScreenScale, 1.05, 1.95),
            coatId,
            outfitId,
            wearsVest: renderVest,
            wearsHat: renderHat,
            heldFood: null,
            outline: false,
            shadow: true,
            fx: true,
          });
        }
        for (const b of bursts) drawTapBurst(ovCtx, b);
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
        for (const b of bursts) drawTapBurst(ovCtx, b);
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

      if (drawBunnyOnOverlay) {
        drawPropsScaled(backProps);
        drawPropsScaled(frontProps);
        drawBunny(ovCtx, pose, {
          x: bunnyX,
          y: bunnyY,
          scale: metrics.baseScale,
          coatId,
          outfitId,
          wearsVest: renderVest,
          wearsHat: renderHat,
          heldFood: null,
          outline: false,
          shadow: true,
          fx: true,
        });
        for (const b of bursts) drawTapBurst(ovCtx, b);
      } else {
        drawPropsScaled(backProps);
        drawBunny(bgCtx, pose, {
          x: metrics.homeX,
          y: metrics.homeY,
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
        drawPropsScaled(frontProps);
        for (const b of bursts) drawTapBurst(bgCtx, b);
      }
    };

    rafId = window.requestAnimationFrame(stepFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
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
