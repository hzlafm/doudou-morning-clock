import { clamp, lerp, ss, TAU } from './rigEngine';
import type { StarlightTier } from './types';

interface DepartureBloom {
  x: number;
  y: number;
  age: number;
  dur: number;
  tier: StarlightTier;
  rotation: number;
}

interface BurstGlint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  dur: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  coreColor: string;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  dur: number;
  radius: number;
  color: string;
  twinklePhase: number;
}

interface StarlightWisp {
  x0: number;
  y0: number;
  age: number;
  dur: number;
  tier: StarlightTier;
  arcSign: number;
  arcLift: number;
  weaveAmp: number;
  weavePhase: number;
  headRadius: number;
  coreColor: string;
  glowColor: string;
  ribbonColor: string;
  trail: Array<{ x: number; y: number }>;
  dustAccum: number;
  isLead: boolean;
  arrived: boolean;
  onArrive?: (tier: StarlightTier) => void;
}

interface ArrivalHalo2D {
  x: number;
  y: number;
  age: number;
  dur: number;
  tier: StarlightTier;
  scale: number;
}

interface FloatingEmblem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  age: number;
  dur: number;
  size: number;
  kind: 'star4' | 'star5' | 'heart';
  fillTop: string;
  fillBottom: string;
  glowColor: string;
  rot: number;
  vRot: number;
}

export interface StarlightTarget {
  x: number;
  y: number;
  scale: number;
}

export interface StarlightFxController {
  /** Launch luminous starlight courier from a clicked UI button directly to Guaiguai Bunny in her 3D room */
  launchCourier: (params: {
    startX: number;
    startY: number;
    tier: StarlightTier;
    target: StarlightTarget | null;
    onArrive?: (tier: StarlightTier) => void;
  }) => void;
  /** Play a crisp warm bloom right at the tapped point (used when bunny is away at school or during garden taps) */
  emitLocalBloom: (x: number, y: number, tier: StarlightTier) => void;
  /** Advance physics & render all luminous layers onto the top overlay canvas */
  stepAndRender: (
    ctx: CanvasRenderingContext2D,
    dt: number,
    liveTarget: StarlightTarget | null
  ) => void;
  clear: () => void;
}

const MAX_MOTES = 96;
const MAX_GLINTS = 64;
const MAX_EMBLEMS = 28;
const MAX_WISPS = 12;

/** Draws a refined concave 4-point storybook star glint (Studio Ghibli / Nintendo style) */
function drawConcaveDiamondStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  rot: number,
  fill: string,
  coreFill: string,
  alpha: number
): void {
  if (alpha <= 0.01 || outerR <= 0.4) return;
  const innerR = outerR * 0.24;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;

  // Soft radial halo behind glint
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR * 1.45);
  halo.addColorStop(0, fill);
  halo.addColorStop(0.45, fill);
  halo.addColorStop(1, 'rgba(255, 240, 195, 0)');
  ctx.fillStyle = halo;
  ctx.globalAlpha = alpha * 0.36;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 1.45, 0, TAU);
  ctx.fill();

  // Crisp concave 4-point silhouette
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -outerR);
  ctx.quadraticCurveTo(innerR * 0.45, -innerR * 0.45, outerR, 0);
  ctx.quadraticCurveTo(innerR * 0.45, innerR * 0.45, 0, outerR);
  ctx.quadraticCurveTo(-innerR * 0.45, innerR * 0.45, -outerR, 0);
  ctx.quadraticCurveTo(-innerR * 0.45, -innerR * 0.45, 0, -outerR);
  ctx.closePath();
  ctx.fill();

  // Warm ivory specular center
  ctx.fillStyle = coreFill;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Draws a softly rounded, gradient-shaded plush 5-point star with specular gloss */
function drawPlushStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  fillTop: string,
  fillBottom: string,
  glowColor: string,
  alpha: number
): void {
  if (alpha <= 0.01 || r <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Soft ambient halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
  halo.addColorStop(0, glowColor);
  halo.addColorStop(1, 'rgba(255, 224, 130, 0)');
  ctx.globalAlpha = alpha * 0.42;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, TAU);
  ctx.fill();

  // Rounded plush star contour using smooth quadratic joints
  ctx.globalAlpha = alpha;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.52;
    pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
  }
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    if (i === 0) {
      const prev = pts[pts.length - 1];
      ctx.moveTo((prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();
  ctx.fill();

  // Soft warm rim & tiny glossy highlight dot
  ctx.strokeStyle = 'rgba(255, 253, 245, 0.72)';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.18, -r * 0.24, r * 0.2, r * 0.11, -0.45, 0, TAU);
  ctx.fill();

  ctx.restore();
}

/** Draws a softly shaded plump storybook heart with specular gloss */
function drawPlushHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  fillTop: string,
  fillBottom: string,
  glowColor: string,
  alpha: number
): void {
  if (alpha <= 0.01 || r <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
  halo.addColorStop(0, glowColor);
  halo.addColorStop(1, 'rgba(249, 152, 178, 0)');
  ctx.globalAlpha = alpha * 0.36;
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, TAU);
  ctx.fill();

  ctx.globalAlpha = alpha;
  const grad = ctx.createLinearGradient(0, -r * 0.8, 0, r * 0.8);
  grad.addColorStop(0, fillTop);
  grad.addColorStop(1, fillBottom);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.66);
  ctx.bezierCurveTo(-r * 1.18, -r * 0.06, -r * 0.96, -r * 1.02, 0, -r * 0.34);
  ctx.bezierCurveTo(r * 0.96, -r * 1.02, r * 1.18, -r * 0.06, 0, r * 0.66);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 250, 252, 0.68)';
  ctx.lineWidth = Math.max(0.8, r * 0.09);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.19, r * 0.11, -0.5, 0, TAU);
  ctx.fill();

  ctx.restore();
}

export function createStarlightFxController(): StarlightFxController {
  const departures: DepartureBloom[] = [];
  const glints: BurstGlint[] = [];
  const motes: DustMote[] = [];
  const wisps: StarlightWisp[] = [];
  const arrivals: ArrivalHalo2D[] = [];
  const emblems: FloatingEmblem[] = [];

  const spawnDeparture = (x: number, y: number, tier: StarlightTier) => {
    departures.push({
      x,
      y,
      age: 0,
      dur: tier === 'complete' ? 0.56 : tier === 'wake' ? 0.48 : 0.38,
      tier,
      rotation: Math.random() * TAU,
    });

    const glintCount = tier === 'complete' ? 8 : tier === 'wake' ? 6 : 4;
    const palette =
      tier === 'complete'
        ? ['#FFE488', '#F9A2B8', '#FFCE68', '#FFF4C8']
        : tier === 'wake'
        ? ['#FFE082', '#FFB46E', '#FFF3C4']
        : ['#FFE599', '#F8B4C4', '#FFF5D6'];

    for (let i = 0; i < glintCount; i += 1) {
      if (glints.length >= MAX_GLINTS) glints.shift();
      const baseAng = (i / glintCount) * TAU + (Math.random() - 0.5) * 0.35;
      const spd =
        tier === 'complete'
          ? 74 + Math.random() * 58
          : tier === 'wake'
          ? 60 + Math.random() * 44
          : 44 + Math.random() * 32;
      glints.push({
        x: x + Math.cos(baseAng) * 6,
        y: y + Math.sin(baseAng) * 6,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd - (tier === 'complete' ? 14 : 6),
        age: 0,
        dur: (tier === 'complete' ? 0.48 : 0.36) + Math.random() * 0.14,
        size: (tier === 'complete' ? 7.5 : 5.6) + Math.random() * 3.4,
        rot: Math.random() * TAU,
        vRot: (Math.random() - 0.5) * 3.8,
        color: palette[i % palette.length],
        coreColor: '#FFFDF7',
      });
    }
  };

  const spawnArrivalCelebration = (
    x: number,
    y: number,
    scale: number,
    tier: StarlightTier
  ) => {
    const s = clamp(scale / 1.55, 0.72, 1.35);
    arrivals.push({
      x,
      y,
      age: 0,
      dur: tier === 'complete' ? 0.68 : tier === 'wake' ? 0.56 : 0.44,
      tier,
      scale: s,
    });

    // Crisp sparkle ring motes bursting softly around Guaiguai Bunny
    const moteCount = tier === 'complete' ? 14 : tier === 'wake' ? 10 : 6;
    for (let i = 0; i < moteCount; i += 1) {
      if (motes.length >= MAX_MOTES) motes.shift();
      const ang = (i / moteCount) * TAU + (Math.random() - 0.5) * 0.4;
      const spd = (tier === 'complete' ? 56 : 38) * s * (0.65 + Math.random() * 0.65);
      motes.push({
        x: x + Math.cos(ang) * 8 * s,
        y: y + Math.sin(ang) * 6 * s,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24 * s,
        age: 0,
        dur: 0.45 + Math.random() * 0.34,
        radius: (2.2 + Math.random() * 2.4) * s,
        color: i % 3 === 0 ? '#F9A1B8' : i % 3 === 1 ? '#FFE17D' : '#FFF8DC',
        twinklePhase: Math.random() * TAU,
      });
    }

    // Handcrafted floating storybook emblems above Guaiguai Bunny inside her 3D room
    if (tier === 'complete') {
      const specs: Array<{
        kind: FloatingEmblem['kind'];
        dx: number;
        dy: number;
        vx: number;
        vy: number;
        size: number;
        delay: number;
        top: string;
        bot: string;
        glow: string;
      }> = [
        {
          kind: 'star5',
          dx: -26,
          dy: -24,
          vx: -14,
          vy: -44,
          size: 11.5,
          delay: 0,
          top: '#FFF3B0',
          bot: '#F6B93B',
          glow: 'rgba(255, 214, 102, 0.85)',
        },
        {
          kind: 'heart',
          dx: 2,
          dy: -34,
          vx: 3,
          vy: -52,
          size: 10.5,
          delay: 0.05,
          top: '#FFB8CA',
          bot: '#F07494',
          glow: 'rgba(247, 146, 174, 0.82)',
        },
        {
          kind: 'star5',
          dx: 28,
          dy: -22,
          vx: 15,
          vy: -42,
          size: 10.2,
          delay: 0.09,
          top: '#FFF6C4',
          bot: '#F7C44A',
          glow: 'rgba(255, 220, 120, 0.82)',
        },
        {
          kind: 'star4',
          dx: -12,
          dy: -38,
          vx: -6,
          vy: -56,
          size: 8.5,
          delay: 0.12,
          top: '#FFFDF4',
          bot: '#FFE184',
          glow: 'rgba(255, 234, 150, 0.85)',
        },
        {
          kind: 'star4',
          dx: 18,
          dy: -34,
          vx: 9,
          vy: -50,
          size: 7.8,
          delay: 0.15,
          top: '#FFFDF4',
          bot: '#F9A9BE',
          glow: 'rgba(255, 186, 206, 0.82)',
        },
      ];
      for (const sp of specs) {
        if (emblems.length >= MAX_EMBLEMS) emblems.shift();
        emblems.push({
          x: x + sp.dx * s,
          y: y + sp.dy * s,
          vx: sp.vx * s,
          vy: sp.vy * s,
          swayAmp: 7.5 * s,
          swayFreq: 5.2,
          swayPhase: Math.random() * TAU,
          age: -sp.delay,
          dur: 0.96,
          size: sp.size * s,
          kind: sp.kind,
          fillTop: sp.top,
          fillBottom: sp.bot,
          glowColor: sp.glow,
          rot: (Math.random() - 0.5) * 0.32,
          vRot: (Math.random() - 0.5) * 0.9,
        });
      }
    } else if (tier === 'wake') {
      const specs = [
        { dx: -20, dy: -26, vx: -10, vy: -42, size: 10.5, kind: 'star5' as const, delay: 0 },
        { dx: 4, dy: -36, vx: 2, vy: -48, size: 9.2, kind: 'star4' as const, delay: 0.05 },
        { dx: 22, dy: -24, vx: 11, vy: -40, size: 9.0, kind: 'star5' as const, delay: 0.09 },
      ];
      for (const sp of specs) {
        if (emblems.length >= MAX_EMBLEMS) emblems.shift();
        emblems.push({
          x: x + sp.dx * s,
          y: y + sp.dy * s,
          vx: sp.vx * s,
          vy: sp.vy * s,
          swayAmp: 6 * s,
          swayFreq: 4.8,
          swayPhase: Math.random() * TAU,
          age: -sp.delay,
          dur: 0.82,
          size: sp.size * s,
          kind: sp.kind,
          fillTop: '#FFF5BE',
          fillBottom: '#F8B944',
          glowColor: 'rgba(255, 218, 118, 0.85)',
          rot: (Math.random() - 0.5) * 0.25,
          vRot: (Math.random() - 0.5) * 0.7,
        });
      }
    } else {
      // 'light': subtle, clean 2-sparkle acknowledgement right beside perked ears
      const specs = [
        { dx: 18, dy: -30, vx: 8, vy: -32, size: 8.6, delay: 0 },
        { dx: -16, dy: -26, vx: -7, vy: -28, size: 6.8, delay: 0.06 },
      ];
      for (const sp of specs) {
        if (emblems.length >= MAX_EMBLEMS) emblems.shift();
        emblems.push({
          x: x + sp.dx * s,
          y: y + sp.dy * s,
          vx: sp.vx * s,
          vy: sp.vy * s,
          swayAmp: 4.5 * s,
          swayFreq: 4.5,
          swayPhase: Math.random() * TAU,
          age: -sp.delay,
          dur: 0.64,
          size: sp.size * s,
          kind: 'star4',
          fillTop: '#FFFDF5',
          fillBottom: '#FFD974',
          glowColor: 'rgba(255, 224, 134, 0.78)',
          rot: 0,
          vRot: 1.1,
        });
      }
    }
  };

  return {
    launchCourier({ startX, startY, tier, target, onArrive }) {
      spawnDeparture(startX, startY, tier);

      if (!target) {
        return;
      }

      const dist = Math.hypot(target.x - startX, target.y - startY);
      // If somehow already super close, arrive gently right away
      if (dist < 28) {
        spawnArrivalCelebration(target.x, target.y, target.scale, tier);
        onArrive?.(tier);
        return;
      }

      const configs: Array<{
        delay: number;
        dur: number;
        liftMul: number;
        weaveAmp: number;
        weavePhase: number;
        radius: number;
        core: string;
        glow: string;
        ribbon: string;
      }> =
        tier === 'complete'
          ? [
              {
                delay: 0,
                dur: 0.42,
                liftMul: 1.0,
                weaveAmp: 12,
                weavePhase: 0,
                radius: 7.4,
                core: '#FFFDF4',
                glow: '#FFD666',
                ribbon: 'rgba(255, 214, 102, 0.92)',
              },
              {
                delay: 0.055,
                dur: 0.46,
                liftMul: 1.32,
                weaveAmp: -16,
                weavePhase: 0.9,
                radius: 5.8,
                core: '#FFF7FA',
                glow: '#F896B0',
                ribbon: 'rgba(248, 150, 176, 0.85)',
              },
              {
                delay: 0.105,
                dur: 0.48,
                liftMul: 0.72,
                weaveAmp: 14,
                weavePhase: 2.1,
                radius: 5.2,
                core: '#FFFDF6',
                glow: '#FFE494',
                ribbon: 'rgba(255, 228, 148, 0.82)',
              },
            ]
          : tier === 'wake'
          ? [
              {
                delay: 0,
                dur: 0.39,
                liftMul: 1.0,
                weaveAmp: 10,
                weavePhase: 0,
                radius: 6.8,
                core: '#FFFDF4',
                glow: '#FFD56B',
                ribbon: 'rgba(255, 213, 107, 0.90)',
              },
              {
                delay: 0.06,
                dur: 0.43,
                liftMul: 1.26,
                weaveAmp: -13,
                weavePhase: 1.1,
                radius: 5.2,
                core: '#FFF9F0',
                glow: '#F9AD7A',
                ribbon: 'rgba(249, 173, 122, 0.82)',
              },
            ]
          : [
              {
                delay: 0,
                dur: 0.34,
                liftMul: 0.95,
                weaveAmp: 8,
                weavePhase: 0.2,
                radius: 5.6,
                core: '#FFFDF5',
                glow: '#FFE084',
                ribbon: 'rgba(255, 222, 126, 0.86)',
              },
            ];

      const baseLift = clamp(dist * 0.22, 48, 138);
      for (let i = 0; i < configs.length; i += 1) {
        if (wisps.length >= MAX_WISPS) wisps.shift();
        const cfg = configs[i];
        wisps.push({
          x0: startX,
          y0: startY,
          age: -cfg.delay,
          dur: cfg.dur,
          tier,
          arcSign: -1,
          arcLift: baseLift * cfg.liftMul,
          weaveAmp: cfg.weaveAmp,
          weavePhase: cfg.weavePhase,
          headRadius: cfg.radius,
          coreColor: cfg.core,
          glowColor: cfg.glow,
          ribbonColor: cfg.ribbon,
          trail: [],
          dustAccum: 0,
          isLead: i === 0,
          arrived: false,
          onArrive: i === 0 ? onArrive : undefined,
        });
      }
    },

    emitLocalBloom(x, y, tier) {
      spawnDeparture(x, y, tier);
    },

    stepAndRender(ctx, dt, liveTarget) {
      // 1. Departure Blooms at Pressed Buttons
      for (let i = departures.length - 1; i >= 0; i -= 1) {
        const d = departures[i];
        d.age += dt;
        const u = clamp(d.age / d.dur, 0, 1);
        if (u >= 1) {
          departures.splice(i, 1);
          continue;
        }
        const isBig = d.tier === 'complete';
        const isWake = d.tier === 'wake';
        const ease = 1 - Math.pow(1 - u, 2.6);
        const fade = 1 - ss(0.28, 1, u);
        const maxR = isBig ? 54 : isWake ? 46 : 34;
        const r = lerp(10, maxR, ease);

        ctx.save();
        ctx.translate(d.x, d.y);

        // Warm soft glow wash
        const washR = r * 1.35;
        const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, washR);
        wash.addColorStop(0, isBig ? 'rgba(255, 248, 214, 0.72)' : 'rgba(255, 245, 212, 0.56)');
        wash.addColorStop(0.5, isBig ? 'rgba(255, 206, 108, 0.34)' : 'rgba(249, 186, 128, 0.24)');
        wash.addColorStop(1, 'rgba(255, 210, 130, 0)');
        ctx.globalAlpha = fade;
        ctx.fillStyle = wash;
        ctx.beginPath();
        ctx.arc(0, 0, washR, 0, TAU);
        ctx.fill();

        // Outer diffused pearl-gold ring
        ctx.strokeStyle = isBig ? '#F6B944' : '#F3AE5B';
        ctx.lineWidth = lerp(isBig ? 3.2 : 2.4, 0.7, u);
        ctx.globalAlpha = fade * 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.stroke();

        // Inner delicate counter-glow ring
        if (u < 0.72) {
          const innerU = clamp(u / 0.72, 0, 1);
          ctx.strokeStyle = '#FFF7DE';
          ctx.lineWidth = lerp(2.2, 0.5, innerU);
          ctx.globalAlpha = (1 - innerU) * 0.75;
          ctx.beginPath();
          ctx.arc(0, 0, lerp(6, maxR * 0.68, innerU), 0, TAU);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 2. Arrival 2D Shimmer Halos around Guaiguai Bunny in her 3D Room
      for (let i = arrivals.length - 1; i >= 0; i -= 1) {
        const a = arrivals[i];
        a.age += dt;
        const u = clamp(a.age / a.dur, 0, 1);
        if (u >= 1) {
          arrivals.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - u, 2.4);
        const fade = 1 - ss(0.22, 1, u);
        const isBig = a.tier === 'complete';
        const rx = lerp(14, isBig ? 64 : 44, ease) * a.scale;
        const ry = rx * 0.62;

        ctx.save();
        ctx.translate(a.x, a.y);

        // Soft warm aura flash behind bunny
        const glowR = rx * 1.15;
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, glowR);
        g.addColorStop(0, isBig ? 'rgba(255, 244, 198, 0.62)' : 'rgba(255, 244, 206, 0.42)');
        g.addColorStop(0.55, isBig ? 'rgba(255, 204, 110, 0.24)' : 'rgba(255, 214, 128, 0.15)');
        g.addColorStop(1, 'rgba(255, 214, 128, 0)');
        ctx.globalAlpha = fade;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, TAU);
        ctx.fill();

        // Delicate elliptical shimmer ring
        ctx.strokeStyle = isBig ? '#FFE082' : '#FFF0B8';
        ctx.lineWidth = lerp(2.6, 0.6, u);
        ctx.globalAlpha = fade * 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 4 * a.scale, rx, ry, 0, 0, TAU);
        ctx.stroke();

        ctx.restore();
      }

      // 3. Silky Homing Starlight Wisps (Right Button -> Live 3D Guaiguai Bunny!)
      for (let i = wisps.length - 1; i >= 0; i -= 1) {
        const w = wisps[i];
        w.age += dt;
        if (w.age < 0) continue;

        const u = clamp(w.age / w.dur, 0, 1);
        // Smooth cubic S-ease-in-out acceleration so launch feels effortless and landing feels magnetic
        const ease = u < 0.5 ? 2.2 * u * u : 1 - Math.pow(-2 * u + 2, 2.2) * 0.48;
        const t = clamp(ease, 0, 1);

        const tx = liveTarget ? liveTarget.x : w.x0 - 200;
        const ty = liveTarget ? liveTarget.y : w.y0 - 40;
        const dx = tx - w.x0;
        const dy = ty - w.y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        // Graceful overhead arc control points (lifted upward cleanly above the frosted card!)
        const c1x = lerp(w.x0, tx, 0.34);
        const c1y = Math.min(w.y0, ty) - w.arcLift;
        const c2x = lerp(w.x0, tx, 0.74);
        const c2y = Math.min(w.y0, ty) - w.arcLift * 0.72;

        const inv = 1 - t;
        const bx =
          inv * inv * inv * w.x0 +
          3 * inv * inv * t * c1x +
          3 * inv * t * t * c2x +
          t * t * t * tx;
        const by =
          inv * inv * inv * w.y0 +
          3 * inv * inv * t * c1y +
          3 * inv * t * t * c2y +
          t * t * t * ty;

        // Delicate braided wave perpendicular to arc, smoothly vanishing at both endpoints
        const env = Math.sin(t * Math.PI);
        const wave = Math.sin(t * Math.PI * 2.2 + w.weavePhase) * w.weaveAmp * env;
        const px = bx + nx * wave;
        const py = by + ny * wave;

        w.trail.push({ x: px, y: py });
        const maxTrail = w.tier === 'complete' ? 18 : 14;
        while (w.trail.length > maxTrail) w.trail.shift();

        // Shed shimmering golden bokeh dust along the ribbon wake
        w.dustAccum += dt;
        const dustInterval = w.tier === 'complete' ? 0.022 : 0.036;
        if (w.dustAccum >= dustInterval && u < 0.92) {
          w.dustAccum = 0;
          if (motes.length >= MAX_MOTES) motes.shift();
          motes.push({
            x: px + (Math.random() - 0.5) * 6,
            y: py + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 18,
            vy: -14 - Math.random() * 18,
            age: 0,
            dur: 0.42 + Math.random() * 0.28,
            radius: 1.5 + Math.random() * 2.1,
            color: Math.random() < 0.35 ? '#F9A6BC' : '#FFE38A',
            twinklePhase: Math.random() * TAU,
          });
        }

        // Render silky glowing tapered ribbon trail
        if (w.trail.length >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let k = 1; k < w.trail.length; k += 1) {
            const frac = k / (w.trail.length - 1);
            const p0 = w.trail[k - 1];
            const p1 = w.trail[k];
            // Soft outer luminous ribbon glow
            ctx.strokeStyle = w.glowColor;
            ctx.globalAlpha = frac * frac * 0.34;
            ctx.lineWidth = w.headRadius * (0.4 + frac * 1.45);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            // Crisp warm pearl ribbon core
            ctx.strokeStyle = w.coreColor;
            ctx.globalAlpha = frac * frac * 0.78;
            ctx.lineWidth = w.headRadius * (0.14 + frac * 0.56);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Render luminous wisp head (soft bokeh halo + warm core + rotating 4-point glint)
        const headAlpha = u < 0.08 ? u / 0.08 : 1;
        ctx.save();
        const glowR = w.headRadius * 3.1;
        const hg = ctx.createRadialGradient(px, py, 0, px, py, glowR);
        hg.addColorStop(0, w.coreColor);
        hg.addColorStop(0.32, w.glowColor);
        hg.addColorStop(1, 'rgba(255, 220, 128, 0)');
        ctx.globalAlpha = headAlpha * 0.85;
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(px, py, glowR, 0, TAU);
        ctx.fill();
        ctx.restore();

        drawConcaveDiamondStar(
          ctx,
          px,
          py,
          w.headRadius * 1.65,
          w.age * 5.4 + w.weavePhase,
          w.glowColor,
          w.coreColor,
          headAlpha * 0.96
        );

        if (u >= 1) {
          if (!w.arrived) {
            w.arrived = true;
            if (w.isLead) {
              spawnArrivalCelebration(
                tx,
                ty,
                liveTarget ? liveTarget.scale : 1.5,
                w.tier
              );
              w.onArrive?.(w.tier);
            }
          }
          wisps.splice(i, 1);
        }
      }

      // 4. Shimmering Bokeh Fairy-Dust Motes
      for (let i = motes.length - 1; i >= 0; i -= 1) {
        const m = motes[i];
        m.age += dt;
        const u = clamp(m.age / m.dur, 0, 1);
        if (u >= 1) {
          motes.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-dt * 2.8);
        m.vx *= drag;
        m.vy = m.vy * drag - 6 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        const twinkle = 0.65 + 0.35 * Math.sin(m.age * 16 + m.twinklePhase);
        const alpha = (1 - ss(0.25, 1, u)) * twinkle * 0.9;
        const r = m.radius * (1 - u * 0.35);

        ctx.save();
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r * 2.3);
        g.addColorStop(0, '#FFFDF7');
        g.addColorStop(0.45, m.color);
        g.addColorStop(1, 'rgba(255, 228, 150, 0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r * 2.3, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 5. Departure Concave 4-Point Diamond Glints
      for (let i = glints.length - 1; i >= 0; i -= 1) {
        const g = glints[i];
        g.age += dt;
        const u = clamp(g.age / g.dur, 0, 1);
        if (u >= 1) {
          glints.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-dt * 4.8);
        g.vx *= drag;
        g.vy = g.vy * drag - 10 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.rot += g.vRot * dt;

        const pop = u < 0.18 ? ss(0, 0.18, u) : 1 - ss(0.42, 1, u);
        drawConcaveDiamondStar(
          ctx,
          g.x,
          g.y,
          g.size * (0.65 + 0.45 * Math.sin(u * Math.PI)),
          g.rot,
          g.color,
          g.coreColor,
          pop * 0.95
        );
      }

      // 6. Handcrafted Floating Plush Stars & Blush Hearts above Guaiguai Bunny
      for (let i = emblems.length - 1; i >= 0; i -= 1) {
        const e = emblems[i];
        e.age += dt;
        if (e.age < 0) continue;
        const u = clamp(e.age / e.dur, 0, 1);
        if (u >= 1) {
          emblems.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-dt * 2.2);
        e.vx *= drag;
        e.vy *= drag;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rot += e.vRot * dt;

        const swayX = Math.sin(e.age * e.swayFreq + e.swayPhase) * e.swayAmp * u;
        const enter = ss(0, 0.16, u);
        const exit = 1 - ss(0.58, 1, u);
        const alpha = enter * exit;
        const popScale = enter < 1 ? lerp(0.35, 1.12, enter) : lerp(1.12, 0.92, ss(0.16, 1, u));
        const r = e.size * popScale;

        if (e.kind === 'heart') {
          drawPlushHeart(
            ctx,
            e.x + swayX,
            e.y,
            r,
            e.rot,
            e.fillTop,
            e.fillBottom,
            e.glowColor,
            alpha
          );
        } else if (e.kind === 'star5') {
          drawPlushStar(
            ctx,
            e.x + swayX,
            e.y,
            r,
            e.rot,
            e.fillTop,
            e.fillBottom,
            e.glowColor,
            alpha
          );
        } else {
          drawConcaveDiamondStar(
            ctx,
            e.x + swayX,
            e.y,
            r * 1.15,
            e.rot,
            e.fillBottom,
            e.fillTop,
            alpha
          );
        }
      }
    },

    clear() {
      departures.length = 0;
      glints.length = 0;
      motes.length = 0;
      wisps.length = 0;
      arrivals.length = 0;
      emblems.length = 0;
    },
  };
}
