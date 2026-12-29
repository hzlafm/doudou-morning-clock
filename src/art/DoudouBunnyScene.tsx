import React, { useEffect, useRef } from 'react';
import { soundPlayer } from '../audio/soundPlayer';
import { resolveBreakfastFoodKind, resolveBunnyStagePlan, type ResolvedBunnyStagePlan } from './bunny/allDayMapping';
import { BASE_CLIPS, MORNING_ACTIONS } from './bunny/clips';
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
    const homeY = visibleH * 0.8;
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

  // Soft golden shock ring
  ctx.strokeStyle = burst.isDouble ? '#F5B83D' : '#F3A14D';
  ctx.lineWidth = lerp(4.2, 1.1, u);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();

  // Radiating pastel sparks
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
 * Full-bleed Pure-Vector 3D Live Doudou Bunny Theater Stage.
 * - Background Canvas (z-index: 0): Sunlit storybook oak room / starlit bedroom / kindergarten street,
 *   scene props, yellow school bus cinema, afternoon reward yarn ball, and depth-sorted bunny when on rug.
 * - Overlay Canvas (z-index: 5, pointer-events: none): Elevates Doudou Bunny smoothly above the frosted
 *   right island ONLY while running out to pat a clicked card/button directly on top of it, keeping strict
 *   physical garment continuity (never teleporting vest or cap mid-run).
 * - Anti-screen-addiction: Zero touch/cursor play reactions during morning/day/night; interactive yarn ball,
 *   roll & spinFall unlock ONLY during the 2-minute afternoon on-time reward window and settle into lieDown -> sleep.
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
    const bgCtx = bgCanvas.getContext('2d');
    const ovCtx = overlayCanvas.getContext('2d');
    if (!bgCtx || !ovCtx) return;

    const smoother = createPoseSmoother();
    let metrics = computeStageMetrics(window.innerWidth, window.innerHeight);

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [bgCanvas, overlayCanvas]) {
        c.width = Math.max(1, Math.round(w * dpr));
        c.height = Math.max(1, Math.round(h * dpr));
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
      }
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ovCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      metrics = computeStageMetrics(w, h);
    };
    resize();
    window.addEventListener('resize', resize);

    // Core animation & physical continuity state
    const initialPlan = resolveBunnyStagePlan(propsRef.current);
    let settledPlan: ResolvedBunnyStagePlan = initialPlan;
    let settledKey = planSignature(initialPlan);
    let actionClock = 0;
    let alreadyDressedInRun = false;
    let alreadyHattedInRun = false;
    let wearingVest = initialPlan.morningActionId === 'dress_1' ? false : initialPlan.targetVest;
    let wearingHat = initialPlan.morningActionId === 'shoes_1' ? false : initialPlan.targetHat;

    // Wake transition micro-clip when waking up from sleep
    let wakeClipRemaining = 0;

    // Alert reminder pulse (brief meow stomp, strictly never on toilet/dormant)
    let lastAlertPulseId = propsRef.current.alertPulseId ?? 0;
    let alertPulseRemaining = 0;
    let alertPulseClock = 0;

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

    // Real-time lip-sync smoothing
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

    // Pointer listeners on bgCanvas ONLY take effect while rewardPlayActive === true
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
        // Gentle tap directly on bunny during afternoon reward -> happy purr360 binky!
        rewardSpecialClip = 'purr360';
        rewardSpecialClock = 0;
        smoother.trigger(0.18);
        bursts.push({ x: px, y: py, age: 0, dur: 0.42, isDouble: true });
        propsRef.current.onRewardInteraction?.('pet');
      } else if (px < metrics.visibleW && py < metrics.visibleH) {
        // Tap on floor -> toss yarn ball gently toward tapped spot!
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

      // Detect playful horizontal wiggling for roll / spinFall / purr360
      if (Math.abs(dx) > 6) {
        const dir = dx > 0 ? 1 : -1;
        if (yarn.lastDirX !== 0 && dir !== yarn.lastDirX) {
          yarn.wiggleEnergy = Math.min(6, yarn.wiggleEnergy + 1.35);
          if (yarn.wiggleEnergy >= 4.2 && rewardSpecialClip === 'none') {
            const isDizzy = Math.hypot(yarn.vx, yarn.vy) > 540;
            rewardSpecialClip = isDizzy ? 'spinFall' : 'roll';
            rewardSpecialClock = 0;
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.16);
            propsRef.current.onRewardInteraction?.(isDizzy ? 'dizzy' : 'roll');
          } else if (yarn.wiggleEnergy >= 2.3 && rewardSpecialClip === 'none' && Math.hypot(yarn.vx, yarn.vy) < 380) {
            rewardSpecialClip = 'purr360';
            rewardSpecialClock = 0;
            yarn.wiggleEnergy = 0;
            smoother.trigger(0.18);
            propsRef.current.onRewardInteraction?.('pet');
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

      // 1. Handle Afternoon 2-Minute Reward Playground toggle
      if (rewardActive !== prevRewardActive) {
        prevRewardActive = rewardActive;
        if (rewardActive) {
          patPhase = 'idle';
          alertPulseRemaining = 0;
          settleClipPhase = 'none';
          rewardSpecialClip = 'none';
          yarn.active = true;
          resetYarnPosition();
          smoother.trigger(0.22);
        } else {
          yarn.active = false;
          yarn.dragging = false;
          rewardSpecialClip = 'none';
          // Auto settle: walk back home -> lieDown -> calm rest
          settleClipPhase = Math.hypot(bunnyX - metrics.homeX, bunnyY - metrics.homeY) > 16 ? 'returning' : 'lieDown';
          settleClock = 0;
          smoother.trigger(0.24);
        }
      }

      // 2. Detect new pat command from user clicking any option / button
      if (!rewardActive && cur.patCommand && cur.patCommand.id !== lastPatId) {
        lastPatId = cur.patCommand.id;
        // Preserve current physical state while bunny runs out to slap the button
        if (patPhase === 'idle') {
          patFrozenPlan = settledPlan;
          patFrozenVest = wearingVest;
          patFrozenHat = wearingHat;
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
        const dir = patBtnX >= metrics.homeX - 24 ? 1 : -1;
        patYaw = dir * 1.28;
        patTargetX = clamp(patBtnX - dir * reach.dx * metrics.baseScale, 46, metrics.w - 46);
        patTargetY = clamp(patBtnY - reach.dy * metrics.baseScale, 76, metrics.h - 18);
        patPhase = 'toCard';
        patTimer = 0;
        patSlapBurstFired = false;
        alertPulseRemaining = 0;
        wakeClipRemaining = 0;
        settleClipPhase = 'none';
        smoother.trigger(0.16);
      }

      // 3. Detect alert reminder pulse (1-min / 5-10min, strictly skipped on toilet or dormant)
      if (cur.alertPulseId && cur.alertPulseId !== lastAlertPulseId) {
        lastAlertPulseId = cur.alertPulseId;
        if (!rewardActive && patPhase === 'idle' && desiredPlan.allowAlertThump) {
          alertPulseRemaining = BASE_CLIPS.meow.duration;
          alertPulseClock = 0;
          smoother.trigger(0.18);
        }
      }

      // 4. Sync settled plan ONLY when not mid-pat (strict physical continuity!)
      if (patPhase === 'idle' && desiredKey !== settledKey) {
        const wasSleeping = settledPlan.baseClipId === 'sleep';
        const nowAwakeMorning =
          desiredPlan.mode === 'morning_action' && desiredPlan.morningActionId === 'wakeup_0';
        settledPlan = desiredPlan;
        settledKey = desiredKey;
        actionClock = 0;
        alreadyDressedInRun = false;
        alreadyHattedInRun = false;
        if (settledPlan.morningActionId === 'dress_1') {
          wearingVest = false;
        } else {
          wearingVest = settledPlan.targetVest;
        }
        if (settledPlan.morningActionId === 'shoes_1') {
          wearingHat = false;
        } else {
          wearingHat = settledPlan.targetHat;
        }
        if (wasSleeping && !nowAwakeMorning && desiredPlan.baseClipId !== 'sleep') {
          wakeClipRemaining = BASE_CLIPS.wake.duration;
        }
        smoother.trigger(0.24);
      }

      // Update tap bursts
      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        bursts[i].age += dt;
        if (bursts[i].age >= bursts[i].dur) bursts.splice(i, 1);
      }

      // Clear both canvases
      bgCtx.clearRect(0, 0, metrics.w, metrics.h);
      ovCtx.clearRect(0, 0, metrics.w, metrics.h);

      // Determine active plan & garment state for this frame
      const activePlan = patPhase !== 'idle' ? patFrozenPlan : settledPlan;
      const isBusScene = !rewardActive && patPhase === 'idle' && activePlan.propKind === 'bus_cinema';

      // Draw room / night room / kindergarten street backdrop on bgCanvas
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

      // Compute pose, bunny world position, held food, and props
      let pose: Pose;
      let heldFood: HeldFoodSpec | null = null;
      let renderVest = patPhase !== 'idle' ? patFrozenVest : wearingVest;
      let renderHat = patPhase !== 'idle' ? patFrozenHat : wearingHat;
      let renderScale = metrics.baseScale;
      let renderX = metrics.homeX;
      let renderY = metrics.homeY;
      let drawBunnyOnOverlay = false;
      let isSleepingNow = false;

      if (rewardActive) {
        // ============================================================
        // AFTERNOON 2-MINUTE ON-TIME REWARD PLAYGROUND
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
        // Soft Verlet-like string trail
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
            // Gently roll slightly across the rug
            const rollDir = Math.sin(bunnyYaw) >= 0 ? 1 : -1;
            bunnyX = clamp(bunnyX + rollDir * 55 * dt, 64, metrics.visibleW - 64);
          }
          pose.root.yaw += bunnyYaw;
          if (rewardSpecialClock >= dur) {
            rewardSpecialClip = 'none';
            smoother.trigger(0.2);
          }
        } else {
          // Chase yarn ball with natural walk / run + bat when close!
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
            // Close enough to bat the yarn ball playfully!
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
              propsRef.current.onRewardInteraction?.('bat');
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
        renderX = bunnyX;
        renderY = bunnyY;
        const rawRewardSpeech = soundPlayer.getSpeechLevel();
        speechSmooth = lerp(speechSmooth, rawRewardSpeech, 1 - Math.exp(-dt * 24));
        if (speechSmooth > 0.03) {
          pose.mouth.open = Math.max(pose.mouth.open, clamp(speechSmooth * 0.62, 0, 0.72));
        }
        pose = smoother.apply(pose, dt);

        // Draw yarn ball + bunny depth-sorted by Y
        if (yarn.y < bunnyY) {
          drawYarnBall(bgCtx, yarn.x, yarn.y, yarn.rot, yarn.tail);
          drawBunny(bgCtx, pose, {
            x: renderX,
            y: renderY,
            scale: renderScale,
            coatId,
            outfitId,
            wearsVest: renderVest,
            wearsHat: renderHat,
            outline: false,
            shadow: true,
            fx: true,
          });
        } else {
          drawBunny(bgCtx, pose, {
            x: renderX,
            y: renderY,
            scale: renderScale,
            coatId,
            outfitId,
            wearsVest: renderVest,
            wearsHat: renderHat,
            outline: false,
            shadow: true,
            fx: true,
          });
          drawYarnBall(bgCtx, yarn.x, yarn.y, yarn.rot, yarn.tail);
        }
        for (const b of bursts) drawTapBurst(bgCtx, b);
        return;
      }

      // ============================================================
      // NORMAL / MORNING / PAT-COURIER / BUS CINEMA MODES
      // ============================================================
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
            // If next destination is the outdoor yellow school bus cinema, cut straight to the sunny bus stop!
            if (desiredPlan.propKind === 'bus_cinema') {
              patPhase = 'idle';
              bunnyX = metrics.homeX;
              bunnyY = metrics.homeY;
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
          // patPhase === 'toHome'
          const dx = metrics.homeX - bunnyX;
          const dy = metrics.homeY - bunnyY;
          const dist = Math.hypot(dx, dy);
          const speed = clamp(dist * 9.5, 760, 1950);
          const step = speed * dt;
          if (dist <= step + 8) {
            bunnyX = metrics.homeX;
            bunnyY = metrics.homeY;
            patPhase = 'idle';
            // Now safely adopt the latest plan & garment state back on the home rug!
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
        renderX = bunnyX;
        renderY = bunnyY;
      } else if (settleClipPhase !== 'none') {
        // Post-reward gentle return + lieDown settle
        if (settleClipPhase === 'returning') {
          const dx = metrics.homeX - bunnyX;
          const dy = metrics.homeY - bunnyY;
          const dist = Math.hypot(dx, dy);
          const step = 150 * dt;
          if (dist <= step + 4) {
            bunnyX = metrics.homeX;
            bunnyY = metrics.homeY;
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
          renderX = bunnyX;
          renderY = bunnyY;
        } else {
          settleClock += dt;
          const ld = BASE_CLIPS.lieDown;
          const tNorm = clamp(settleClock / ld.duration, 0, 1);
          pose = ld.pose(tNorm);
          pose.root.yaw += settledPlan.baseYaw;
          bunnyX = metrics.homeX;
          bunnyY = metrics.homeY;
          renderX = metrics.homeX;
          renderY = metrics.homeY;
          if (settleClock >= ld.duration) {
            settleClipPhase = 'none';
            smoother.trigger(0.28);
            cur.onRewardPlayEnd?.();
          }
        }
      } else if (alertPulseRemaining > 0) {
        alertPulseClock += dt;
        alertPulseRemaining -= dt;
        const mDef = BASE_CLIPS.meow;
        const tNorm = clamp(alertPulseClock / mDef.duration, 0, 1);
        pose = mDef.pose(tNorm);
        pose.root.yaw += activePlan.baseYaw;
        bunnyX = metrics.homeX;
        bunnyY = metrics.homeY;
        renderX = metrics.homeX;
        renderY = metrics.homeY;
        if (alertPulseRemaining <= 0) {
          smoother.trigger(0.22);
        }
      } else if (wakeClipRemaining > 0) {
        const wDef = BASE_CLIPS.wake;
        wakeClipRemaining -= dt;
        const tNorm = clamp(1 - wakeClipRemaining / wDef.duration, 0, 1);
        pose = wDef.pose(tNorm);
        pose.root.yaw += activePlan.baseYaw;
        bunnyX = metrics.homeX;
        bunnyY = metrics.homeY;
        renderX = metrics.homeX;
        renderY = metrics.homeY;
        if (wakeClipRemaining <= 0) {
          smoother.trigger(0.22);
        }
      } else if (activePlan.mode === 'morning_action' && activePlan.morningActionId) {
        const act = MORNING_ACTIONS[activePlan.morningActionId];
        actionClock += dt;
        const tNorm = act.isBusCinema
          ? clamp(actionClock / act.duration, 0, 1)
          : (actionClock % act.duration) / act.duration;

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
        if (act.heldFood) {
          heldFood = act.heldFood(tNorm, foodKind);
        }
        bunnyX = metrics.homeX;
        bunnyY = metrics.homeY;
        renderX = metrics.homeX;
        renderY = metrics.homeY;

        // Special Full-Cinema Bus Departure Renderer (5 beats, proportional scaling)
        if (act.isBusCinema) {
          const bus = computeBusCinema(tNorm, metrics.homeX, metrics.homeY, metrics.baseScale, metrics.w);
          drawCinematicBus(bgCtx, bus, outfitId, tNorm, coatId);
          drawHoppingBackpack(bgCtx, bus, outfitId);
          if (bus.bunnyVisibleOutside) {
            const smoothedBusPose = smoother.apply(pose, dt);
            drawBunny(bgCtx, smoothedBusPose, {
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
        bunnyX = metrics.homeX;
        bunnyY = metrics.homeY;
        renderX = metrics.homeX;
        renderY = metrics.homeY;
      }

      // Real-time RMS voice lip-sync (never opens mouth during sleep!)
      const rawSpeech = isSleepingNow ? 0 : soundPlayer.getSpeechLevel();
      speechSmooth = lerp(speechSmooth, rawSpeech, 1 - Math.exp(-dt * 24));
      if (speechSmooth > 0.03) {
        pose.mouth.open = Math.max(pose.mouth.open, clamp(speechSmooth * 0.62, 0, 0.72));
      }

      // C2 quintic pose smoothing
      pose = smoother.apply(pose, dt);

      // Build scene props for current room context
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
        // Bunny is leaping/slapping across the right frosted card -> props on bgCanvas, bunny + bursts on overlayCanvas
        drawPropsScaled(backProps);
        drawPropsScaled(frontProps);
        drawBunny(ovCtx, pose, {
          x: renderX,
          y: renderY,
          scale: renderScale,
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
        // Bunny is settled on its home rug -> exact 3D depth-sorted draw on bgCanvas (props in front stay in front!)
        drawPropsScaled(backProps);
        drawBunny(bgCtx, pose, {
          x: renderX,
          y: renderY,
          scale: renderScale,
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
        for (const b of bursts) drawTapBurst(ovCtx, b);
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
