import {
  bump,
  clamp,
  clonePose,
  DEG,
  frac,
  lerp,
  lerpPose,
  overPose,
  restPose,
  ss,
  TAU,
  win,
} from './rigEngine';
import type { BaseClipId, BunnyFoodKind, HeldFoodSpec, MorningActionId, Pose } from './types';

const S = (t: number) => Math.sin(t * TAU);
const C = (t: number) => Math.cos(t * TAU);

function keyframeSeq(keys: Array<[number, Pose]>): (t: number) => Pose {
  const n = keys.length;
  const ts = keys.map((k) => k[0]);
  const groups = Object.keys(keys[0][1]) as Array<keyof Pose>;
  const splines: Record<string, Record<string, { vals: number[]; mIn: number[]; mOut: number[] }>> = {};

  for (const g of groups) {
    const sample = keys[0][1][g];
    if (!sample || typeof sample !== 'object') continue;
    splines[String(g)] = {};
    for (const prop of Object.keys(sample)) {
      const vals = keys.map((k) => ((k[1][g] as Record<string, number>)[prop] ?? 0) as number);
      const slopes: number[] = [];
      const mIn = new Array<number>(n).fill(0);
      const mOut = new Array<number>(n).fill(0);
      for (let i = 0; i < n - 1; i += 1) {
        slopes.push((vals[i + 1] - vals[i]) / (ts[i + 1] - ts[i]));
      }
      for (let i = 1; i < n - 1; i += 1) {
        if (slopes[i - 1] * slopes[i] > 0) {
          const d0 = ts[i] - ts[i - 1];
          const d1 = ts[i + 1] - ts[i];
          mIn[i] = mOut[i] =
            (3 * (d0 + d1)) / ((2 * d1 + d0) / slopes[i - 1] + (d1 + 2 * d0) / slopes[i]);
        }
      }
      splines[String(g)][prop] = { vals, mIn, mOut };
    }
  }

  return (t: number) => {
    let i = 0;
    while (i < n - 2 && t >= ts[i + 1]) i += 1;
    const dt = ts[i + 1] - ts[i];
    const u = clamp((t - ts[i]) / dt, 0, 1);
    const u2 = u * u;
    const u3 = u2 * u;
    const out = restPose();
    for (const g of Object.keys(splines) as Array<keyof Pose>) {
      const dst = out[g] as Record<string, number>;
      for (const prop of Object.keys(splines[String(g)])) {
        const sp = splines[String(g)][prop];
        dst[prop] =
          (2 * u3 - 3 * u2 + 1) * sp.vals[i] +
          (u3 - 2 * u2 + u) * dt * sp.mOut[i] +
          (3 * u2 - 2 * u3) * sp.vals[i + 1] +
          (u3 - u2) * dt * sp.mIn[i + 1];
      }
    }
    return out;
  };
}

export const baseQuad = overPose(restPose(), {
  pelvis: { y: 28, z: -16.5 },
  chest: { y: 29.5, z: 14 },
  head: { y: 53, z: 23 },
});

export const sitBase = overPose(restPose(), {
  pelvis: { y: 16, z: -6 },
  chest: { y: 35, z: 3.5 },
  head: { y: 64.5, z: 12, yaw: 0.42, roll: 0.03, pitch: -0.04 },
  legFL: { x: 7.5, z: 18 },
  legFR: { x: -7.5, z: 18 },
  legBL: { x: 16, z: 8 },
  legBR: { x: -16, z: 8 },
});

function stepArc(phase: number, duty: number, stride: number, liftH: number) {
  const p = frac(phase);
  const half = (stride * duty) / 2;
  if (p < duty) return { z: half - stride * p, y: 0, curl: 0 };
  const rest = 1 - duty;
  const u = (p - duty) / rest;
  const slope = -stride * rest;
  const u2 = u * u;
  const u3 = u2 * u;
  return {
    z:
      (2 * u3 - 3 * u2 + 1) * -half +
      (u3 - 2 * u2 + u) * slope +
      (3 * u2 - 2 * u3) * half +
      (u3 - u2) * slope,
    y: liftH * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 1.25),
    curl: Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 2),
  };
}

export function sleepShape(p: Pose): Pose {
  Object.assign(p.pelvis, { x: 1, y: 20, z: -11 });
  Object.assign(p.chest, { x: 0, y: 14.5, z: 7 });
  Object.assign(p.head, { x: 1, y: 26, z: 17, yaw: 14 * DEG, pitch: 7 * DEG, roll: 4 * DEG });
  Object.assign(p.legFL, { x: 7, y: 0, z: 14, curl: 0.4 });
  Object.assign(p.legFR, { x: -6, y: 0, z: 15, curl: 0.4 });
  Object.assign(p.legBL, { x: 11, y: 0, z: -1, curl: 0 });
  Object.assign(p.legBR, { x: -11, y: 0, z: -1, curl: 0 });
  Object.assign(p.earL, { pitch: 1.42, splay: -0.1 });
  Object.assign(p.earR, { pitch: 1.42, splay: -0.1 });
  p.tail.wave = 0.45;
  return p;
}

const binkySeq = (() => {
  const A = clonePose(baseQuad);
  const crouch = overPose(A, { pelvis: { y: 19 }, chest: { y: 20 }, head: { y: 41, pitch: 5 * DEG } });
  const leap = overPose(A, {
    pelvis: { y: 31, z: -19 },
    chest: { y: 33, z: 17 },
    head: { y: 58, z: 26, pitch: -10 * DEG },
    legFL: { y: 7, z: 24, curl: 0.5 },
    legFR: { y: 7, z: 24, curl: 0.5 },
    legBL: { y: 3, z: -27 },
    legBR: { y: 3, z: -27 },
  });
  const landSit = overPose(sitBase, {
    head: { x: 0, yaw: 0.1, roll: 0 },
    legBL: { x: 11, z: -10 },
    legBR: { x: -11, z: -10 },
    legFL: { x: 8.6, z: 17 },
    legFR: { x: -8.6, z: 17 },
    pelvis: { y: 17, z: -11 },
  });
  return keyframeSeq([
    [0, A],
    [0.09, crouch],
    [0.2, leap],
    [0.36, crouch],
    [0.42, crouch],
    [0.53, leap],
    [0.69, crouch],
    [0.77, landSit],
    [0.88, landSit],
    [1, A],
  ]);
})();

const bothPawsSeq = (() => {
  const mk = (bodyPatch: Parameters<typeof overPose>[1], paw: Pose['legFL']) =>
    overPose(baseQuad, { ...bodyPatch, legFL: paw, legFR: { ...paw, x: -paw.x } });
  const prep = mk(
    {
      pelvis: { y: 22, z: -15 },
      chest: { y: 25, z: 9 },
      head: { x: 0, y: 46, z: 19, pitch: 6 * DEG },
      earL: { pitch: 8 * DEG },
      earR: { pitch: 8 * DEG },
    },
    { x: 11, y: 4, z: 19, curl: 0.5 }
  );
  const high = mk(
    {
      pelvis: { x: 0, y: 21, z: -13 },
      chest: { x: 0, y: 43, z: 0 },
      head: { x: 0, y: 65, z: 6, yaw: 0, pitch: -4 * DEG, roll: 0 },
      earL: { pitch: 10 * DEG, splay: 8 * DEG },
      earR: { pitch: 10 * DEG, splay: 8 * DEG },
      eyes: { open: 1.12 },
    },
    { x: 34, y: 56, z: 9, curl: 0.1 }
  );
  const hit = mk(
    {
      pelvis: { x: 0, y: 28, z: -11 },
      chest: { x: 0, y: 19.5, z: 18 },
      head: { x: 0, y: 37, z: 26, yaw: 0, pitch: 16 * DEG, roll: 0 },
      earL: { pitch: 28 * DEG, splay: 10 * DEG },
      earR: { pitch: 28 * DEG, splay: 10 * DEG },
    },
    { x: 7.5, y: 0, z: 32, curl: 0 }
  );
  const hold = overPose(hit, { chest: { y: 18.6 }, head: { y: 35.5 } });
  const rec = mk(
    { chest: { y: 28, z: 14.5 }, head: { x: 0, y: 50, z: 23.5, pitch: 4 * DEG } },
    { x: 9.5, y: 6, z: 25, curl: 0.5 }
  );
  return keyframeSeq([
    [0, baseQuad],
    [0.08, prep],
    [0.28, high],
    [0.48, hit],
    [0.57, hold],
    [0.78, rec],
    [1, baseQuad],
  ]);
})();

function singlePawPose(t: number, side: 1 | -1): Pose {
  const p = clonePose(baseQuad);
  const raise = win(t, 0.04, 0.46, 0.12);
  const strike = ss(0.32, 0.46, t) * (1 - ss(0.58, 0.85, t));
  p.chest.y += 5 * raise - 3 * strike;
  p.head.y += 5 * raise - 3 * strike;
  p.head.roll += side * 8 * DEG * raise;
  p.head.yaw += side * 10 * DEG * raise;
  const paw = side > 0 ? p.legFL : p.legFR;
  if (t < 0.46) {
    const u = ss(0.05, 0.34, t);
    paw.x = side * lerp(10, 22, u);
    paw.y = lerp(0, 32, Math.sin(clamp(t / 0.46, 0, 1) * Math.PI * 0.82));
    paw.z = lerp(17, 26, u);
    paw.curl = 0.6 * u;
  } else {
    const rec = ss(0.56, 0.92, t);
    paw.x = side * lerp(7.5, 10, rec);
    paw.y = 0;
    paw.z = lerp(33, 17, rec);
  }
  const earB = 0.35 * bump(t, 0.3, 0.14) - 0.3 * bump(t, 0.47, 0.1);
  p.earL.pitch += earB;
  p.earR.pitch += earB;
  p.tail.wave = 0.9 * earB;
  if (t >= 0.45) {
    const imp = Math.pow(clamp(1 - (t - 0.45) / 0.36, 0, 1), 1.4);
    if (side > 0) p.fx.impactL = imp;
    else p.fx.impactR = imp;
  }
  return p;
}

const spinFallSeq = (() => {
  const wide = overPose(baseQuad, {
    legFL: { x: 14, z: 19 },
    legFR: { x: -14, z: 19 },
    legBL: { x: 14, z: -19 },
    legBR: { x: -14, z: -19 },
  });
  const p1 = overPose(baseQuad, {
    root: { yaw: -26 * DEG },
    chest: { y: 22 },
    pelvis: { y: 21 },
    head: { y: 42, yaw: -14 * DEG },
  });
  const p2 = overPose(wide, {
    chest: { y: 26 },
    pelvis: { y: 24 },
    head: { y: 48 },
    earL: { pitch: 8 * DEG, splay: 14 * DEG },
    earR: { pitch: 8 * DEG, splay: 14 * DEG },
  });
  const p3 = overPose(wide, {
    root: { roll: -14 * DEG },
    chest: { x: 5, y: 24 },
    head: { x: 10, y: 44, roll: -18 * DEG },
    legFR: { y: 9, x: -14, z: 21 },
  });
  const p4 = overPose(wide, {
    root: { roll: 95 * DEG, yaw: -45 * DEG, pivotY: 20 },
    chest: { y: 25, z: 11 },
    pelvis: { y: 25 },
    head: { x: 0, y: 40, z: 25, pitch: 22 * DEG },
    legFL: { x: 14, y: -4, z: 16 },
    legFR: { x: -10, y: -6, z: 18 },
    legBL: { x: 14, y: -4, z: -16 },
    legBR: { x: -10, y: -6, z: -18 },
  });
  const onBack = overPose(p4, {
    root: { roll: 164 * DEG, yaw: -62 * DEG, pivotY: 21, y: 4 },
    head: { x: 0, y: 38, z: 24, yaw: -18 * DEG, pitch: 24 * DEG },
    legFL: { x: 16, y: 2, z: 15, curl: 0.4 },
    legFR: { x: -16, y: 4, z: 14, curl: 0.4 },
    legBL: { x: 17, y: 2, z: -16, curl: 0.3 },
    legBR: { x: -15, y: 4, z: -16, curl: 0.3 },
    earL: { pitch: 0.35, splay: 0.45 },
    earR: { pitch: 0.35, splay: 0.45 },
  });
  const getUp = overPose(baseQuad, {
    root: { roll: 30 * DEG, yaw: -14 * DEG, y: 2 },
    chest: { y: 19 },
    pelvis: { y: 18 },
    head: { x: 4, y: 38, z: 21, pitch: 12 * DEG, roll: -14 * DEG },
  });
  return keyframeSeq([
    [0, baseQuad],
    [0.06, p1],
    [0.15, p2],
    [0.36, p2],
    [0.46, p3],
    [0.56, p4],
    [0.63, onBack],
    [0.82, onBack],
    [0.89, getUp],
    [1, baseQuad],
  ]);
})();

function overlayThump(pose: Pose, env: number, t: number): Pose {
  const thump = bump(t, 0.22, 0.1) + bump(t, 0.52, 0.1);
  pose.pelvis.y += -2 * env + 7 * thump;
  pose.pelvis.roll += 0.14 * thump;
  pose.chest.y += 2.5 * env;
  pose.head.y += 3.5 * env;
  pose.head.pitch -= 6 * DEG * env;
  pose.legBL.y += 18 * thump;
  pose.legBL.z -= 4 * thump;
  pose.legBL.x += 2.5 * thump;
  pose.earL.pitch = lerp(pose.earL.pitch, 0.06 + 0.16 * thump, env);
  pose.earR.pitch = lerp(pose.earR.pitch, 0.06 + 0.16 * thump, env);
  pose.eyes.open = Math.max(pose.eyes.open, lerp(pose.eyes.open, 1.12, env));
  pose.fx.meow = Math.max(pose.fx.meow || 0, env);
  return pose;
}

export interface BaseClipDef {
  id: BaseClipId;
  label: string;
  duration: number;
  loop: boolean;
  stride?: number;
  pose: (t: number) => Pose;
}

export const ALL_BASE_CLIP_IDS: readonly BaseClipId[] = [
  'idle',
  'walk',
  'run',
  'sit',
  'loading',
  'lieDown',
  'sleep',
  'wake',
  'pawLeft',
  'pawRight',
  'pawBoth',
  'spinFall',
  'purr360',
  'stretch',
  'meow',
  'roll',
] as const;

export const BASE_CLIPS: Record<BaseClipId, BaseClipDef> = {
  idle: {
    id: 'idle',
    label: '自然待机',
    duration: 4.0,
    loop: true,
    pose(t) {
      const p = clonePose(baseQuad);
      const br = 0.5 - 0.5 * C(2 * t);
      p.chest.y += 0.9 * br;
      p.pelvis.y += 0.5 * br;
      p.head.y += 1.4 * (0.5 - 0.5 * C(2 * t - 0.08));
      p.head.yaw += 6 * DEG * bump(t, 0.62, 0.2);
      p.head.roll += 4 * DEG * bump(t, 0.62, 0.22);
      p.eyes.open = 1 - bump(t, 0.3, 0.035);
      const ew = win(t, 0.66, 0.92, 0.06);
      p.earR.splay += 0.32 * ew;
      p.earR.pitch += 0.22 * ew;
      p.earL.pitch += 0.04 * (1 - C(t));
      p.earR.pitch += 0.04 * (1 - C(t));
      p.tail.phase = TAU * 14 * t;
      return p;
    },
  },
  walk: {
    id: 'walk',
    label: '蹦跳走路',
    duration: 0.72,
    loop: true,
    stride: 42,
    pose(t) {
      const p = clonePose(baseQuad);
      const phases: Record<'legBL' | 'legBR' | 'legFL' | 'legFR', [number, number]> = {
        legBL: [0, 0.44],
        legBR: [0.02, 0.44],
        legFL: [0.52, 0.4],
        legFR: [0.6, 0.4],
      };
      for (const k of ['legBL', 'legBR', 'legFL', 'legFR'] as const) {
        const g = stepArc(t - phases[k][0], phases[k][1], 42, k[3] === 'F' ? 9 : 10);
        p[k].x = (k[4] === 'L' ? 1 : -1) * 8.6;
        p[k].z = (k[3] === 'F' ? 17 : -17) + g.z;
        p[k].y = g.y;
        p[k].curl = 0.6 * g.curl;
      }
      const b = C(t - 0.46);
      Object.assign(p.pelvis, { x: 0, y: 27.5 + 5.5 * C(t - 0.72), z: -15.5 - 3 * b, roll: 0 });
      Object.assign(p.chest, { x: 0, y: 28.5 + 5.0 * C(t - 0.28), z: 13.5 + 3 * b, roll: 0 });
      Object.assign(p.head, {
        x: 0,
        y: 53.0 + 5.5 * C(t - 0.33),
        z: 24.0 + 3 * b,
        pitch: (3 - 7 * C(t - 0.24)) * DEG,
      });
      p.earL.pitch = p.earR.pitch = 0.3 + 0.26 * C(t - 0.4);
      p.earL.splay = p.earR.splay = -0.16;
      p.tail.wave = 0.15 + 0.4 * C(t - 0.52);
      p.tail.phase = TAU * 2 * t;
      p.shadow.scale = 1 - 0.05 * (0.5 + 0.5 * b);
      return p;
    },
  },
  run: {
    id: 'run',
    label: '撒欢快跑',
    duration: 0.44,
    loop: true,
    stride: 86,
    pose(t) {
      const p = clonePose(baseQuad);
      const phases: Record<'legBL' | 'legBR' | 'legFL' | 'legFR', number> = {
        legBL: 0,
        legBR: 0.07,
        legFR: 0.43,
        legFL: 0.51,
      };
      for (const k of ['legBL', 'legBR', 'legFL', 'legFR'] as const) {
        const isF = k[3] === 'F';
        const g = stepArc(t - phases[k], 0.28, 86, isF ? 13 : 12);
        p[k].x = (k[4] === 'L' ? 1 : -1) * (isF ? 7.5 : 9);
        p[k].z = (isF ? 22 : -16) + g.z;
        p[k].y = g.y;
        p[k].curl = 0.9 * g.curl;
      }
      const o = C(t - 0.36);
      const air = 0.5 + 0.5 * C(2 * t - 0.74);
      p.pelvis.y = 25 + 5 * air + 6 * C(t - 0.74);
      p.chest.y = 26 + 5 * air + 6 * C(t - 0.22);
      p.pelvis.z = -16 - 5 * o;
      p.chest.z = 14 + 6 * o;
      p.head.y = 47 + 5 * air + 6 * C(t - 0.27);
      p.head.z = 27 + 5 * o;
      p.head.pitch = (5 - 9 * C(t - 0.2)) * DEG;
      p.earL.pitch = p.earR.pitch = 0.95 + 0.25 * C(t - 0.36);
      p.earL.splay = p.earR.splay = 0.02;
      p.tail.wave = 0.25 + 0.35 * C(t - 0.5);
      p.shadow.scale = 1 - 0.1 * air;
      return p;
    },
  },
  sit: {
    id: 'sit',
    label: '乖巧端坐',
    duration: 4.0,
    loop: true,
    pose(t) {
      const p = clonePose(sitBase);
      const br = 0.5 - 0.5 * C(2 * t);
      p.chest.y += 0.9 * br;
      p.head.y += 1.3 * (0.5 - 0.5 * C(2 * t - 0.08));
      p.head.roll += 3 * DEG * S(t);
      p.eyes.open = 1 - bump(t, 0.4, 0.035);
      const eL = win(t, 0.14, 0.36, 0.05);
      const eR = win(t, 0.58, 0.86, 0.05);
      p.earL.splay += 0.45 * eL;
      p.earL.pitch += 0.25 * eL;
      p.earR.splay += 0.45 * eR;
      p.earR.pitch += 0.3 * eR;
      p.head.yaw += 5 * DEG * (eL - eR);
      p.tail.phase = TAU * 14 * t;
      return p;
    },
  },
  loading: {
    id: 'loading',
    label: '思考加载',
    duration: 3.2,
    loop: true,
    pose(t) {
      const p = clonePose(sitBase);
      const s1 = win(t, 0.12, 0.46, 0.09);
      const s2 = win(t, 0.58, 0.92, 0.09);
      p.head.roll += 9 * DEG * s1 - 8 * DEG * s2;
      p.head.x += 1.6 * s1 - 1.4 * s2;
      for (const side of [1, -1]) {
        const ear = side > 0 ? p.earL : p.earR;
        const ph = 2 * t + (side > 0 ? 0 : 0.5);
        ear.pitch += 0.38 - 0.38 * C(ph);
        ear.splay += 0.1 - 0.1 * C(ph - 0.08);
      }
      p.eyes.open = 1 - bump(t, 0.53, 0.03);
      p.spinner.alpha = 1;
      p.spinner.phase = frac(0.75 + 4 * t);
      p.tail.phase = TAU * 12 * t;
      return p;
    },
  },
  lieDown: {
    id: 'lieDown',
    label: '趴下休息',
    duration: 2.0,
    loop: false,
    pose(t) {
      const a = BASE_CLIPS.idle.pose(0);
      const b = BASE_CLIPS.sit.pose(0);
      const c = sleepShape(restPose());
      const wSit = ss(0.05, 0.3, t) * (1 - ss(0.42, 0.68, t));
      const wSlp = ss(0.46, 0.9, t);
      let p = lerpPose(a, b, wSit);
      p = lerpPose(p, c, wSlp);
      p.eyes.open = 1 - ss(0.55, 0.9, t);
      return p;
    },
  },
  sleep: {
    id: 'sleep',
    label: '团身熟睡',
    duration: 3.6,
    loop: true,
    pose(t) {
      const p = sleepShape(restPose());
      const br = 0.5 - 0.5 * C(t);
      const tw = bump(t, 0.72, 0.03) + 0.6 * bump(t, 0.79, 0.03);
      p.pelvis.y += 2 * br;
      p.chest.y += 2 * br;
      p.head.y += 1.6 * (0.5 - 0.5 * C(t - 0.08));
      p.earL.pitch -= 0.25 * tw;
      p.eyes.open = 0;
      p.fx.zzz = 1;
      p.fx.phase = t;
      return p;
    },
  },
  wake: {
    id: 'wake',
    label: '睡醒伸展',
    duration: 2.6,
    loop: false,
    pose(t) {
      const slp = sleepShape(restPose());
      const str = BASE_CLIPS.stretch.pose(clamp((t - 0.25) / 0.5, 0, 1));
      const idl = BASE_CLIPS.idle.pose(0);
      const wStr = win(t, 0.22, 0.82, 0.16);
      const wWake = ss(0.08, 0.42, t);
      const p = lerpPose(slp, lerpPose(idl, str, wStr), wWake);
      p.eyes.open = ss(0.25, 0.55, t) * (1 - 0.85 * wStr);
      p.eyes.happy = wStr;
      p.earL.pitch += 0.5 * win(t, 0.38, 0.7, 0.1);
      p.earR.pitch += 0.5 * win(t, 0.38, 0.7, 0.1);
      return p;
    },
  },
  pawLeft: {
    id: 'pawLeft',
    label: '左爪拍拍',
    duration: 0.44,
    loop: false,
    pose: (t) => singlePawPose(t, 1),
  },
  pawRight: {
    id: 'pawRight',
    label: '右爪挥拍',
    duration: 0.44,
    loop: false,
    pose: (t) => singlePawPose(t, -1),
  },
  pawBoth: {
    id: 'pawBoth',
    label: '双爪欢呼',
    duration: 0.54,
    loop: false,
    pose(t) {
      const p = bothPawsSeq(t);
      const earB = 0.35 * bump(t, 0.3, 0.14) - 0.3 * bump(t, 0.47, 0.1);
      p.earL.pitch += earB;
      p.earR.pitch += earB;
      p.tail.wave = 0.9 * earB;
      if (t >= 0.48) {
        p.fx.impactL = p.fx.impactR = Math.pow(clamp(1 - (t - 0.48) / 0.36, 0, 1), 1.4);
      }
      return p;
    },
  },
  stretch: {
    id: 'stretch',
    label: '趴低伸懒腰',
    duration: 2.8,
    loop: true,
    pose(t) {
      const br = 0.5 - 0.5 * C(2 * t);
      const sw = 0.5 - 0.5 * C(t);
      const p = overPose(baseQuad, {
        pelvis: { x: 0, y: 29, z: -20 - 1.5 * sw },
        chest: { x: 0, y: 15.5 + 0.6 * br, z: 11 - sw },
        head: { x: 0, y: 31 + 0.8 * br, z: 21 - sw, yaw: 0, roll: 3 * DEG * S(t), pitch: 4 * DEG },
        legFL: { x: 6.5, y: 0, z: 32, curl: 0 },
        legFR: { x: -6.5, y: 0, z: 32, curl: 0 },
        legBL: { x: 10, y: 0, z: -22 },
        legBR: { x: -10, y: 0, z: -22 },
        earL: { pitch: 1.05 + 0.05 * S(t), splay: 8 * DEG },
        earR: { pitch: 1.05 + 0.05 * S(t), splay: 8 * DEG },
      });
      p.eyes.open = 1 - bump(t, 0.5, 0.06);
      p.tail.wave = 0.15;
      p.tail.phase = TAU * 10 * t;
      return p;
    },
  },
  roll: {
    id: 'roll',
    label: '团球打滚',
    duration: 0.64,
    loop: true,
    pose(t) {
      return overPose(restPose(), {
        root: { pivotY: 21, pitch: TAU * t, y: 0 },
        pelvis: { y: 23.5, z: -4 },
        chest: { y: 25.5, z: 3 },
        head: { y: 24, z: 5, pitch: 22 * DEG },
        earL: { pitch: 1.95, splay: -0.05 },
        earR: { pitch: 1.95, splay: -0.05 },
        legFL: { x: 7, y: 9, z: 10, curl: 1 },
        legFR: { x: -7, y: 9, z: 10, curl: 1 },
        legBL: { x: 9, y: 8, z: 0, curl: 1 },
        legBR: { x: -9, y: 8, z: 0, curl: 1 },
        tail: { wave: 1.3, ground: 0 },
      });
    },
  },
  meow: {
    id: 'meow',
    label: '跺脚发声',
    duration: 1.15,
    loop: false,
    pose(t) {
      const p = clonePose(baseQuad);
      const env = ss(0.03, 0.17, t) * (1 - ss(0.72, 0.95, t));
      overlayThump(p, env, t);
      p.tail.phase = TAU * 4 * t;
      return p;
    },
  },
  purr360: {
    id: 'purr360',
    label: '开心凌空转',
    duration: 2.6,
    loop: false,
    pose(t) {
      const p = binkySeq(t);
      let air = 0;
      let spin = 0;
      let bank = 0;
      for (const t0 of [0.12, 0.45]) {
        const u = clamp((t - t0) / 0.23, 0, 1);
        air += 4 * u * (1 - u);
        spin += Math.PI * ss(0, 1, u);
        if (u > 0 && u < 1) bank += (t0 < 0.3 ? 1 : -1) * Math.sin(TAU * u) * Math.sin(Math.PI * u);
      }
      p.root.yaw = spin;
      p.root.y = 27 * air;
      p.shadow.scale = 1 - 0.3 * air;
      p.shadow.alpha = 1 - 0.45 * air;
      p.pelvis.roll = 0.5 * bank;
      p.chest.roll = -0.3 * bank;
      p.root.roll = 0.26 * bank;
      p.head.roll += 0.35 * bank;
      p.legBL.x += 7 * bank;
      p.legBR.x += 7 * bank;
      const earKick = (tt: number) => {
        let v = 0;
        for (const t0 of [0.12, 0.45]) {
          v +=
            0.55 * bump(tt, t0 + 0.05, 0.07) -
            0.35 * bump(tt, t0 + 0.18, 0.07) +
            0.45 * bump(tt, t0 + 0.27, 0.05);
        }
        return v;
      };
      const ek = earKick(t) + 0.12 * win(t, 0.74, 0.95, 0.06);
      p.earL.pitch += ek;
      p.earR.pitch += ek;
      p.earL.splay += 0.25 * air;
      p.earR.splay += 0.25 * air;
      p.tail.wave = 1.2 * earKick(t - 0.02) * win(t, 0.02, 0.98, 0.04);
      p.eyes.happy = ss(0.09, 0.14, t) * (1 - ss(0.9, 0.95, t));
      p.fx.purr = win(t, 0.08, 0.94, 0.1);
      p.fx.hearts = win(t, 0.16, 0.96, 0.1);
      p.fx.phase = frac(t * 2);
      return p;
    },
  },
  spinFall: {
    id: 'spinFall',
    label: '转晕摔倒',
    duration: 3.6,
    loop: false,
    pose(t) {
      const p = spinFallSeq(t);
      const uSpin = clamp((t - 0.05) / 0.37, 0, 1);
      p.root.yaw += 3 * TAU * (1 - Math.pow(1 - uSpin, 2.2));
      const wBack = win(t, 0.62, 0.85, 0.05);
      const wig = Math.sin(((t - 0.62) / 0.11) * TAU);
      p.legFL.z += 3.5 * wBack * wig;
      p.legBR.z -= 3.5 * wBack * wig;
      p.head.roll += 8 * DEG * wBack * wig;
      const wSpin = win(t, 0.07, 0.46, 0.08);
      p.earL.splay += 0.85 * wSpin;
      p.earR.splay += 0.85 * wSpin;
      p.earL.pitch += 0.4 * wSpin;
      p.earR.pitch += 0.4 * wSpin;
      p.eyes.dizzy = ss(0.12, 0.2, t) * (1 - ss(0.88, 0.91, t));
      p.eyes.phase = t * 3 * TAU;
      p.fx.stars = ss(0.52, 0.6, t) * (1 - ss(0.85, 0.9, t));
      p.fx.phase = frac(t * 3);
      return p;
    },
  },
};

export interface MorningActionDef {
  id: MorningActionId;
  task: 'wakeup' | 'dress' | 'wash' | 'toilet' | 'breakfast' | 'shoes';
  title: string;
  duration: number;
  baseYaw: number;
  putOnVestAtT?: number;
  putOnHatAtT?: number;
  isBusCinema?: boolean;
  pose: (t: number, alreadyOn?: boolean) => Pose;
  heldFood?: (t: number, foodKind: BunnyFoodKind) => HeldFoodSpec | null;
}

export const ALL_MORNING_ACTION_IDS: readonly MorningActionId[] = [
  'wakeup_0',
  'wakeup_1',
  'dress_0',
  'dress_1',
  'dress_2',
  'wash_0',
  'wash_1',
  'toilet_0',
  'toilet_1',
  'breakfast_0',
  'breakfast_1',
  'breakfast_2',
  'shoes_0',
  'shoes_1',
  'shoes_2',
] as const;

export const MORNING_ACTIONS: Record<MorningActionId, MorningActionDef> = {
  // 1. 起床
  wakeup_0: {
    id: 'wakeup_0',
    task: 'wakeup',
    title: '起床 · 睡醒伸大懒腰',
    duration: 3.8,
    baseYaw: -0.52,
    pose(t) {
      const slp = sleepShape(restPose());
      const bow = overPose(baseQuad, {
        pelvis: { x: 0, y: 30.5, z: -20.5 },
        chest: { x: 0, y: 14.5, z: 12.0 },
        head: { x: 0, y: 27.5, z: 22.5, pitch: -8 * DEG, roll: 3 * DEG },
        legFL: { x: 6.8, y: 0, z: 32.5, curl: 0 },
        legFR: { x: -6.8, y: 0, z: 32.5, curl: 0 },
        legBL: { x: 10.2, y: 0, z: -22.0 },
        legBR: { x: -10.2, y: 0, z: -22.0 },
        earL: { pitch: 1.12, splay: 0.14 },
        earR: { pitch: 1.12, splay: 0.14 },
      });
      const alert = BASE_CLIPS.idle.pose(0.15);
      const wWake = ss(0.16, 0.36, t);
      const wBow = win(t, 0.3, 0.8, 0.15);
      const p = lerpPose(slp, lerpPose(alert, bow, wBow), wWake);
      const breath = 0.5 - 0.5 * C(2 * t);
      p.chest.y += 0.9 * breath;
      p.pelvis.y += 0.8 * breath;
      p.eyes.open = ss(0.2, 0.36, t) * (1 - 0.9 * wBow);
      p.eyes.happy = wBow;
      p.mouth.open = 0.36 * bump(t, 0.56, 0.14);
      p.fx.zzz = 1 - ss(0.05, 0.26, t);
      p.fx.phase = t;
      p.tail.wave = 0.35 * (1 - wWake) + 0.18 * wBow;
      return p;
    },
  },
  wakeup_1: {
    id: 'wakeup_1',
    task: 'wakeup',
    title: '起床 · 元气早安跳',
    duration: 2.4,
    baseYaw: -0.4,
    pose(t) {
      const sit = BASE_CLIPS.sit.pose(t);
      const crouch = overPose(sit, {
        pelvis: { y: 13.5 },
        chest: { y: 24.5, z: 6.5 },
        head: { y: 47, z: 15, pitch: 6 * DEG, yaw: 0.15 },
      });
      const leap = overPose(baseQuad, {
        root: { y: 18 },
        pelvis: { y: 29, z: -15 },
        chest: { y: 34, z: 13 },
        head: { y: 58, z: 21, pitch: -10 * DEG, yaw: 0.08 },
        legFL: { x: 7.5, y: 11, z: 22, curl: 0.65 },
        legFR: { x: -7.5, y: 11, z: 22, curl: 0.65 },
        legBL: { x: 10.5, y: 4, z: -23, curl: 0.2 },
        legBR: { x: -10.5, y: 4, z: -23, curl: 0.2 },
        earL: { pitch: 0.42, splay: 0.22 },
        earR: { pitch: 0.42, splay: 0.22 },
      });
      const wCrouch = bump(t, 0.14, 0.1) + 0.7 * bump(t, 0.5, 0.09);
      const wLeap = win(t, 0.2, 0.45, 0.09);
      let p = lerpPose(sit, crouch, clamp(wCrouch, 0, 1));
      p = lerpPose(p, leap, wLeap);
      p.shadow.scale = 1 - 0.22 * wLeap;
      p.shadow.alpha = 1 - 0.3 * wLeap;
      p.eyes.happy = wLeap > 0.35 ? 1 : 0;
      if (t > 0.62) {
        const perk = bump(t, 0.76, 0.11);
        p.earL.splay += 0.35 * perk;
        p.head.roll += 7 * DEG * perk;
      }
      return p;
    },
  },

  // 2. 换衣服
  dress_0: {
    id: 'dress_0',
    task: 'dress',
    title: '换衣服 · 嗅嗅轻拍小衣筐',
    duration: 2.8,
    baseYaw: -0.5,
    pose(t) {
      const p = BASE_CLIPS.idle.pose(t);
      const lean = win(t, 0.08, 0.76, 0.14);
      p.chest.y -= 2.5 * lean;
      p.chest.z += 3.0 * lean;
      p.head.y -= 5.5 * lean;
      p.head.z += 5.5 * lean;
      p.head.yaw = -12 * DEG * lean;
      p.head.pitch = 12 * DEG * lean;
      p.earL.pitch = 0.22 + 0.24 * lean;
      p.earR.pitch = 0.22 + 0.24 * lean;
      p.tail.phase = TAU * 18 * t;
      const tap = bump(t, 0.44, 0.1) + 0.85 * bump(t, 0.62, 0.09);
      p.legFL.x = lerp(10, 15.5, tap);
      p.legFL.y = 15.0 * tap;
      p.legFL.z = lerp(17, 27.5, lean);
      p.legFL.curl = 0.45 * tap;
      return p;
    },
  },
  dress_1: {
    id: 'dress_1',
    task: 'dress',
    title: '换衣服 · 套上小背心抖顺',
    duration: 3.1,
    baseYaw: -0.54,
    putOnVestAtT: 0.3,
    pose(t, alreadyOn = false) {
      const p = BASE_CLIPS.idle.pose(t);
      if (!alreadyOn) {
        const dip = win(t, 0.02, 0.31, 0.09);
        p.chest.y -= 5.2 * dip;
        p.chest.z += 3.5 * dip;
        p.head.y -= 8.5 * dip;
        p.head.z += 5.2 * dip;
        p.head.yaw = -18 * DEG * dip;
        p.head.pitch = 18 * DEG * dip;
        p.legFL.x = lerp(10, 14.5, dip);
        p.legFL.y = 9.5 * dip;
        p.legFL.z = lerp(17, 25.0, dip);
        p.legFL.curl = 0.55 * dip;
        const pop = bump(t, 0.34, 0.07);
        p.root.y += 5.5 * pop;
        p.head.y += 3.0 * pop;
        p.earL.splay += 0.25 * pop;
        p.earR.splay += 0.25 * pop;
      }
      const shEnv = win(t, 0.36, 0.8, 0.09);
      const ph = t * TAU * 6.8;
      p.head.roll += 20 * DEG * shEnv * Math.sin(ph);
      p.head.yaw += 12 * DEG * shEnv * Math.sin(ph);
      p.chest.roll += 14 * DEG * shEnv * Math.sin(ph - 0.7);
      p.pelvis.roll += 9 * DEG * shEnv * Math.sin(ph - 1.4);
      p.earL.splay += 0.52 * shEnv * (0.6 + 0.5 * Math.sin(ph - 0.4));
      p.earR.splay += 0.52 * shEnv * (0.6 - 0.5 * Math.sin(ph - 0.4));
      p.earL.pitch += 0.32 * shEnv;
      p.earR.pitch += 0.32 * shEnv;
      p.eyes.happy = shEnv > 0.2 ? 1 : 0;
      p.fx.sparkles = (alreadyOn ? 0.55 : 0.95) * (bump(t, 0.34, 0.1) + 0.65 * shEnv);
      p.fx.phase = frac(t * 1.5);
      return p;
    },
  },
  dress_2: {
    id: 'dress_2',
    task: 'dress',
    title: '换衣服 · 穿戴整齐转身展示',
    duration: 3.6,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const lookL = win(t, 0.1, 0.44, 0.1);
      const lookR = win(t, 0.54, 0.88, 0.1);
      p.root.yaw += 0.34 * (lookL - lookR);
      p.head.yaw = 0.22 + 0.22 * (lookL - lookR);
      p.head.roll = 8 * DEG * (lookL - lookR);
      p.eyes.happy = bump(t, 0.27, 0.13) + bump(t, 0.71, 0.13);
      p.fx.sparkles = 0.85 * (bump(t, 0.27, 0.14) + bump(t, 0.71, 0.14));
      p.fx.phase = t;
      return p;
    },
  },

  // 3. 刷牙洗脸
  wash_0: {
    id: 'wash_0',
    task: 'wash',
    title: '刷牙洗脸 · 双爪揉脸冒泡泡',
    duration: 2.8,
    baseYaw: -0.26,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      p.head.yaw = 0.1;
      const washW = win(t, 0.08, 0.86, 0.1);
      const cyc = t * TAU * 3.0;
      const bob = Math.sin(cyc);
      p.chest.y -= 1.5 * washW;
      p.chest.z += 2.0 * washW;
      p.head.y -= (4.5 - 1.4 * bob) * washW;
      p.head.z += 3.8 * washW;
      p.head.pitch = (11 + 4 * bob) * DEG * washW;
      p.head.roll = 5 * DEG * Math.cos(cyc) * washW;

      const lUp = 0.5 + 0.5 * Math.sin(cyc);
      const rUp = 0.5 + 0.5 * Math.sin(cyc + 0.9);
      p.legFL.x = lerp(7.5, 9.4, washW);
      p.legFL.y = lerp(0, 31.5 + 5.5 * lUp, washW);
      p.legFL.z = lerp(18, 22.5 + 2.2 * Math.cos(cyc), washW);
      p.legFL.curl = 0.75 * washW;

      p.legFR.x = lerp(-7.5, -9.4, washW);
      p.legFR.y = lerp(0, 31.5 + 5.5 * rUp, washW);
      p.legFR.z = lerp(18, 22.5 + 2.2 * Math.cos(cyc + 0.9), washW);
      p.legFR.curl = 0.75 * washW;

      p.earL.pitch = 0.25 * washW;
      p.earR.pitch = 0.25 * washW;
      p.eyes.happy = washW;
      p.fx.bubbles = washW;
      p.fx.phase = t;
      return p;
    },
  },
  wash_1: {
    id: 'wash_1',
    task: 'wash',
    title: '刷牙洗脸 · 拢长耳顺毛亮晶晶',
    duration: 3.0,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const hold = win(t, 0.08, 0.6, 0.1);
      const stroke = Math.sin(t * TAU * 2.5);
      p.head.yaw = 0.16 + 14 * DEG * hold;
      p.head.roll = 16 * DEG * hold;
      p.head.pitch = (10 + 3 * stroke) * DEG * hold;
      p.head.y -= 3.5 * hold;

      const bounce =
        Math.exp(-Math.max(0, t - 0.6) * 9) *
        Math.sin(Math.max(0, t - 0.6) * 34) *
        ss(0.58, 0.63, t);
      p.earL.pitch = 1.08 * hold - 0.38 * bounce;
      p.earL.splay = 0.56 * hold + 0.24 * bounce;
      p.tail.wave = 0.55 * hold - 0.3 * bounce;

      p.legFL.x = lerp(7.5, 12.2, hold);
      p.legFL.y = lerp(0, 32.5 - 4.5 * (0.5 + 0.5 * stroke), hold);
      p.legFL.z = lerp(18, 22.8, hold);
      p.legFL.curl = 0.72 * hold;

      p.legFR.x = lerp(-7.5, 3.8, hold);
      p.legFR.y = lerp(0, 31.0 - 4.5 * (0.5 + 0.5 * stroke), hold);
      p.legFR.z = lerp(18, 23.6, hold);
      p.legFR.curl = 0.72 * hold;

      p.eyes.happy = hold > 0.3 ? 1 : 0;
      p.fx.sparkles = ss(0.58, 0.68, t) * (1 - ss(0.9, 0.99, t));
      p.fx.phase = t;
      return p;
    },
  },

  // 4. 上厕所（坐奶白小马桶思考加载 + 盖盖洗手搓泡泡）
  toilet_0: {
    id: 'toilet_0',
    task: 'toilet',
    title: '上厕所 · 坐小马桶慢慢来',
    duration: 3.2,
    baseYaw: -0.58,
    pose(t) {
      const p = BASE_CLIPS.loading.pose(t);
      p.root.y = 7.4;
      p.pelvis.y = 15.5;
      p.pelvis.z = -5.5;
      p.chest.y = 34.0;
      p.chest.z = 4.0;
      p.head.y = 62.5;
      p.head.z = 13.0;
      p.head.yaw = 0.28;
      p.legBL.x = 12.8;
      p.legBL.y = -4.8;
      p.legBL.z = 14.8;
      p.legBR.x = -12.8;
      p.legBR.y = -4.8;
      p.legBR.z = 14.8;
      p.legFL.x = 7.2;
      p.legFL.y = 5.5;
      p.legFL.z = 16.8;
      p.legFL.curl = 0.35;
      p.legFR.x = -7.2;
      p.legFR.y = 5.5;
      p.legFR.z = 16.8;
      p.legFR.curl = 0.35;
      p.shadow.scale = 0.0;
      p.shadow.alpha = 0.0;
      return p;
    },
  },
  toilet_1: {
    id: 'toilet_1',
    task: 'toilet',
    title: '上厕所 · 冲水搓泡泡洗手',
    duration: 3.0,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const rubW = win(t, 0.06, 0.7, 0.09);
      const flickW = win(t, 0.72, 0.94, 0.07);
      const cyc = t * TAU * 4.2;

      p.head.yaw = 0.12 - 0.08 * rubW;
      p.head.pitch = 11 * DEG * rubW - 4 * DEG * flickW;
      p.head.roll = 4.5 * DEG * Math.sin(cyc * 0.5) * rubW + 6 * DEG * Math.sin(t * TAU * 7) * flickW;
      p.head.y -= 2.2 * rubW;

      const rubX = 2.0 * Math.sin(cyc);
      const rubY = 2.6 * Math.cos(cyc);
      p.legFL.x = lerp(7.5, 4.4 + rubX * 0.5, rubW);
      p.legFL.y = lerp(0, 22.5 + rubY, rubW);
      p.legFL.z = lerp(18, 25.8 + 1.5 * Math.sin(cyc), rubW);
      p.legFL.curl = 0.62 * rubW;

      p.legFR.x = lerp(-7.5, -4.4 + rubX * 0.5, rubW);
      p.legFR.y = lerp(0, 22.5 - rubY, rubW);
      p.legFR.z = lerp(18, 25.8 - 1.5 * Math.sin(cyc), rubW);
      p.legFR.curl = 0.62 * rubW;

      if (flickW > 0.01) {
        const flk = Math.sin(t * TAU * 9);
        p.legFL.x = lerp(p.legFL.x, 12.2 + 2.4 * flk, flickW);
        p.legFL.y = lerp(p.legFL.y, 18.5 + 3.8 * Math.abs(flk), flickW);
        p.legFL.z = lerp(p.legFL.z, 24.0, flickW);
        p.legFR.x = lerp(p.legFR.x, -12.2 + 2.4 * flk, flickW);
        p.legFR.y = lerp(p.legFR.y, 18.5 + 3.8 * Math.abs(flk), flickW);
        p.legFR.z = lerp(p.legFR.z, 24.0, flickW);
        p.earL.splay += 0.22 * flickW;
        p.earR.splay += 0.22 * flickW;
      }
      p.eyes.happy = clamp(rubW * 0.8 + flickW, 0, 1);
      p.fx.bubbles = rubW;
      p.fx.sparkles = flickW;
      p.fx.phase = t;
      return p;
    },
  },

  // 5. 吃早点（双爪捧胡萝卜/嫩菜叶/红苹果啃嚼 + 光盘擦嘴）
  breakfast_0: {
    id: 'breakfast_0',
    task: 'breakfast',
    title: '吃早点 · 捧起蔬果闻香',
    duration: 2.8,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const hold = ss(0.14, 0.34, t);
      const bob = Math.sin(t * TAU * 2.5);
      p.head.yaw = 0.06 + 5 * DEG * Math.sin(t * TAU) * hold;
      p.head.pitch = (10 - 3 * bob) * DEG * hold;
      p.head.y -= 1.8 * hold;
      p.tail.phase = TAU * 18 * t;

      p.legFL.x = lerp(7.5, 5.4, hold);
      p.legFL.y = lerp(0, 25.5 + 1.5 * bob, hold);
      p.legFL.z = lerp(18, 24.2, hold);
      p.legFL.curl = 0.55 * hold;

      p.legFR.x = lerp(-7.5, -5.4, hold);
      p.legFR.y = lerp(0, 25.5 + 1.5 * bob, hold);
      p.legFR.z = lerp(18, 24.2, hold);
      p.legFR.curl = 0.55 * hold;

      p.earL.splay = 0.22 * hold + 0.1 * bob * hold;
      p.earR.splay = 0.22 * hold - 0.1 * bob * hold;
      p.eyes.happy = ss(0.36, 0.52, t);
      return p;
    },
    heldFood(t, kind) {
      if (t < 0.2) return null;
      return { kind, bite: 0, nibble: Math.sin(t * TAU * 2.5) * 0.4, crumbs: 0 };
    },
  },
  breakfast_1: {
    id: 'breakfast_1',
    task: 'breakfast',
    title: '吃早点 · 双爪捧着咔嚓嚼',
    duration: 2.6,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const chewCyc = t * TAU * 5.0;
      const bitePulse = Math.max(0, Math.sin(chewCyc));
      const liftCycle = 0.5 + 0.5 * Math.sin(t * TAU * 1.5);

      p.head.yaw = 0.06;
      p.head.pitch = (13 + 3.8 * bitePulse) * DEG;
      p.head.roll = 3.5 * DEG * Math.sin(t * TAU * 2.0);
      p.head.y -= 2.4 + 1.1 * bitePulse;
      p.head.z += 2.2;
      p.tail.phase = TAU * 22 * t;

      p.legFL.x = 5.0;
      p.legFL.y = 26.8 + 1.8 * liftCycle + 0.9 * bitePulse;
      p.legFL.z = 24.8;
      p.legFL.curl = 0.58;

      p.legFR.x = -5.0;
      p.legFR.y = 26.8 + 1.8 * liftCycle + 0.9 * bitePulse;
      p.legFR.z = 24.8;
      p.legFR.curl = 0.58;

      p.mouth.open = 0.26 * bitePulse;
      p.earL.pitch = 0.14 + 0.09 * bitePulse;
      p.earR.pitch = 0.14 + 0.09 * bitePulse;
      p.earL.splay = 0.16 + 0.08 * bitePulse;
      p.earR.splay = 0.16 + 0.08 * bitePulse;
      p.eyes.happy = 0.95;
      return p;
    },
    heldFood(t, kind) {
      const chewCyc = t * TAU * 5.0;
      return {
        kind,
        bite: lerp(0.18, 0.58, t),
        nibble: Math.sin(chewCyc),
        crumbs: 0.9,
        crumbPhase: frac(t * 5.0),
      };
    },
  },
  breakfast_2: {
    id: 'breakfast_2',
    task: 'breakfast',
    title: '吃早点 · 光盘擦擦嘴',
    duration: 3.0,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const wipe = win(t, 0.06, 0.54, 0.1);
      const happy = win(t, 0.52, 0.96, 0.1);
      const cyc = t * TAU * 3.0;

      p.head.yaw = 0.12 - 6 * DEG * wipe;
      p.head.pitch = 8 * DEG * wipe - 5 * DEG * happy;
      p.head.roll = -7 * DEG * wipe + 6 * DEG * Math.sin(t * TAU * 2) * happy;
      p.head.y -= 2.2 * wipe;

      p.legFL.x = lerp(7.5, 6.2 + 2.8 * Math.sin(cyc), wipe);
      p.legFL.y = lerp(0, 29.0 + 2.6 * Math.cos(cyc), wipe);
      p.legFL.z = lerp(18, 24.8, wipe);
      p.legFL.curl = 0.72 * wipe;

      p.root.y += 2.8 * Math.max(0, Math.sin(t * TAU * 3)) * happy;
      p.earL.splay += 0.28 * happy;
      p.earR.splay += 0.28 * happy;
      p.eyes.happy = clamp(wipe * 0.8 + happy, 0, 1);
      p.fx.hearts = happy;
      p.fx.sparkles = 0.85 * happy;
      p.fx.phase = t;
      return p;
    },
  },

  // 6. 穿鞋拿书包出发（玄关整鞋 + 同色小布帽 + 校车接送整段动画）
  shoes_0: {
    id: 'shoes_0',
    task: 'shoes',
    title: '穿鞋出发 · 玄关整鞋踏脚',
    duration: 3.0,
    baseYaw: -0.22,
    pose(t) {
      const p = BASE_CLIPS.sit.pose(t);
      const tidy = win(t, 0.04, 0.46, 0.1);
      const tap = bump(t, 0.24, 0.09) + 0.85 * bump(t, 0.36, 0.08);
      p.chest.y -= 2.8 * tidy;
      p.chest.z += 3.2 * tidy;
      p.head.y -= 6.5 * tidy;
      p.head.z += 5.2 * tidy;
      p.head.yaw = 0.06;
      p.head.pitch = 19 * DEG * tidy;
      p.legFL.x = lerp(7.5, 10.5, tidy);
      p.legFL.y = lerp(0, 10.0 * tap, tidy);
      p.legFL.z = lerp(18, 25.5, tidy);

      const waitTap = win(t, 0.48, 0.94, 0.09);
      const wigL = Math.max(0, Math.sin(t * TAU * 5.0));
      const wigR = Math.max(0, -Math.sin(t * TAU * 5.0));
      p.legBL.y = 4.2 * wigL * waitTap;
      p.legBR.y = 4.2 * wigR * waitTap;
      p.head.roll = 6 * DEG * Math.sin(t * TAU * 2.5) * waitTap;
      p.earL.splay = 0.2 * waitTap;
      p.earR.splay = 0.2 * waitTap;
      p.eyes.happy = waitTap;
      return p;
    },
  },
  shoes_1: {
    id: 'shoes_1',
    task: 'shoes',
    title: '穿鞋出发 · 戴好同色小布帽',
    duration: 3.4,
    baseYaw: -0.28,
    putOnHatAtT: 0.34,
    pose(t, alreadyOn = false) {
      const p = BASE_CLIPS.sit.pose(t);
      if (!alreadyOn) {
        const dip = win(t, 0.02, 0.34, 0.09);
        p.root.yaw -= 0.36 * dip;
        p.chest.y -= 3.5 * dip;
        p.chest.z += 3.0 * dip;
        p.head.y -= 5.8 * dip;
        p.head.pitch = 14 * DEG * dip;
        p.legFL.y = 12 * dip;
        p.legFL.z = lerp(18, 25, dip);
        const pop = bump(t, 0.37, 0.08);
        p.root.y += 6.0 * pop;
        p.earL.splay += 0.26 * pop;
        p.earR.splay += 0.26 * pop;
      }
      const wave = win(t, 0.44, 0.94, 0.09);
      const wCyc = Math.sin(t * TAU * 5.0);
      p.root.y += 3.2 * Math.max(0, Math.sin(t * TAU * 3.0)) * wave;
      p.head.yaw = 0.14 + 0.14 * Math.sin(t * TAU * 1.5);
      p.head.roll = 7 * DEG * wCyc * wave;
      p.legFL.x = lerp(7.5, 14.5 + 3.5 * wCyc, wave);
      p.legFL.y = lerp(0, 34.5 + 2.5 * Math.abs(wCyc), wave);
      p.legFL.z = lerp(18, 22.0, wave);
      p.legFL.curl = 0.22 * wave;
      p.eyes.happy = clamp(0.4 + wave, 0, 1);
      p.fx.sparkles = 0.9 * (bump(t, 0.37, 0.1) + 0.65 * wave);
      p.fx.phase = t;
      return p;
    },
  },
  shoes_2: {
    id: 'shoes_2',
    task: 'shoes',
    title: '穿鞋出发 · 校车来接挥手出发咯',
    duration: 5.6,
    baseYaw: 0,
    isBusCinema: true,
    pose(t) {
      if (t < 0.26) {
        const p = BASE_CLIPS.sit.pose(t * 2);
        const bnc = Math.max(0, Math.sin(t * TAU * 8));
        p.root.y = 3.2 * bnc;
        p.root.yaw = -1.15;
        p.head.yaw = -0.15;
        p.earL.splay = 0.25 + 0.12 * bnc;
        p.earR.splay = 0.25 + 0.12 * bnc;
        p.eyes.happy = 0.9;
        return p;
      }
      if (t < 0.40) {
        const u = (t - 0.26) / 0.14;
        const hopArc = Math.sin(frac(u * 3) * Math.PI);
        const p = BASE_CLIPS.run.pose(frac(u * 3));
        p.root.yaw = -1.48;
        p.root.y = 10.5 * hopArc;
        p.earL.splay = 0.28 * hopArc;
        p.earR.splay = 0.28 * hopArc;
        p.eyes.happy = 1;
        return p;
      }
      if (t < 0.48) {
        const u = (t - 0.40) / 0.08;
        const p = BASE_CLIPS.run.pose(frac(u * 1.5));
        p.root.yaw = 0;
        p.root.y = lerp(0, 14, u);
        p.earL.splay = 0.26;
        p.earR.splay = 0.26;
        p.eyes.happy = 1;
        return p;
      }
      // Seated happily by the school bus window waving goodbye!
      const p = BASE_CLIPS.sit.pose(t * 2);
      const wave = Math.sin(t * TAU * 10);
      p.root.yaw = 0.08;
      p.head.yaw = 0.06;
      p.head.roll = 7 * DEG * wave;
      p.legFL.x = 13.5 + 4.2 * wave;
      p.legFL.y = 43.0 + 3.0 * Math.abs(wave);
      p.legFL.z = 22.0;
      p.legFL.curl = 0.18;
      p.earL.splay = 0.28 + 0.08 * wave;
      p.earR.splay = 0.28 - 0.08 * wave;
      p.eyes.happy = 1;
      p.fx.hearts = 0.85;
      p.fx.phase = frac(t * 2.5);
      return p;
    },
  },
};
