import type { BunnyCoatId, OutfitVariantId } from '../../core/types';
import type {
  CoordinatedOutfitPalette,
  HeldFoodSpec,
  Pose,
  Proj2,
  Vec3,
} from './types';

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const DEFAULT_ELEV = 22 * DEG;
export let ELEV = DEFAULT_ELEV;
export let SE = Math.sin(ELEV);
export let CE = Math.cos(ELEV);

export function setProjectionElev(elevRad: number): void {
  ELEV = clamp(elevRad, 12 * DEG, 56 * DEG);
  SE = Math.sin(ELEV);
  CE = Math.cos(ELEV);
}

export function withProjectionElev<T>(elevRad: number, fn: () => T): T {
  const prev = ELEV;
  setProjectionElev(elevRad);
  try {
    return fn();
  } finally {
    setProjectionElev(prev);
  }
}

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const frac = (v: number): number => v - Math.floor(v);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const ss = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const bump = (x: number, c: number, w: number): number => {
  const d = Math.abs(x - c) / w;
  return d >= 1 ? 0 : 0.5 * (1 + Math.cos(d * Math.PI));
};
export const win = (x: number, a: number, b: number, e: number): number =>
  ss(a, a + e, x) * (1 - ss(b - e, b, x));
export const smin = (a: number, b: number, k: number): number => {
  if (k <= 0) return a < b ? a : b;
  const d = k - Math.abs(a - b);
  return (a < b ? a : b) - (d > 0 ? (d * d) / (4 * k) : 0);
};

export const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3, s = 1): Vec3 => ({
  x: a.x + b.x * s,
  y: a.y + b.y * s,
  z: a.z + b.z * s,
});
export const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const mixV = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
});
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const nrm = (a: Vec3, fb: Vec3 = { x: 0, y: 0, z: 1 }): Vec3 => {
  const l = len(a);
  return l > 1e-6 ? { x: a.x / l, y: a.y / l, z: a.z / l } : fb;
};
export const bez = (a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 => {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
    y: u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    z: u * u * a.z + 2 * u * t * b.z + t * t * c.z,
  };
};
export const project = (p: Vec3): Proj2 => ({
  x: p.x,
  y: p.z * SE - p.y * CE,
  depth: p.z * CE + p.y * SE,
});
export const rotY3 = (x: number, y: number, z: number, yaw: number): Vec3 => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: x * c + z * s, y, z: -x * s + z * c };
};

export interface BunnyCoatPalette {
  fur: string;
  rim: string;
  light: string;
  pink: string;
  nose: string;
  eye: string;
  pupil: string;
  lid: string;
  mouth: string;
  spin: readonly [readonly [number, number, number], readonly [number, number, number]];
}

export const BUNNY_COATS: Record<BunnyCoatId, BunnyCoatPalette> = {
  sakura: {
    fur: '#F3A8B7',
    rim: '#D6899A',
    light: '#FFF6F8',
    pink: '#FCD2DC',
    nose: '#DD5F77',
    eye: '#FFFFFF',
    pupil: '#211518',
    lid: '#3B2026',
    mouth: '#D65C72',
    spin: [
      [255, 255, 255],
      [186, 102, 122],
    ],
  },
  grey: {
    fur: '#98A2AF',
    rim: '#7D8794',
    light: '#EDEFF2',
    pink: '#F0A9AC',
    nose: '#E07C86',
    eye: '#FFFFFF',
    pupil: '#14171B',
    lid: '#2E343C',
    mouth: '#7A1E2A',
    spin: [
      [255, 255, 255],
      [92, 101, 112],
    ],
  },
  cream: {
    fur: '#EAE0D5',
    rim: '#C8B6A5',
    light: '#FFFFFF',
    pink: '#F5BAC4',
    nose: '#DF7183',
    eye: '#FFFFFF',
    pupil: '#221817',
    lid: '#3E2B28',
    mouth: '#8E2D3E',
    spin: [
      [255, 255, 255],
      [150, 130, 114],
    ],
  },
  caramel: {
    fur: '#E8B278',
    rim: '#C48A4F',
    light: '#FFF5E8',
    pink: '#F4B4B8',
    nose: '#CF5F6C',
    eye: '#FFF8EA',
    pupil: '#21130D',
    lid: '#442414',
    mouth: '#7E242E',
    spin: [
      [255, 255, 255],
      [166, 104, 46],
    ],
  },
};

export const SAKURA_COAT: BunnyCoatPalette = BUNNY_COATS.sakura;

export const OUTFIT_PALETTES: Record<OutfitVariantId, CoordinatedOutfitPalette> = {
  sunny_cardigan: {
    id: 'sunny_cardigan',
    label: '鹅黄暖阳套',
    body: '#F6D56B',
    rib: '#E2B33C',
    collar: '#FFF9E8',
    btn: '#B5802D',
    rim: '#C69828',
    capHi: '#FFE37A',
    capMid: '#F8C943',
    capLo: '#E5AC24',
    capVisor: '#F2B82C',
    capRim: '#B57B14',
    shoeUpper: '#DF8E42',
    shoeRim: '#9C541C',
    shoeSole: '#FFFBF2',
    shoeStrap: '#FFF4DC',
    bpBody: '#F2AE34',
    bpFlap: '#FBD56E',
    bpPocket: '#FCE28D',
    bpRim: '#B37116',
    canteen: '#7CCBD6',
    canteenRim: '#4B8F9A',
    canteenCap: '#FFF8E8',
  },
  mint_cardigan: {
    id: 'mint_cardigan',
    label: '薄荷森系套',
    body: '#95DAC0',
    rib: '#6AB69A',
    collar: '#F4FFF9',
    btn: '#4E9178',
    rim: '#539E82',
    capHi: '#B8ECDA',
    capMid: '#85D2B5',
    capLo: '#5EB495',
    capVisor: '#6FC2A2',
    capRim: '#3D8268',
    shoeUpper: '#6DC0A1',
    shoeRim: '#3A7D64',
    shoeSole: '#F7FFF9',
    shoeStrap: '#EFFCF5',
    bpBody: '#75C6A8',
    bpFlap: '#ACE4CF',
    bpPocket: '#C8F0E1',
    bpRim: '#3D8268',
    canteen: '#F6CE6F',
    canteenRim: '#B58622',
    canteenCap: '#FFFDF4',
  },
  sky_cardigan: {
    id: 'sky_cardigan',
    label: '晴空云朵套',
    body: '#94C6F2',
    rib: '#649CCE',
    collar: '#F5FAFF',
    btn: '#4A7CA9',
    rim: '#5086B8',
    capHi: '#BCE0FC',
    capMid: '#86BEF0',
    capLo: '#5D9BD4',
    capVisor: '#6EA8DF',
    capRim: '#3A6F9E',
    shoeUpper: '#6CA2D8',
    shoeRim: '#3A6896',
    shoeSole: '#F7FBFF',
    shoeStrap: '#EEF6FF',
    bpBody: '#75AEE4',
    bpFlap: '#AED4F8',
    bpPocket: '#CCE4FC',
    bpRim: '#3A6F9E',
    canteen: '#F7CA68',
    canteenRim: '#B5831F',
    canteenCap: '#FFFDF5',
  },
};

export const SPEC = {
  headScale: 0.84,
  skull: [22.5, 20.5, 21.5] as const,
  cheek: [9.0, 8.5, 9.5] as const,
  cx: 12,
  cy: -8,
  cz: 8,
  earLen: 35.0,
  earW: 6.6,
  earT: 4.0,
  earX: 8.5,
  earY: 12,
  earZ: -3,
  thigh: 11,
  shin: 10,
  upper: 10.5,
  fore: 10.5,
  eyeAz: 0.51,
  eyeEl: 0.12,
  eyeR: 5.5,
  eyeW: 1.55,
  outline: 3.1,
};

export const LEGS = ['legFL', 'legFR', 'legBL', 'legBR'] as const;
type LegKey = (typeof LEGS)[number];

export function restPose(): Pose {
  return {
    root: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, pivotY: 0, squash: 1 },
    pelvis: { x: 0, y: 25, z: -15, roll: 0 },
    chest: { x: 0, y: 27, z: 13, roll: 0 },
    head: { x: 0, y: 50, z: 22, yaw: 0, pitch: 0, roll: 0 },
    earL: { pitch: 0, splay: 0 },
    earR: { pitch: 0, splay: 0 },
    legFL: { x: 10, y: 0, z: 17, curl: 0 },
    legFR: { x: -10, y: 0, z: 17, curl: 0 },
    legBL: { x: 10, y: 0, z: -17, curl: 0 },
    legBR: { x: -10, y: 0, z: -17, curl: 0 },
    tail: { lift: 35 * DEG, side: 0, wave: 0, phase: 0, ground: 1 },
    eyes: { open: 1, lookX: 0, lookY: 0, happy: 0, dizzy: 0, phase: 0 },
    mouth: { open: 0 },
    spinner: { alpha: 0, phase: 0 },
    shadow: { alpha: 1, scale: 1 },
    fx: {
      zzz: 0,
      hearts: 0,
      stars: 0,
      impactL: 0,
      impactR: 0,
      purr: 0,
      meow: 0,
      loud: 1,
      bubbles: 0,
      sparkles: 0,
      phase: 0,
    },
  };
}

export function clonePose(p: Pose): Pose {
  return {
    root: { ...p.root },
    pelvis: { ...p.pelvis },
    chest: { ...p.chest },
    head: { ...p.head },
    earL: { ...p.earL },
    earR: { ...p.earR },
    legFL: { ...p.legFL },
    legFR: { ...p.legFR },
    legBL: { ...p.legBL },
    legBR: { ...p.legBR },
    tail: { ...p.tail },
    eyes: { ...p.eyes },
    mouth: { ...p.mouth },
    spinner: { ...p.spinner },
    shadow: { ...p.shadow },
    fx: { ...p.fx },
    _earTip: p._earTip,
    _noseTwitch: p._noseTwitch,
  };
}

export type DeepPartialPose = {
  [K in keyof Pose]?: Pose[K] extends object ? Partial<Pose[K]> : Pose[K];
};

export function overPose(base: Pose, patch: DeepPartialPose): Pose {
  const out = clonePose(base);
  for (const k of Object.keys(patch) as Array<keyof Pose>) {
    const val = patch[k];
    if (val && typeof val === 'object' && typeof out[k] === 'object') {
      Object.assign(out[k] as object, val);
    }
  }
  return out;
}

const ANGLE_CH = new Set(['root.yaw', 'root.roll', 'root.pitch', 'head.yaw', 'tail.phase']);
const SKIP_CH = new Set(['eyes.phase', 'fx.phase', 'spinner.phase', 'spinner.alpha', 'mouth.open']);
const CLAMP01_GROUPS: Array<readonly [keyof Pose, string]> = [
  ['legFL', 'curl'],
  ['legFR', 'curl'],
  ['legBL', 'curl'],
  ['legBR', 'curl'],
  ['eyes', 'happy'],
  ['eyes', 'dizzy'],
  ['fx', 'zzz'],
  ['fx', 'hearts'],
  ['fx', 'stars'],
  ['fx', 'purr'],
  ['fx', 'meow'],
  ['fx', 'bubbles'],
  ['fx', 'sparkles'],
];

const POSE_CHANNELS: Array<readonly [keyof Pose, string, boolean]> = (() => {
  const list: Array<readonly [keyof Pose, string, boolean]> = [];
  const sample = restPose();
  for (const g of Object.keys(sample) as Array<keyof Pose>) {
    const grp = sample[g];
    if (!grp || typeof grp !== 'object') continue;
    for (const k of Object.keys(grp)) {
      const id = `${String(g)}.${k}`;
      if (!SKIP_CH.has(id)) list.push([g, k, ANGLE_CH.has(id)] as const);
    }
  }
  return list;
})();

const N_CH = POSE_CHANNELS.length;

function packPose(pose: Pose, dst: Float64Array): Float64Array {
  for (let i = 0; i < N_CH; i += 1) {
    const [g, k] = POSE_CHANNELS[i];
    dst[i] = ((pose[g] as Record<string, number>)[k] ?? 0) as number;
  }
  return dst;
}

function quinticDecay(dur: number, elapsed: number): [number, number] {
  const u = Math.min(1, elapsed / dur);
  const u3 = u * u * u;
  const u4 = u3 * u;
  const u5 = u4 * u;
  return [1 - 10 * u3 + 15 * u4 - 6 * u5, (u - 6 * u3 + 8 * u4 - 3 * u5) * dur];
}

export interface PoseSmoother {
  trigger: (dur?: number) => void;
  reset: () => void;
  isActive: () => boolean;
  apply: (pose: Pose, dt: number) => Pose;
}

export function createPoseSmoother(): PoseSmoother {
  let active = false;
  let elapsed = 0;
  let duration = 0.2;
  let hasPrev = false;
  const prevOut = new Float64Array(N_CH);
  const prevTarget = new Float64Array(N_CH);
  const outVel = new Float64Array(N_CH);
  const off0 = new Float64Array(N_CH);
  const vel0 = new Float64Array(N_CH);
  const curTarget = new Float64Array(N_CH);
  let lastDt = 1 / 60;

  return {
    trigger(dur = 0.2) {
      if (!hasPrev) return;
      duration = Math.max(0.06, dur);
      elapsed = 0;
      active = true;
      for (let i = 0; i < N_CH; i += 1) {
        off0[i] = prevOut[i] - prevTarget[i];
        vel0[i] = outVel[i];
      }
    },
    reset() {
      active = false;
      hasPrev = false;
    },
    isActive() {
      return active;
    },
    apply(pose: Pose, dt: number): Pose {
      const safeDt = Math.max(1 / 240, Math.min(0.1, dt || lastDt));
      lastDt = safeDt;
      packPose(pose, curTarget);

      if (!hasPrev) {
        prevOut.set(curTarget);
        prevTarget.set(curTarget);
        outVel.fill(0);
        hasPrev = true;
        return pose;
      }

      if (active) {
        if (elapsed === 0) {
          for (let i = 0; i < N_CH; i += 1) {
            const isAng = POSE_CHANNELS[i][2];
            const dOff = prevOut[i] - curTarget[i];
            off0[i] = isAng ? wrap(dOff) : dOff;
            const dTgt = isAng ? wrap(curTarget[i] - prevTarget[i]) : curTarget[i] - prevTarget[i];
            const tgtVel = clamp(dTgt / safeDt, -250, 250);
            vel0[i] = clamp(outVel[i] - tgtVel, -250, 250);
          }
        }
        elapsed += safeDt;
        const [a, b] = quinticDecay(duration, elapsed);
        for (let i = 0; i < N_CH; i += 1) {
          const [g, k, isAng] = POSE_CHANNELS[i];
          const val = curTarget[i] + a * off0[i] + b * vel0[i];
          const prev = prevOut[i];
          outVel[i] = (isAng ? wrap(val - prev) : val - prev) / safeDt;
          prevOut[i] = val;
          (pose[g] as Record<string, number>)[k] = val;
        }
        for (const [g, k] of CLAMP01_GROUPS) {
          const obj = pose[g] as Record<string, number>;
          obj[k] = clamp(obj[k] ?? 0, 0, 1);
        }
        if (elapsed >= duration) active = false;
      } else {
        for (let i = 0; i < N_CH; i += 1) {
          const isAng = POSE_CHANNELS[i][2];
          const val = curTarget[i];
          outVel[i] = (isAng ? wrap(val - prevOut[i]) : val - prevOut[i]) / safeDt;
          prevOut[i] = val;
        }
      }
      prevTarget.set(curTarget);
      return pose;
    },
  };
}

export function lerpPose(a: Pose, b: Pose, w: number): Pose {
  const out = clonePose(a);
  for (const [g, k, isAng] of POSE_CHANNELS) {
    const va = (a[g] as Record<string, number>)[k] ?? 0;
    const vb = (b[g] as Record<string, number>)[k] ?? 0;
    (out[g] as Record<string, number>)[k] = isAng ? va + wrap(vb - va) * w : lerp(va, vb, w);
  }
  return out;
}

function adaptRabbitProportions(raw: Pose): Pose {
  const p = clonePose(raw);
  const Q = p.pelvis;
  const C = p.chest;
  const H = p.head;
  const dx = H.x - C.x;
  const dy = H.y - C.y;
  const dz = H.z - C.z;
  const dcy = C.y - Q.y;
  Q.y = 3.5 + 0.74 * Q.y;
  C.y = Q.y - 2 + 0.86 * dcy;
  Q.z *= 0.72;
  C.z *= 0.74;
  H.x = C.x + 0.85 * dx;
  H.y = C.y + 0.76 * dy;
  H.z = C.z + 0.66 * dz + 2.5;

  const liftReach =
    ss(8, 34, Math.min(p.legFL.y, p.legFR.y)) * ss(28, 38, Math.min(p.legFL.z, p.legFR.z));
  C.y += 7 * liftReach;
  C.z += 5 * liftReach;
  H.y += 7 * liftReach;
  H.z += 4 * liftReach;

  const eo = p.eyes.open;
  p.eyes.open = eo < 0.42 ? 0.1 * eo : lerp(0.042, Math.max(eo, 0.6), ss(0.42, 0.5, eo));
  p._earTip = clamp(p.tail.wave || 0, -1.6, 2.2);
  p._noseTwitch = Math.sin(p.tail.phase || 0);
  return p;
}

interface RootFrame {
  lift: number;
  dir: (p: Vec3) => Vec3;
  vec: (p: Vec3) => Vec3;
  pt: (p: Vec3) => Vec3;
}

function makeRootFrame(r: Pose['root']): RootFrame {
  const sq = clamp(r.squash == null ? 1 : r.squash, 0.4, 2.0);
  const kx = 1 / Math.sqrt(sq);
  const piv = r.pivotY || 0;
  const cy = Math.cos(r.yaw);
  const sy = Math.sin(r.yaw);
  const cp = Math.cos(r.pitch);
  const sp = Math.sin(r.pitch);
  const cr = Math.cos(r.roll);
  const sr = Math.sin(r.roll);
  const rot = (x: number, y: number, z: number): Vec3 => {
    const x1 = x * cr - y * sr;
    const y1 = x * sr + y * cr;
    const y2 = y1 * cp - z * sp;
    const z2 = y1 * sp + z * cp;
    return { x: x1 * cy + z2 * sy, y: y2, z: -x1 * sy + z2 * cy };
  };
  const f: RootFrame = {
    lift: 0,
    dir: (p) => rot(p.x, p.y, p.z),
    vec: (p) => rot(p.x * kx, p.y * sq, p.z * kx),
    pt: (p) => {
      const d = rot(p.x * kx, p.y * sq - piv, p.z * kx);
      return { x: d.x + r.x, y: d.y + piv + r.y + f.lift, z: d.z + r.z };
    },
  };
  return f;
}

function solveIK(hip: Vec3, target: Vec3, l1In: number, l2In: number, bendHint: Vec3) {
  let l1 = l1In;
  let l2 = l2In;
  let diff = sub(target, hip);
  let dist = len(diff);
  const maxL = (l1 + l2) * 0.985;
  let end = target;
  if (dist > maxL) {
    const st = Math.min(dist / maxL, 1.7);
    l1 *= st;
    l2 *= st;
    if (dist > maxL * 1.7) {
      end = add(hip, diff, (maxL * 1.7) / dist);
      diff = sub(end, hip);
      dist = maxL * 1.7;
    }
  }
  const dir = nrm(diff, V(0, -1, 0));
  const c = Math.max(dist, Math.abs(l1 - l2) + 0.5);
  let perp = add(bendHint, dir, -dot(bendHint, dir));
  if (len(perp) < 0.05) perp = add(V(0, 1, 0), dir, -dir.y);
  perp = nrm(perp, V(0, 1, 0));
  const a = clamp((l1 * l1 - l2 * l2 + c * c) / (2 * c), -l1, l1);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return { knee: add(add(hip, dir, a), perp, h), paw: end };
}

interface EarPoint {
  x: number;
  y: number;
  z: number;
  a: number;
  b: number;
  hw: number;
  hh: number;
  th: number;
}

function earWidthProfile(t: number): number {
  return (
    0.62 +
    0.38 * Math.sin((Math.min(1, t / 0.62) * Math.PI) / 2) -
    0.5 * Math.pow(clamp((t - 0.62) / 0.38, 0, 1), 2)
  );
}

function buildEarChain(side: number, ep: { pitch: number; splay: number }, tipWave: number, segs = 10): EarPoint[] {
  const pts: EarPoint[] = [];
  const cur = { x: side * SPEC.earX, y: SPEC.earY, z: SPEC.earZ };
  const step = SPEC.earLen / segs;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const a = -(clamp(ep.pitch, -0.6, 2.4) * lerp(0.8, 1.06, t) + (0.12 + tipWave) * t * t);
    const b = -(0.2 + clamp(ep.splay, -0.7, 2.2) - 0.16 * t) * side;
    const w = earWidthProfile(t);
    pts.push({
      x: cur.x,
      y: cur.y,
      z: cur.z,
      a,
      b,
      hw: SPEC.earW * w,
      hh: 2.6 + 0.6 * w,
      th: SPEC.earT * w,
    });
    cur.x += -Math.sin(b) * Math.cos(a) * step;
    cur.y += Math.cos(b) * Math.cos(a) * step;
    cur.z += Math.sin(a) * step;
  }
  return pts;
}

interface LegSolved {
  side: number;
  isFront: boolean;
  hip: Vec3;
  knee: Vec3;
  paw: Vec3;
  foot: Vec3;
  toe: Vec3;
  dir: Vec3;
}

export interface Skeleton {
  pose: Pose;
  F: RootFrame;
  pelvis: Vec3;
  chest: Vec3;
  mid: Vec3;
  spine: Vec3;
  neckCtl: Vec3;
  head: Vec3;
  headAxes: { x: Vec3; y: Vec3; z: Vec3 };
  hp: (lx: number, ly: number, lz: number) => Vec3;
  legs: Record<LegKey, LegSolved>;
  tailBase: Vec3;
  tailTip: Vec3;
  earLChain: EarPoint[];
  earRChain: EarPoint[];
  up: number;
  spLen: number;
}

export function solveSkeleton(rawPose: Pose): Skeleton {
  const pose = adaptRabbitProportions(rawPose);
  const F = makeRootFrame(pose.root);
  const pelL = V(pose.pelvis.x, pose.pelvis.y, pose.pelvis.z);
  const chL = V(pose.chest.x, pose.chest.y, pose.chest.z);
  const spVec = sub(chL, pelL);
  const spDir = nrm(spVec, V(0, 0, 1));
  const spLen = len(spVec);
  const up = ss(0.05, 0.85, spDir.y);

  const fwd = nrm(V(spVec.x, 0, Math.max(spVec.z, -6) + 9 + 6 * up), V(0, 0, 1));
  const right = V(fwd.z, 0, -fwd.x);
  let arch = V(-fwd.x * up, 1 - up, -fwd.z * up);
  arch = nrm(add(arch, spDir, -dot(arch, spDir)), V(0, 1, 0));
  const archAmt = clamp(1.5 + (28 - spLen) * 0.35, -2, 7);
  const midL = add(mixV(pelL, chL, 0.5), arch, archAmt);

  const floorClear = 8 - Math.min(F.pt(pelL).y - pose.root.y, F.pt(chL).y - pose.root.y);
  F.lift = Math.max(0, floorClear);

  const hd = pose.head;
  const cy = Math.cos(hd.yaw);
  const sy = Math.sin(hd.yaw);
  const cp = Math.cos(hd.pitch);
  const sp = Math.sin(hd.pitch);
  const cr = Math.cos(hd.roll);
  const sr = Math.sin(hd.roll);
  const hRot = (x: number, y: number, z: number): Vec3 => {
    const x1 = x * cr - y * sr;
    const y1 = x * sr + y * cr;
    const y2 = y1 * cp - z * sp;
    const z2 = y1 * sp + z * cp;
    return { x: x1 * cy + z2 * sy, y: y2, z: -x1 * sy + z2 * cy };
  };
  const hs = SPEC.headScale;
  const headAxes = {
    x: F.vec(hRot(hs, 0, 0)),
    y: F.vec(hRot(0, hs, 0)),
    z: F.vec(hRot(0, 0, hs)),
  };
  const head = F.pt(V(hd.x, hd.y, hd.z));
  const skArr = SPEC.skull;
  const headRadiusY = Math.hypot(
    headAxes.x.y * skArr[0],
    headAxes.y.y * skArr[1],
    headAxes.z.y * skArr[2]
  );
  head.y += Math.max(0, headRadiusY - (head.y - pose.root.y));

  const hp = (lx: number, ly: number, lz: number): Vec3 => ({
    x: head.x + headAxes.x.x * lx + headAxes.y.x * ly + headAxes.z.x * lz,
    y: head.y + headAxes.x.y * lx + headAxes.y.y * ly + headAxes.z.y * lz,
    z: head.z + headAxes.x.z * lx + headAxes.y.z * ly + headAxes.z.z * lz,
  });

  const hipOffset = (base: Vec3, side: number, lat: number, down: number, fwdOff: number, roll: number) => {
    const c = Math.cos(roll);
    const s = Math.sin(roll);
    const rx = side * lat;
    const ry = -down;
    const vx = rx * c - ry * s;
    const vy = rx * s + ry * c;
    return add(add(V(base.x, base.y + vy, base.z), right, vx), fwd, fwdOff);
  };

  const legs = {} as Record<LegKey, LegSolved>;
  const buildLeg = (key: LegKey, side: number, isFront: boolean, lp: Pose['legFL']) => {
    const hipL = isFront
      ? hipOffset(chL, side, 8.6, 5 + up, 1 + 9.5 * up, pose.chest.roll || 0)
      : hipOffset(pelL, side, 9.2 + 2 * up, 5 - 4 * up, 2.5 * up, pose.pelvis.roll || 0);
    const lift = ss(4, 16, lp.y);
    const curl = clamp(lp.curl || 0, 0, 1);
    const restFootDir = nrm(add(V(0.1 * side, 0, 1), fwd, 0.6));
    const ankleTarget = V(lp.x, lp.y + 4.6, lp.z);
    const legAxis = nrm(sub(ankleTarget, hipL), V(0, -1, 0));
    const kneeCross = cross(legAxis, right);
    const sign = isFront ? -1 : 1;
    const bendHint = add(
      add(
        V(kneeCross.x * sign, kneeCross.y * sign, kneeCross.z * sign),
        isFront ? V(0, 1, 0) : fwd,
        0.7 * sign * Math.pow(dot(legAxis, right), 2)
      ),
      right,
      0.28 * side
    );
    const ik = isFront
      ? solveIK(hipL, ankleTarget, SPEC.upper, SPEC.fore, bendHint)
      : solveIK(hipL, ankleTarget, SPEC.thigh, SPEC.shin, bendHint);
    const shinDir = nrm(add(nrm(sub(ik.paw, ik.knee), V(0, -1, 0)), fwd, isFront ? 0.9 : 0));
    let footDir = nrm(mixV(restFootDir, shinDir, lift * 0.85), restFootDir);
    footDir = nrm(mixV(footDir, V(0, -1, -0.25), curl * 0.8), restFootDir);
    const footL = add(ik.paw, footDir, 1.8);
    footL.y -= 0.2;
    legs[key] = {
      side,
      isFront,
      hip: F.pt(hipL),
      knee: F.pt(ik.knee),
      paw: F.pt(ik.paw),
      foot: F.pt(footL),
      toe: F.pt(add(footL, footDir, 6.5)),
      dir: F.dir(footDir),
    };
  };
  buildLeg('legFL', 1, true, pose.legFL);
  buildLeg('legFR', -1, true, pose.legFR);
  buildLeg('legBL', 1, false, pose.legBL);
  buildLeg('legBR', -1, false, pose.legBR);

  const tailRootL = add(add(pelL, spDir, -8 - up), fwd, -3 - 5 * up);
  const tailBackDir = F.dir(V(-fwd.x, 0.35, -fwd.z));
  const tailBase = F.pt(tailRootL);
  const tailTip = add(tailBase, nrm(tailBackDir), 7.5);

  const earLChain = buildEarChain(1, pose.earL, pose._earTip ?? 0, 10);
  const earRChain = buildEarChain(-1, pose.earR, pose._earTip ?? 0, 10);

  return {
    pose,
    F,
    pelvis: F.pt(pelL),
    chest: F.pt(chL),
    mid: F.pt(midL),
    spine: F.pt(mixV(mixV(pelL, chL, 0.5), midL, 0.5)),
    neckCtl: F.pt(add(chL, spDir, 6)),
    head,
    headAxes,
    hp,
    legs,
    tailBase,
    tailTip,
    earLChain,
    earRChain,
    up,
    spLen,
  };
}

interface Cap2D {
  part: number;
  ax: number;
  ay: number;
  az: number;
  rA: number;
  bx: number;
  by: number;
  bz: number;
  rB: number;
  vx: number;
  vy: number;
  invVV: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

interface Ell2D {
  part: number;
  cx: number;
  cy: number;
  cz: number;
  invXX: number;
  invXY: number;
  invYY: number;
  dzDx: number;
  dzDy: number;
  dzAmp: number;
  rx: number;
  ry: number;
  rAvg: number;
  maxR2: number;
}

function makeEll2D(part: number, C: Vec3, A1: Vec3, A2: Vec3, A3: Vec3): Ell2D {
  const c2 = project(C);
  const p1 = project(A1);
  const p2 = project(A2);
  const p3 = project(A3);
  const sxx = p1.x * p1.x + p2.x * p2.x + p3.x * p3.x + 1e-3;
  const sxy = p1.x * p1.y + p2.x * p2.y + p3.x * p3.y;
  const syy = p1.y * p1.y + p2.y * p2.y + p3.y * p3.y + 1e-3;
  const sdx = p1.x * p1.depth + p2.x * p2.depth + p3.x * p3.depth;
  const sdy = p1.y * p1.depth + p2.y * p2.depth + p3.y * p3.depth;
  const sdd = p1.depth * p1.depth + p2.depth * p2.depth + p3.depth * p3.depth;
  const det = Math.max(1e-4, sxx * syy - sxy * sxy);
  const invXX = syy / det;
  const invXY = -sxy / det;
  const invYY = sxx / det;
  const dzDx = sdx * invXX + sdy * invXY;
  const dzDy = sdx * invXY + sdy * invYY;
  const dzAmp = Math.sqrt(Math.max(0.25, sdd - (sdx * dzDx + sdy * dzDy)));
  const rx = Math.sqrt(sxx);
  const ry = Math.sqrt(syy);
  const maxR = Math.max(rx, ry);
  return {
    part,
    cx: c2.x,
    cy: c2.y,
    cz: c2.depth,
    invXX,
    invXY,
    invYY,
    dzDx,
    dzDy,
    dzAmp,
    rx,
    ry,
    rAvg: 0.5 * (rx + ry),
    maxR2: (maxR + 1.5) * (maxR + 1.5),
  };
}

function buildPrimitives(sk: Skeleton): { caps: Cap2D[]; ells: Ell2D[] } {
  const caps: Cap2D[] = [];
  const ells: Ell2D[] = [];
  const addCapChain = (part: number, pts3D: Vec3[], radii: number[]) => {
    const p2 = pts3D.map(project);
    for (let i = 0; i < p2.length - 1; i += 1) {
      const ax = p2[i].x;
      const ay = p2[i].y;
      const az = p2[i].depth;
      const rA = radii[i];
      const bx = p2[i + 1].x;
      const by = p2[i + 1].y;
      const bz = p2[i + 1].depth;
      const rB = radii[i + 1];
      const vx = bx - ax;
      const vy = by - ay;
      const maxR = Math.max(rA, rB);
      caps.push({
        part,
        ax,
        ay,
        az,
        rA,
        bx,
        by,
        bz,
        rB,
        vx,
        vy,
        invVV: 1 / (vx * vx + vy * vy + 1e-6),
        x0: Math.min(ax, bx) - maxR,
        x1: Math.max(ax, bx) + maxR,
        y0: Math.min(ay, by) - maxR,
        y1: Math.max(ay, by) + maxR,
      });
    }
  };

  const up = sk.up;
  const stretchK = clamp(Math.pow(28 / Math.max(sk.spLen, 8), 0.25), 0.93, 1.12);
  const rPel = lerp(18.5, 19.5, up) * stretchK;
  const rMid = lerp(19.5, 18.0, up) * stretchK;
  const rCh = lerp(13.8, 14.5, up) * stretchK;
  const rNeck = lerp(11.5, 13.0, up);

  const torsoPts: Vec3[] = [];
  const torsoR: number[] = [];
  for (let i = 0; i <= 6; i += 1) {
    const t = i / 6;
    torsoPts.push(bez(sk.pelvis, sk.mid, sk.chest, t));
    torsoR.push((1 - t) * (1 - t) * rPel + 2 * t * (1 - t) * rMid + t * t * rCh);
  }
  for (let i = 1; i <= 3; i += 1) {
    const t = i / 3;
    torsoPts.push(bez(sk.chest, sk.neckCtl, sk.head, t));
    torsoR.push(lerp(rCh, rNeck, Math.sqrt(t)));
  }
  addCapChain(0, torsoPts, torsoR);

  for (const [k, pidToe] of [
    ['legBL', 3],
    ['legBR', 4],
  ] as const) {
    const L = sk.legs[k];
    addCapChain(pidToe, [add(L.foot, L.dir, -1), add(L.foot, L.dir, 6.5)], [4.4, 3.9]);
  }

  LEGS.forEach((k, idx) => {
    const L = sk.legs[k];
    const pid = 1 + idx;
    const root = mixV(L.hip, L.isFront ? sk.chest : sk.pelvis, 0.22);
    const ctl = V(
      L.knee.x * 1.7 - (L.hip.x + L.paw.x) * 0.35,
      L.knee.y * 1.7 - (L.hip.y + L.paw.y) * 0.35,
      L.knee.z * 1.7 - (L.hip.z + L.paw.z) * 0.35
    );
    const r0 = L.isFront ? 6.6 : lerp(10.5, 13.0, up);
    const r1 = L.isFront ? 5.4 : lerp(8.5, 10.5, up);
    const r2 = 4.6;
    const pts: Vec3[] = [];
    const rads: number[] = [];
    for (let i = 0; i <= 5; i += 1) {
      const t = i / 5;
      pts.push(bez(root, ctl, L.paw, t));
      rads.push((1 - t) * (1 - t) * r0 + 2 * t * (1 - t) * r1 + t * t * r2);
    }
    addCapChain(pid, pts, rads);
    const fSide = nrm(cross(V(0, 1, 0), L.dir), V(1, 0, 0));
    ells.push(
      makeEll2D(
        pid,
        L.foot,
        add(V(0, 0, 0), fSide, 4.9),
        V(0, 4.3, 0),
        add(V(0, 0, 0), L.dir, 6.8)
      )
    );
  });

  addCapChain(5, [sk.tailBase, sk.tailTip], [5.4, 6.1]);

  const ax = sk.headAxes;
  const S = SPEC.skull;
  const CK = SPEC.cheek;
  ells.push(
    makeEll2D(
      6,
      sk.head,
      add(V(0, 0, 0), ax.x, S[0]),
      add(V(0, 0, 0), ax.y, S[1]),
      add(V(0, 0, 0), ax.z, S[2])
    )
  );
  for (const s of [-1, 1]) {
    ells.push(
      makeEll2D(
        6,
        sk.hp(s * SPEC.cx, SPEC.cy, SPEC.cz),
        add(V(0, 0, 0), ax.x, CK[0]),
        add(V(0, 0, 0), ax.y, CK[1]),
        add(V(0, 0, 0), ax.z, CK[2])
      )
    );
  }

  [sk.earLChain, sk.earRChain].forEach((chain, idx) => {
    const pid = 7 + idx;
    for (const ep of chain) {
      const ca = Math.cos(ep.a);
      const sa = Math.sin(ep.a);
      const cb = Math.cos(ep.b);
      const sb = Math.sin(ep.b);
      const eRot = (x: number, y: number, z: number): Vec3 => {
        const y1 = y * ca - z * sa;
        const z1 = y * sa + z * ca;
        const x2 = x * cb - y1 * sb;
        const y2 = x * sb + y1 * cb;
        return {
          x: ax.x.x * x2 + ax.y.x * y2 + ax.z.x * z1,
          y: ax.x.y * x2 + ax.y.y * y2 + ax.z.y * z1,
          z: ax.x.z * x2 + ax.y.z * y2 + ax.z.z * z1,
        };
      };
      ells.push(
        makeEll2D(
          pid,
          sk.hp(ep.x, ep.y, ep.z),
          eRot(ep.hw, 0, 0),
          eRot(0, ep.hh, 0),
          eRot(0, 0, ep.th)
        )
      );
    }
  });

  return { caps, ells };
}

function analyticDepth(
  px: number,
  py: number,
  excludeMask: number,
  onlyPart: number,
  caps: Cap2D[],
  ells: Ell2D[]
): number {
  let best = -1e9;
  for (let i = 0; i < caps.length; i += 1) {
    const c = caps[i];
    if (onlyPart >= 0 ? c.part !== onlyPart : (excludeMask >> c.part) & 1) continue;
    if (px < c.x0 - 1.2 || px > c.x1 + 1.2 || py < c.y0 - 1.2 || py > c.y1 + 1.2) continue;
    const t = clamp(((px - c.ax) * c.vx + (py - c.ay) * c.vy) * c.invVV, 0, 1);
    const dx = px - (c.ax + c.vx * t);
    const dy = py - (c.ay + c.vy * t);
    const rad = c.rA + (c.rB - c.rA) * t;
    const h2 = rad * rad - (dx * dx + dy * dy);
    if (h2 > -2.5) {
      const zf = c.az + (c.bz - c.az) * t + (h2 > 0 ? Math.sqrt(h2) : 0);
      if (zf > best) best = zf;
    }
  }
  for (let i = 0; i < ells.length; i += 1) {
    const e = ells[i];
    if (onlyPart >= 0 ? e.part !== onlyPart : (excludeMask >> e.part) & 1) continue;
    const dx = px - e.cx;
    const dy = py - e.cy;
    if (dx * dx + dy * dy > e.maxR2) continue;
    const r2 = dx * (e.invXX * dx + e.invXY * dy) + dy * (e.invXY * dx + e.invYY * dy);
    if (r2 <= 1.15) {
      const zf = e.cz + e.dzDx * dx + e.dzDy * dy + Math.sqrt(Math.max(0, 1.15 - r2)) * e.dzAmp;
      if (zf > best) best = zf;
    }
  }
  return best;
}

function partSurfaceDepth(px: number, py: number, pid: number, caps: Cap2D[], ells: Ell2D[]): number {
  let bestHit = -1e9;
  let bestNearDist = 1e9;
  let bestNearZ = -1e9;
  for (let i = 0; i < caps.length; i += 1) {
    const c = caps[i];
    if (c.part !== pid) continue;
    if (px < c.x0 - 5 || px > c.x1 + 5 || py < c.y0 - 5 || py > c.y1 + 5) continue;
    const t = clamp(((px - c.ax) * c.vx + (py - c.ay) * c.vy) * c.invVV, 0, 1);
    const dx = px - (c.ax + c.vx * t);
    const dy = py - (c.ay + c.vy * t);
    const d2 = dx * dx + dy * dy;
    const rad = c.rA + (c.rB - c.rA) * t;
    const zMid = c.az + (c.bz - c.az) * t;
    const h2 = rad * rad - d2;
    if (h2 >= 0) {
      const zf = zMid + Math.sqrt(h2);
      if (zf > bestHit) bestHit = zf;
    } else if (bestHit < -1e8) {
      const dist = Math.sqrt(d2) - rad;
      if (dist < bestNearDist) {
        bestNearDist = dist;
        bestNearZ = zMid;
      }
    }
  }
  for (let i = 0; i < ells.length; i += 1) {
    const e = ells[i];
    if (e.part !== pid) continue;
    const dx = px - e.cx;
    const dy = py - e.cy;
    if (dx * dx + dy * dy > e.maxR2 * 1.45) continue;
    const r2 = dx * (e.invXX * dx + e.invXY * dy) + dy * (e.invXY * dx + e.invYY * dy);
    const zMid = e.cz + e.dzDx * dx + e.dzDy * dy;
    if (r2 <= 1.0) {
      const zf = zMid + Math.sqrt(1.0 - r2) * e.dzAmp;
      if (zf > bestHit) bestHit = zf;
    } else if (bestHit < -1e8) {
      const dist = (Math.sqrt(Math.max(0, r2)) - 1.0) * 12;
      if (dist < bestNearDist) {
        bestNearDist = dist;
        bestNearZ = zMid;
      }
    }
  }
  return bestHit > -1e8 ? bestHit : bestNearZ;
}

const POOL = {
  cap: 0,
  pFields: [] as Float32Array[],
  total: new Float32Array(0),
  unblurred: new Float32Array(0),
  tmp: new Float32Array(0),
  nextEdge: new Int32Array(0),
  ensure(N: number) {
    if (N > this.cap) {
      const sz = Math.ceil(N * 1.35);
      this.cap = sz;
      this.pFields = Array.from({ length: 12 }, () => new Float32Array(sz));
      this.total = new Float32Array(sz);
      this.unblurred = new Float32Array(sz);
      this.tmp = new Float32Array(sz);
      this.nextEdge = new Int32Array(sz * 2);
    }
  },
};

function blurField(f: Float32Array, gw: number, gh: number, passes: number, tmp: Float32Array) {
  for (let p = 0; p < passes; p += 1) {
    for (let r = 0; r < gh; r += 1) {
      const row = r * gw;
      tmp[row] = f[row];
      tmp[row + gw - 1] = f[row + gw - 1];
      for (let c = 1; c < gw - 1; c += 1) {
        tmp[row + c] = (f[row + c - 1] + 2 * f[row + c] + f[row + c + 1]) * 0.25;
      }
    }
    for (let r = 1; r < gh - 1; r += 1) {
      const row = r * gw;
      for (let c = 0; c < gw; c += 1) {
        f[row + c] = (tmp[row - gw + c] + 2 * tmp[row + c] + tmp[row + gw + c]) * 0.25;
      }
    }
  }
}

function traceIsoLoops(
  field: Float32Array,
  gw: number,
  gh: number,
  ox: number,
  oy: number,
  gs: number,
  iso: number,
  smoothPasses = 3,
  box: [number, number, number, number] | null = null
): number[][] {
  const cMin = box ? Math.max(0, box[0] - 1) : 0;
  const rMin = box ? Math.max(0, box[1] - 1) : 0;
  const cMax = box ? Math.min(gw - 2, box[2] + 1) : gw - 2;
  const rMax = box ? Math.min(gh - 2, box[3] + 1) : gh - 2;
  const nextEdge = POOL.nextEdge;
  const fillStart = rMin * gw * 2;
  const fillEnd = Math.min(gw * gh * 2, (rMax + 2) * gw * 2);
  nextEdge.fill(-1, fillStart, fillEnd);
  for (let r = rMin; r <= rMax; r += 1) {
    const row = r * gw;
    for (let c = cMin; c <= cMax; c += 1) {
      const i = row + c;
      const m =
        (field[i] < iso ? 1 : 0) |
        (field[i + 1] < iso ? 2 : 0) |
        (field[i + gw + 1] < iso ? 4 : 0) |
        (field[i + gw] < iso ? 8 : 0);
      if (m === 0 || m === 15) continue;
      const e0 = i * 2;
      const e1 = (i + 1) * 2 + 1;
      const e2 = (i + gw) * 2;
      const e3 = i * 2 + 1;
      switch (m) {
        case 1: nextEdge[e3] = e0; break;
        case 2: nextEdge[e0] = e1; break;
        case 3: nextEdge[e3] = e1; break;
        case 4: nextEdge[e1] = e2; break;
        case 5: nextEdge[e3] = e2; nextEdge[e1] = e0; break;
        case 6: nextEdge[e0] = e2; break;
        case 7: nextEdge[e3] = e2; break;
        case 8: nextEdge[e2] = e3; break;
        case 9: nextEdge[e2] = e0; break;
        case 10: nextEdge[e0] = e3; nextEdge[e2] = e1; break;
        case 11: nextEdge[e2] = e1; break;
        case 12: nextEdge[e1] = e3; break;
        case 13: nextEdge[e1] = e0; break;
        case 14: nextEdge[e0] = e3; break;
      }
    }
  }
  const loops: number[][] = [];
  for (let id = fillStart; id < fillEnd; id += 1) {
    if (nextEdge[id] === -1) continue;
    const pts: number[] = [];
    let cur = id;
    while (cur !== -1) {
      const nxt = nextEdge[cur];
      nextEdge[cur] = -1;
      const dir = cur & 1;
      const cell = cur >> 1;
      const c = cell % gw;
      const r = (cell - c) / gw;
      const v0 = field[cell];
      const v1 = dir === 0 ? field[cell + 1] : field[cell + gw];
      const t = clamp((iso - v0) / (v1 - v0 || 1e-6), 0, 1);
      pts.push(ox + (c + (dir === 0 ? t : 0)) * gs, oy + (r + (dir === 1 ? t : 0)) * gs);
      cur = nxt;
    }
    if (pts.length >= 12) {
      const n = pts.length >> 1;
      for (let s = 0; s < smoothPasses; s += 1) {
        const tmpPts = pts.slice();
        for (let i = 0; i < n; i += 1) {
          const im = (i - 1 + n) % n;
          const ip = (i + 1) % n;
          pts[i * 2] = 0.25 * tmpPts[im * 2] + 0.5 * tmpPts[i * 2] + 0.25 * tmpPts[ip * 2];
          pts[i * 2 + 1] =
            0.25 * tmpPts[im * 2 + 1] + 0.5 * tmpPts[i * 2 + 1] + 0.25 * tmpPts[ip * 2 + 1];
        }
      }
      loops.push(pts);
    }
  }
  return loops;
}

function fillLoops(ctx: CanvasRenderingContext2D, loops: number[][]) {
  ctx.beginPath();
  for (const pts of loops) {
    const n = pts.length >> 1;
    if (n < 3) continue;
    const xLast = pts[(n - 1) * 2];
    const yLast = pts[(n - 1) * 2 + 1];
    ctx.moveTo((xLast + pts[0]) * 0.5, (yLast + pts[1]) * 0.5);
    for (let i = 0; i < n; i += 1) {
      const ni = (i + 1) % n;
      ctx.quadraticCurveTo(
        pts[i * 2],
        pts[i * 2 + 1],
        (pts[i * 2] + pts[ni * 2]) * 0.5,
        (pts[i * 2 + 1] + pts[ni * 2 + 1]) * 0.5
      );
    }
    ctx.closePath();
  }
}

function drawCapsule2D(ctx: CanvasRenderingContext2D, a: Proj2, rA: number, b: Proj2, rB: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-3 || d <= Math.abs(rA - rB)) {
    const big = rA >= rB ? [a, rA] : [b, rB];
    ctx.beginPath();
    ctx.arc((big[0] as Proj2).x, (big[0] as Proj2).y, big[1] as number, 0, TAU);
    ctx.fill();
    return;
  }
  const ang = Math.atan2(dy, dx);
  const spread = Math.acos(clamp((rA - rB) / d, -1, 1));
  ctx.beginPath();
  ctx.arc(a.x, a.y, rA, ang + spread, ang - spread + TAU);
  ctx.arc(b.x, b.y, rB, ang - spread, ang + spread);
  ctx.closePath();
  ctx.fill();
}

function makeSkullDecal(
  sk: Skeleton,
  az: number,
  el: number,
  depthAt: (px: number, py: number, excludeMask?: number) => number,
  lift = 0.45
) {
  const S = SPEC.skull;
  const ca = Math.cos(az);
  const sa = Math.sin(az);
  const ce = Math.cos(el);
  const se = Math.sin(el);
  const qx = S[0] * sa * ce;
  const qy = S[1] * se;
  const qz = S[2] * ca * ce;
  const nx = qx / (S[0] * S[0]);
  const ny = qy / (S[1] * S[1]);
  const nz = qz / (S[2] * S[2]);
  const nl = Math.hypot(nx, ny, nz) || 1;
  const N3 = V(nx / nl, ny / nl, nz / nl);
  const tx = ca;
  const tz = -sa;
  const tdot = tx * N3.x + tz * N3.z;
  const U3 = nrm(V(tx - tdot * N3.x, -tdot * N3.y, tz - tdot * N3.z), V(1, 0, 0));
  const V3 = nrm(cross(N3, U3), V(0, 1, 0));

  const ax = sk.headAxes;
  const toW = (p: Vec3): Vec3 => ({
    x: ax.x.x * p.x + ax.y.x * p.y + ax.z.x * p.z,
    y: ax.x.y * p.x + ax.y.y * p.y + ax.z.y * p.z,
    z: ax.x.z * p.x + ax.y.z * p.y + ax.z.z * p.z,
  });

  return (du: number, dv: number) => {
    const px = qx + U3.x * du + V3.x * dv;
    const py = qy + U3.y * du + V3.y * dv;
    const pz = qz + U3.z * du + V3.z * dv;
    const sc = 1 / Math.sqrt((px / S[0]) ** 2 + (py / S[1]) ** 2 + (pz / S[2]) ** 2);
    const sx = px * sc;
    const sy = py * sc;
    const sz = pz * sc;
    const gn = nrm(V(sx / (S[0] * S[0]), sy / (S[1] * S[1]), sz / (S[2] * S[2])));
    const wP = sk.hp(sx + gn.x * lift, sy + gn.y * lift, sz + gn.z * lift);
    const wN = nrm(toW(gn));
    const p2 = project(wP);
    const f = wN.y * SE + wN.z * CE;
    const ok = f > 0.02 && p2.depth + 3.2 > depthAt(p2.x, p2.y, (1 << 6) | (1 << 7) | (1 << 8));
    return { u: p2.x, v: p2.y, f, ok };
  };
}

function drawDynamicShadow(ctx: CanvasRenderingContext2D, sk: Skeleton, pose: Pose) {
  const alpha = (pose.shadow?.alpha ?? 1) * 0.14;
  if (alpha < 0.004) return;
  const sc = pose.shadow?.scale ?? 1;
  const pts = [sk.pelvis, sk.chest, sk.head, sk.legs.legFL.foot, sk.legs.legFR.foot, sk.legs.legBL.foot, sk.legs.legBR.foot];
  let cx = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p.x;
    cz += p.z;
  }
  cx /= pts.length;
  cz /= pts.length;
  let rad = 24;
  for (const p of pts) rad = Math.max(rad, Math.hypot(p.x - cx, p.z - cz) + 9);
  const rx = rad * sc;
  const ry = rad * SE * sc;
  const sy = cz * SE + 4;
  ctx.save();
  const g = ctx.createRadialGradient(cx, sy, 0, cx, sy, rx);
  g.addColorStop(0, `rgba(42, 24, 28, ${alpha})`);
  g.addColorStop(0.68, `rgba(42, 24, 28, ${alpha * 0.52})`);
  g.addColorStop(1, 'rgba(42, 24, 28, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, sy, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function convexHull2D(pts: Proj2[]): Proj2[] {
  if (pts.length <= 3) return pts;
  const s = pts.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross2 = (o: Proj2, a: Proj2, b: Proj2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Proj2[] = [];
  for (const p of s) {
    while (lo.length >= 2 && cross2(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const hi: Proj2[] = [];
  for (let i = s.length - 1; i >= 0; i -= 1) {
    const p = s[i];
    while (hi.length >= 2 && cross2(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
    hi.push(p);
  }
  hi.pop();
  lo.pop();
  return lo.concat(hi);
}

function drawOutingCap3D(
  ctx: CanvasRenderingContext2D,
  sk: Skeleton,
  pal: CoordinatedOutfitPalette,
  haloOnly = false
) {
  const hp = sk.hp;
  const brimPts: Proj2[] = [];
  const N = 22;
  for (let i = 0; i <= N; i += 1) {
    const a = (i / N) * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    brimPts.push(project(hp(ca * 11.4, 14.0 - sa * 1.3, 2.0 + sa * 10.6)));
  }
  const visorPts: Proj2[] = [];
  for (let i = 0; i <= 12; i += 1) {
    const a = lerp(-0.9, 0.9, i / 12);
    visorPts.push(project(hp(Math.sin(a) * 10.8, 12.6 - 1.2 * Math.cos(a), 8.2 + Math.cos(a) * 9.8)));
  }
  for (let i = 12; i >= 0; i -= 1) {
    const a = lerp(-0.9, 0.9, i / 12);
    visorPts.push(project(hp(Math.sin(a) * 9.8, 14.0, 3.4 + Math.cos(a) * 7.2)));
  }

  const crown = project(hp(0, 22.2, 1.8));
  const btnTop = project(hp(0, 23.2, 1.8));
  const capBaseC = project(hp(0, 14.4, 2.0));
  const fwdVis = sk.headAxes.z.y * SE + sk.headAxes.z.z * CE;

  const domeCloud = brimPts.slice();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU;
    domeCloud.push(project(hp(Math.cos(a) * 10.0, 18.6, 1.9 + Math.sin(a) * 9.3)));
    domeCloud.push(project(hp(Math.cos(a) * 5.8, 21.4, 1.8 + Math.sin(a) * 5.4)));
  }
  domeCloud.push(crown);
  const domeHull = convexHull2D(domeCloud);

  const traceP = (pts: Proj2[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };

  if (haloOnly) {
    ctx.save();
    ctx.fillStyle = '#F6F6F3';
    ctx.strokeStyle = '#F6F6F3';
    ctx.lineWidth = SPEC.outline * 2 + 0.6;
    ctx.lineJoin = 'round';
    traceP(domeHull);
    ctx.fill();
    ctx.stroke();
    traceP(visorPts);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(btnTop.x, btnTop.y, 2.2 + SPEC.outline, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  if (fwdVis < -0.1) {
    traceP(visorPts);
    ctx.fillStyle = pal.capLo;
    ctx.fill();
    ctx.strokeStyle = pal.capRim;
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }

  traceP(domeHull);
  const gCap = ctx.createRadialGradient(crown.x - 3, crown.y - 2, 1, capBaseC.x, capBaseC.y, 14);
  gCap.addColorStop(0, pal.capHi);
  gCap.addColorStop(0.65, pal.capMid);
  gCap.addColorStop(1, pal.capLo);
  ctx.fillStyle = gCap;
  ctx.fill();

  ctx.save();
  traceP(domeHull);
  ctx.clip();
  ctx.strokeStyle = pal.collar;
  ctx.lineWidth = 3.2;
  traceP(brimPts);
  ctx.stroke();
  ctx.strokeStyle = pal.capRim;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();

  traceP(domeHull);
  ctx.strokeStyle = pal.capRim;
  ctx.lineWidth = 1.45;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.fillStyle = pal.collar;
  ctx.strokeStyle = pal.capRim;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(btnTop.x, btnTop.y, 2.0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  if (fwdVis >= -0.1) {
    traceP(visorPts);
    ctx.fillStyle = pal.capVisor;
    ctx.fill();
    ctx.strokeStyle = pal.capRim;
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeldBunnyFood(
  ctx: CanvasRenderingContext2D,
  sk: Skeleton,
  heldFood: HeldFoodSpec,
  coat: BunnyCoatPalette
) {
  const Lfl = sk.legs.legFL;
  const Lfr = sk.legs.legFR;
  const midPaw3 = mixV(Lfl.foot, Lfr.foot, 0.5);
  const fwd = sk.F.dir(V(0, 0, 1));
  const food3 = add(add(midPaw3, fwd, 2.4), V(0, 2.8, 0));
  const f2 = project(food3);
  const torso2 = project(mixV(sk.pelvis, sk.chest, 0.54));
  if (f2.depth < torso2.depth + 2.0) return;

  const pFL2 = project(Lfl.foot);
  const pFR2 = project(Lfr.foot);
  const bite = clamp(heldFood.bite || 0, 0, 0.65);
  const nibbleAngle = (heldFood.nibble || 0) * 0.14;

  ctx.save();
  ctx.translate(f2.x, f2.y);
  ctx.rotate(-0.28 + nibbleAngle);

  if (heldFood.kind === 'carrot') {
    const lenC = lerp(19.0, 12.2, bite);
    const yTop = -lenC * 0.54;
    const yBot = lenC * 0.46;
    ctx.fillStyle = '#6DB85C';
    ctx.strokeStyle = '#427E35';
    ctx.lineWidth = 1.25;
    for (const [ang, rx, ry] of [
      [-0.5, 2.4, 5.8],
      [0.0, 2.6, 7.0],
      [0.5, 2.4, 5.8],
    ]) {
      ctx.save();
      ctx.translate(0, yBot + 2.2);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 3.2, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#F78A38';
    ctx.strokeStyle = '#B85518';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-5.4, yBot);
    ctx.quadraticCurveTo(-5.8, (yTop + yBot) * 0.5, -3.5, yTop + 1.5);
    if (bite > 0.15) {
      ctx.quadraticCurveTo(-1.0, yTop + 3.2, 0.5, yTop + 1.8);
      ctx.quadraticCurveTo(2.0, yTop + 3.0, 3.5, yTop + 1.5);
    } else {
      ctx.quadraticCurveTo(0, yTop - 2.6, 3.5, yTop + 1.5);
    }
    ctx.quadraticCurveTo(5.8, (yTop + yBot) * 0.5, 5.4, yBot);
    ctx.quadraticCurveTo(0, yBot + 2.4, -5.4, yBot);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFB268';
    ctx.beginPath();
    ctx.ellipse(-1.8, (yTop + yBot) * 0.5, 1.3, lenC * 0.28, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#B85518';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(184, 85, 24, 0.45)';
    ctx.lineWidth = 1.0;
    for (const ry of [yTop + 4.8, yTop + 8.4]) {
      if (ry < yBot - 1.5) {
        ctx.beginPath();
        ctx.moveTo(-2.6, ry);
        ctx.lineTo(1.2, ry + 0.4);
        ctx.stroke();
      }
    }
  } else if (heldFood.kind === 'apple') {
    const scA = lerp(1.0, 0.78, bite);
    ctx.scale(scA, scA);
    ctx.fillStyle = '#E85468';
    ctx.strokeStyle = '#A83244';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 1.5, 8.8, 0.15 * Math.PI, 0.85 * Math.PI, false);
    ctx.quadraticCurveTo(0, -6.5, Math.cos(0.15 * Math.PI) * 8.8, 1.5 + Math.sin(0.15 * Math.PI) * 8.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF6DC';
    ctx.beginPath();
    ctx.arc(0, 0.4, 7.2, 0.18 * Math.PI, 0.82 * Math.PI, false);
    if (bite > 0.15) {
      ctx.quadraticCurveTo(-2.5, -2.0, 0, -0.4);
      ctx.quadraticCurveTo(2.5, -2.0, Math.cos(0.18 * Math.PI) * 7.2, 0.4 + Math.sin(0.18 * Math.PI) * 7.2);
    } else {
      ctx.quadraticCurveTo(0, -5.2, Math.cos(0.18 * Math.PI) * 7.2, 0.4 + Math.sin(0.18 * Math.PI) * 7.2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6B4228';
    ctx.beginPath();
    ctx.ellipse(0, 1.8, 0.9, 1.4, 0.2, 0, TAU);
    ctx.fill();
  } else {
    const scL = lerp(1.0, 0.76, bite);
    ctx.scale(scL, scL);
    ctx.fillStyle = '#7FD06E';
    ctx.strokeStyle = '#448B3A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 8.5);
    ctx.bezierCurveTo(-8.5, 5.5, -9.5, -3.5, -3.5, -7.8);
    if (bite > 0.15) {
      ctx.quadraticCurveTo(0, -4.0, 3.5, -7.8);
    } else {
      ctx.quadraticCurveTo(0, -10.2, 3.5, -7.8);
    }
    ctx.bezierCurveTo(9.5, -3.5, 8.5, 5.5, 0, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#D9F7CC';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 7.6);
    ctx.lineTo(0, -4.8);
    ctx.moveTo(0, 2.2);
    ctx.lineTo(-4.0, -0.5);
    ctx.moveTo(0, 0.2);
    ctx.lineTo(3.8, -2.4);
    ctx.stroke();
  }

  if ((heldFood.crumbs || 0) > 0.05) {
    const cPh = (heldFood.crumbPhase || 0) % 1;
    const a = ss(0, 0.2, cPh) * (1 - ss(0.6, 1, cPh)) * heldFood.crumbs;
    ctx.globalAlpha = a;
    ctx.fillStyle =
      heldFood.kind === 'carrot' ? '#F78A38' : heldFood.kind === 'apple' ? '#FFF0C2' : '#7FD06E';
    for (const [sx, sy] of [
      [-6 - cPh * 7, -5 - cPh * 4],
      [6 + cPh * 7, -4 - cPh * 5],
    ]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 1.4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  ctx.save();
  for (const [pt, sideSign] of [
    [pFL2, 1],
    [pFR2, -1],
  ] as const) {
    const hx = lerp(pt.x, f2.x, 0.14);
    const hy = lerp(pt.y, f2.y + 1.5, 0.18);
    ctx.fillStyle = coat.rim;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 4.9, 4.4, sideSign * 0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = coat.fur;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 4.0, 3.5, sideSign * 0.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export interface DrawBunnyOptions {
  x: number;
  y: number;
  scale?: number;
  coatId?: BunnyCoatId;
  outfitId?: OutfitVariantId;
  wearsVest?: boolean;
  wearsHat?: boolean;
  heldFood?: HeldFoodSpec | null;
  outline?: boolean;
  shadow?: boolean;
  fx?: boolean;
}

export function drawBunny(ctx: CanvasRenderingContext2D, rawPose: Pose, opts: DrawBunnyOptions): Skeleton {
  const {
    x,
    y,
    scale = 1.6,
    coatId = 'sakura',
    outfitId = 'sunny_cardigan',
    wearsVest = false,
    wearsHat = false,
    heldFood = null,
    outline = false,
    shadow = true,
    fx = true,
  } = opts;
  const C = BUNNY_COATS[coatId] ?? SAKURA_COAT;
  const outfitPal = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
  const vestPal = wearsVest ? outfitPal : null;
  const sk = solveSkeleton(rawPose);
  const { caps, ells } = buildPrimitives(sk);

  let minX = 1e9;
  let minY = 1e9;
  let maxX = -1e9;
  let maxY = -1e9;
  const margin = SPEC.outline + 11;
  for (let i = 0; i < caps.length; i += 1) {
    const c = caps[i];
    if (c.x0 - margin < minX) minX = c.x0 - margin;
    if (c.y0 - margin < minY) minY = c.y0 - margin;
    if (c.x1 + margin > maxX) maxX = c.x1 + margin;
    if (c.y1 + margin > maxY) maxY = c.y1 + margin;
  }
  for (let i = 0; i < ells.length; i += 1) {
    const e = ells[i];
    if (e.cx - e.rx - margin < minX) minX = e.cx - e.rx - margin;
    if (e.cy - e.ry - margin < minY) minY = e.cy - e.ry - margin;
    if (e.cx + e.rx + margin > maxX) maxX = e.cx + e.rx + margin;
    if (e.cy + e.ry + margin > maxY) maxY = e.cy + e.ry + margin;
  }

  const gs = clamp(1.85 / Math.max(0.85, scale * 0.85), 0.95, 1.48);
  const gw = Math.ceil((maxX - minX) / gs) + 2;
  const gh = Math.ceil((maxY - minY) / gs) + 2;
  const N = gw * gh;
  POOL.ensure(N);

  const pFields = POOL.pFields;
  for (let p = 0; p < 12; p += 1) pFields[p].fill(40, 0, N);
  const pBoxes: Array<[number, number, number, number]> = Array.from({ length: 12 }, () => [
    gw - 1,
    gh - 1,
    0,
    0,
  ]);
  const totalField = POOL.total;
  const unblurred = POOL.unblurred;
  const tmp = POOL.tmp;

  for (let ci = 0; ci < caps.length; ci += 1) {
    const cp = caps[ci];
    const f = pFields[cp.part];
    const pad = Math.max(cp.rA, cp.rB) + 6.5;
    const c0 = Math.max(0, Math.floor((Math.min(cp.ax, cp.bx) - pad - minX) / gs));
    const c1 = Math.min(gw - 1, Math.ceil((Math.max(cp.ax, cp.bx) + pad - minX) / gs));
    const r0 = Math.max(0, Math.floor((Math.min(cp.ay, cp.by) - pad - minY) / gs));
    const r1 = Math.min(gh - 1, Math.ceil((Math.max(cp.ay, cp.by) + pad - minY) / gs));
    const pb = pBoxes[cp.part];
    if (c0 < pb[0]) pb[0] = c0;
    if (r0 < pb[1]) pb[1] = r0;
    if (c1 > pb[2]) pb[2] = c1;
    if (r1 > pb[3]) pb[3] = r1;
    const vx = cp.vx;
    const vy = cp.vy;
    const invVV = cp.invVV;
    const isTorso = cp.part === 0;

    for (let r = r0; r <= r1; r += 1) {
      const py = minY + r * gs;
      const row = r * gw;
      for (let c = c0; c <= c1; c += 1) {
        const px = minX + c * gs;
        const t = clamp(((px - cp.ax) * vx + (py - cp.ay) * vy) * invVV, 0, 1);
        const dx = px - (cp.ax + vx * t);
        const dy = py - (cp.ay + vy * t);
        const dist = Math.hypot(dx, dy) - (cp.rA + (cp.rB - cp.rA) * t);
        const idx = row + c;
        f[idx] = isTorso ? smin(f[idx], dist, 2.2) : dist < f[idx] ? dist : f[idx];
      }
    }
  }

  for (let ei = 0; ei < ells.length; ei += 1) {
    const el = ells[ei];
    const f = pFields[el.part];
    const c0 = Math.max(0, Math.floor((el.cx - el.rx - 6.5 - minX) / gs));
    const c1 = Math.min(gw - 1, Math.ceil((el.cx + el.rx + 6.5 - minX) / gs));
    const r0 = Math.max(0, Math.floor((el.cy - el.ry - 6.5 - minY) / gs));
    const r1 = Math.min(gh - 1, Math.ceil((el.cy + el.ry + 6.5 - minY) / gs));
    const pb = pBoxes[el.part];
    if (c0 < pb[0]) pb[0] = c0;
    if (r0 < pb[1]) pb[1] = r0;
    if (c1 > pb[2]) pb[2] = c1;
    if (r1 > pb[3]) pb[3] = r1;
    const selfK = el.part === 6 ? 3.2 : el.part >= 7 ? 1.4 : 1.6;

    for (let r = r0; r <= r1; r += 1) {
      const dy = minY + r * gs - el.cy;
      const row = r * gw;
      for (let c = c0; c <= c1; c += 1) {
        const dx = minX + c * gs - el.cx;
        const r2 = dx * (el.invXX * dx + el.invXY * dy) + dy * (el.invXY * dx + el.invYY * dy);
        if (r2 < 3.4) {
          const dist = (Math.sqrt(r2 > 0 ? r2 : 0) - 1.0) * el.rAvg;
          const idx = row + c;
          f[idx] = smin(f[idx], dist, selfK);
        }
      }
    }
  }

  const crouchMelt =
    (1 - ss(17, 24, sk.pelvis.y - sk.pose.root.y)) * (1 - ss(0.2, 0.6, Math.abs(sk.pose.root.roll)));
  const legMelt = 0.7 + 3.6 * (1 - crouchMelt);
  const f0 = pFields[0];
  const f1 = pFields[1];
  const f2 = pFields[2];
  const f3 = pFields[3];
  const f4 = pFields[4];
  const f5 = pFields[5];
  const f6 = pFields[6];
  const f7 = pFields[7];
  const f8 = pFields[8];
  for (let i = 0; i < N; i += 1) {
    const dBody = f0[i];
    const dHead = f6[i];
    let d = smin(dBody, dHead, 4.0);
    let dl = smin(dBody, f1[i], legMelt);
    if (dl < d) d = dl;
    dl = smin(dBody, f2[i], legMelt);
    if (dl < d) d = dl;
    dl = smin(dBody, f3[i], legMelt);
    if (dl < d) d = dl;
    dl = smin(dBody, f4[i], legMelt);
    if (dl < d) d = dl;
    const dEars = f7[i] < f8[i] ? f7[i] : f8[i];
    const dHE = smin(dHead, dEars, 3.0);
    if (dHE < d) d = dHE;
    totalField[i] = unblurred[i] = smin(d, f5[i], 4.5);
  }

  blurField(totalField, gw, gh, 2, tmp);
  const tipL = project(sk.hp(sk.earLChain[10].x, sk.earLChain[10].y, sk.earLChain[10].z));
  const tipR = project(sk.hp(sk.earRChain[10].x, sk.earRChain[10].y, sk.earRChain[10].z));
  for (let r = 0, idx = 0; r < gh; r += 1) {
    const py = minY + r * gs;
    for (let c = 0; c < gw; c += 1, idx += 1) {
      const px = minX + c * gs;
      const d2 = Math.min((px - tipL.x) ** 2 + (py - tipL.y) ** 2, (px - tipR.x) ** 2 + (py - tipR.y) ** 2);
      if (d2 < 144) totalField[idx] = lerp(unblurred[idx], totalField[idx], ss(4, 12, Math.sqrt(d2)));
    }
  }

  const depthAt = (px: number, py: number, excludeMask = 0) =>
    analyticDepth(px, py, excludeMask, -1, caps, ells);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const pose = sk.pose;
  if (shadow) drawDynamicShadow(ctx, sk, pose);

  if (outline) {
    if (wearsHat) drawOutingCap3D(ctx, sk, outfitPal, true);
    const outLoops = traceIsoLoops(totalField, gw, gh, minX, minY, gs, SPEC.outline, 5);
    ctx.fillStyle = '#F6F6F3';
    fillLoops(ctx, outLoops);
    ctx.fill();
  }

  const bodyLoops = traceIsoLoops(totalField, gw, gh, minX, minY, gs, 0, 2);
  ctx.fillStyle = C.fur;
  fillLoops(ctx, bodyLoops);
  ctx.fill();

  ctx.save();
  fillLoops(ctx, bodyLoops);
  ctx.clip();

  // 3a. Clean pear-shaped light tummy
  const torsoMid2 = project(mixV(sk.pelvis, sk.chest, 0.54));
  const bellyNormal = sk.F.dir(V(0, -0.94, 0.34));
  const bellyFacing = bellyNormal.y * SE + bellyNormal.z * CE;
  const notBall = 1 - ss(0.75, 1.15, pose._earTip ?? 0);
  const bellyVis =
    notBall *
    Math.max(
      ss(0.52, 0.88, sk.up) * ss(-0.05, 0.35, sk.F.dir(V(0, 0, 1)).z * CE),
      ss(0.3, 0.6, bellyFacing)
    );

  if (bellyVis > 0.03) {
    const fwdDir = sk.F.dir(V(0, 0, 1));
    ctx.fillStyle = C.light;
    ctx.beginPath();
    ctx.ellipse(
      torsoMid2.x + fwdDir.x * 5.2,
      torsoMid2.y + 3.2,
      11.8 * bellyVis,
      13.8 * clamp(bellyVis + 0.25, 0.4, 1),
      0,
      0,
      TAU
    );
    ctx.fill();

    ctx.fillStyle = C.fur;
    for (const k of LEGS) {
      const L = sk.legs[k];
      const frontMask = L.isFront
        ? Math.max(ss(12, 24, L.paw.y - pose.root.y), 1 - ss(0.35, 0.55, sk.up))
        : 1;
      const knee2 = project(L.isFront ? mixV(L.hip, sk.chest, 0.22) : L.knee);
      const paw2 = project(L.paw);
      const foot2 = project(L.foot);
      const wOcc = notBall * frontMask * ss(-15, -7, foot2.depth - torsoMid2.depth);
      if (wOcc > 0.03) {
        drawCapsule2D(ctx, knee2, (L.isFront ? 5.2 : 9.4) * wOcc, paw2, 4.8 * wOcc);
        drawCapsule2D(ctx, paw2, 4.8 * wOcc, foot2, 5.0 * wOcc);
      }
    }
  }

  // 3a-vest. 3D Surface-Mapped Sleeveless Knit Vest (zero clipping!)
  if (vestPal) {
    const fTorso = pFields[0];
    const fVest = pFields[9];
    const fHem = pFields[10];
    const fCol = pFields[11];
    const tb = pBoxes[0];
    if (tb[0] <= tb[2] && tb[1] <= tb[3]) {
      const c0 = Math.max(0, tb[0] - 2);
      const c1 = Math.min(gw - 1, tb[2] + 2);
      const r0 = Math.max(0, tb[1] - 2);
      const r1 = Math.min(gh - 1, tb[3] + 2);
      const vBox: [number, number, number, number] = [c0, r0, c1, r1];

      const Fsp = sk.F.dir(V(0, 0, 1));
      const up = sk.up;
      const neckTop = bez(sk.chest, sk.neckCtl, sk.head, 0.45);
      const rawChord = nrm(sub(sk.chest, sk.pelvis), V(0, 1, 0));
      const Axis = nrm(mixV(rawChord, V(0, 1, 0), up * 0.84), V(0, 1, 0));
      const Lsp = Math.max(18, dot(sub(neckTop, sk.pelvis), Axis));
      const spineAt = (u: number) =>
        u <= 0.72
          ? bez(sk.pelvis, sk.mid, sk.chest, u / 0.72)
          : bez(sk.chest, sk.neckCtl, sk.head, ((u - 0.72) / 0.28) * 0.45);

      const forearms = (['legFL', 'legFR'] as const).map((k) => {
        const L = sk.legs[k];
        const raised = (pose[k]?.y || 0) > 4.5;
        const a2 = project(mixV(L.knee, L.paw, raised ? 0.1 : 0.45));
        const b2 = project(L.foot);
        const vx = b2.x - a2.x;
        const vy = b2.y - a2.y;
        return { a2, b2, vx, vy, invVV: 1 / (vx * vx + vy * vy + 1e-6), r: 5.5, raised };
      });

      for (let r = r0; r <= r1; r += 1) {
        const py = minY + r * gs;
        const row = r * gw;
        for (let c = c0; c <= c1; c += 1) {
          const idx = row + c;
          const dBase = Math.max(fTorso[idx] - 0.35, totalField[idx] + 0.15);
          if (dBase > 3.2) {
            fVest[idx] = dBase;
            fHem[idx] = 40;
            fCol[idx] = 40;
            continue;
          }
          const px = minX + c * gs;
          const zTorso = partSurfaceDepth(px, py, 0, caps, ells);
          const Px = px;
          const Py = -py * CE + zTorso * SE;
          const Pz = py * SE + zTorso * CE;

          const s =
            ((Px - sk.pelvis.x) * Axis.x + (Py - sk.pelvis.y) * Axis.y + (Pz - sk.pelvis.z) * Axis.z) /
            Lsp;
          const Csp = spineAt(clamp(s, 0, 1));
          const rx = Px - Csp.x;
          const ry = Py - Csp.y;
          const rz = Pz - Csp.z;
          const bellyDirY = -(1 - up);
          const f = clamp((rx * Fsp.x * up + ry * bellyDirY + rz * Fsp.z * up) / 14.5, -1.2, 1.2);

          const sBot = lerp(0.14, 0.08, up) + 0.13 * Math.max(0, f) * up;
          const sTop = lerp(1.14, 1.03, up) - 0.18 * Math.max(0, f) * up;
          let dv = Math.max(dBase, (sBot - s) * Lsp, (s - sTop) * Lsp);

          if (dv < 3.0) {
            for (let fi = 0; fi < 2; fi += 1) {
              const fa = forearms[fi];
              const tf = clamp(((px - fa.a2.x) * fa.vx + (py - fa.a2.y) * fa.vy) * fa.invVV, 0, 1);
              const dx = px - (fa.a2.x + fa.vx * tf);
              const dy = py - (fa.a2.y + fa.vy * tf);
              const d2 = dx * dx + dy * dy;
              if (d2 < (fa.r + 2.2) * (fa.r + 2.2)) {
                const zArm = lerp(fa.a2.depth, fa.b2.depth, tf) + Math.sqrt(Math.max(0, fa.r * fa.r - d2));
                if (zArm > zTorso + (fa.raised ? -2.4 : 1.2)) {
                  const cut = fa.r - Math.sqrt(d2);
                  if (cut > dv) dv = cut;
                }
              }
            }
            for (let pid = 3; pid <= 8; pid += 1) {
              const dp = pFields[pid][idx];
              if (dp < 2.2) {
                const zP = partSurfaceDepth(px, py, pid, caps, ells);
                const bias = pid === 3 || pid === 4 ? 2.4 : 0.45;
                if (zP > zTorso + bias) {
                  const cut = -dp + 0.2;
                  if (cut > dv) dv = cut;
                }
              }
            }
          }
          fVest[idx] = dv;
          fHem[idx] = Math.max(dv, (s - (sBot + 0.12)) * Lsp);
          fCol[idx] = Math.max(dv, (sTop - 0.11 - s) * Lsp);
        }
      }

      blurField(fVest, gw, gh, 1, tmp);
      blurField(fHem, gw, gh, 1, tmp);
      blurField(fCol, gw, gh, 1, tmp);
      const vestLoops = traceIsoLoops(fVest, gw, gh, minX, minY, gs, 0, 2, vBox);
      if (vestLoops.length > 0) {
        ctx.save();
        fillLoops(ctx, vestLoops);
        ctx.fillStyle = vestPal.body;
        ctx.fill();
        ctx.clip();

        const vGrad = ctx.createLinearGradient(minX + c0 * gs, minY + r0 * gs, minX + c1 * gs, minY + r1 * gs);
        vGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        vGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
        vGrad.addColorStop(1, 'rgba(110, 75, 25, 0.13)');
        ctx.fillStyle = vGrad;
        ctx.fill();

        ctx.save();
        ctx.strokeStyle = vestPal.rim;
        ctx.globalAlpha = 0.17;
        ctx.lineWidth = 1.05;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const mid2D = project(bez(sk.pelvis, sk.mid, sk.chest, 0.56));
        for (let row = -2; row <= 2; row += 1) {
          for (let col = -3; col <= 3; col += 1) {
            const sx = mid2D.x + col * 6.4 + (row % 2 ? 3.2 : 0);
            const sy = mid2D.y + row * 5.6;
            ctx.beginPath();
            ctx.moveTo(sx - 1.7, sy - 1.3);
            ctx.lineTo(sx, sy + 1.1);
            ctx.lineTo(sx + 1.7, sy - 1.3);
            ctx.stroke();
          }
        }
        ctx.restore();

        const hemLoops = traceIsoLoops(fHem, gw, gh, minX, minY, gs, 0, 2, vBox);
        if (hemLoops.length > 0) {
          ctx.save();
          fillLoops(ctx, hemLoops);
          ctx.fillStyle = vestPal.rib;
          ctx.fill();
          ctx.clip();
          ctx.strokeStyle = vestPal.rim;
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = 0.95;
          for (let rx = minX + c0 * gs; rx <= minX + c1 * gs; rx += 3.6) {
            ctx.beginPath();
            ctx.moveTo(rx, minY + r0 * gs);
            ctx.lineTo(rx, minY + r1 * gs);
            ctx.stroke();
          }
          ctx.restore();
        }

        const colLoops = traceIsoLoops(fCol, gw, gh, minX, minY, gs, 0, 2, vBox);
        if (colLoops.length > 0) {
          ctx.save();
          fillLoops(ctx, colLoops);
          ctx.fillStyle = vestPal.collar;
          ctx.fill();
          ctx.clip();
          ctx.strokeStyle = vestPal.rim;
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = 0.85;
          for (let rx = minX + c0 * gs; rx <= minX + c1 * gs; rx += 3.4) {
            ctx.beginPath();
            ctx.moveTo(rx, minY + r0 * gs);
            ctx.lineTo(rx, minY + r1 * gs);
            ctx.stroke();
          }
          ctx.restore();
        }

        const fVis = Fsp.y * SE + Fsp.z * CE;
        if (fVis > 0.14) {
          const btn2 = project(add(bez(sk.pelvis, sk.mid, sk.chest, 0.56), Fsp, 15.8));
          ctx.fillStyle = vestPal.collar;
          ctx.beginPath();
          ctx.arc(btn2.x, btn2.y, 2.65, 0, TAU);
          ctx.fill();
          ctx.fillStyle = vestPal.btn;
          ctx.beginPath();
          ctx.arc(btn2.x, btn2.y, 1.8, 0, TAU);
          ctx.fill();
          ctx.fillStyle = vestPal.collar;
          ctx.beginPath();
          ctx.arc(btn2.x - 0.55, btn2.y, 0.38, 0, TAU);
          ctx.arc(btn2.x + 0.55, btn2.y, 0.38, 0, TAU);
          ctx.fill();
        }

        ctx.strokeStyle = vestPal.rim;
        ctx.lineWidth = 1.4;
        fillLoops(ctx, vestLoops);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // 3b. Head & soft light lower-cheek patch
  const headDepth = project(sk.head).depth;
  let cachedHeadLoops: number[][] | null = null;
  if (headDepth > torsoMid2.depth - 9) {
    cachedHeadLoops = traceIsoLoops(pFields[6], gw, gh, minX, minY, gs, 0, 2, pBoxes[6]);
    ctx.save();
    fillLoops(ctx, cachedHeadLoops);
    ctx.fillStyle = C.fur;
    ctx.fill();
    ctx.clip();

    const hdFwd = sk.headAxes.z;
    const fVis = (hdFwd.y * SE + hdFwd.z * CE) * notBall;
    if (fVis > 0.02) {
      const chinC = project(sk.hp(0, -10.5, 11.5));
      const ckL = project(sk.hp(13.2, -8.2, 8.5));
      const ckR = project(sk.hp(-13.2, -8.2, 8.5));
      const noseBridge = project(sk.hp(0, -2.4, 19.5));
      ctx.fillStyle = C.light;
      ctx.beginPath();
      ctx.moveTo(ckR.x - 4, ckR.y + 7.5);
      ctx.quadraticCurveTo(ckR.x - 2.5, ckR.y - 4.2, (ckR.x + noseBridge.x) * 0.5, noseBridge.y + 0.6);
      ctx.quadraticCurveTo(noseBridge.x, noseBridge.y - 1.2, (ckL.x + noseBridge.x) * 0.5, noseBridge.y + 0.6);
      ctx.quadraticCurveTo(ckL.x + 2.5, ckL.y - 4.2, ckL.x + 4, ckL.y + 7.5);
      ctx.quadraticCurveTo(chinC.x, chinC.y + 8.5, ckR.x - 4, ckR.y + 7.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3c. Folded front-of-head ears & pink inner ears
  const earRenderList = [1, -1]
    .map((side) => {
      const chain = side > 0 ? sk.earLChain : sk.earRChain;
      const innerL: Proj2[] = [];
      const innerR: Proj2[] = [];
      const full: Array<[Proj2, number]> = [];
      let maxFace = 0;
      chain.forEach((vq, idx) => {
        const ca = Math.cos(vq.a);
        const sa = Math.sin(vq.a);
        const cb = Math.cos(vq.b);
        const sb = Math.sin(vq.b);
        const P3 = sk.hp(vq.x, vq.y, vq.z);
        const ax = sk.headAxes;
        const toW = (lx: number, ly: number, lz: number): Vec3 => ({
          x: ax.x.x * lx + ax.y.x * ly + ax.z.x * lz,
          y: ax.x.y * lx + ax.y.y * ly + ax.z.y * lz,
          z: ax.x.z * lx + ax.y.z * ly + ax.z.z * lz,
        });
        const eX = toW(cb, sb, 0);
        const eZ = toW(sb * sa, -cb * sa, ca);
        const twist = 0.48 * side;
        const faceN = nrm(add(add(V(0, 0, 0), eZ, Math.cos(twist)), eX, Math.sin(twist)));
        const fVal = faceN.y * SE + faceN.z * CE;
        full.push([project(P3), vq.hw * SPEC.headScale]);
        if (idx > 1 && idx < 10) {
          const openW =
            Math.pow(Math.sin(Math.PI * clamp((idx - 1) / 9.4, 0, 1)), 0.7) * 0.56 * ss(0.02, 0.4, fVal);
          maxFace = Math.max(maxFace, openW);
          const surf = add(add(P3, eZ, vq.th * Math.cos(twist)), eX, vq.hw * Math.sin(twist) * 0.68);
          const tang = add(add(V(0, 0, 0), eX, Math.cos(twist)), eZ, -Math.sin(twist));
          innerL.push(project(add(surf, tang, vq.hw * openW)));
          innerR.push(project(add(surf, tang, -vq.hw * openW)));
        }
      });
      return { depth: full[7][0].depth, poly: innerL.concat(innerR.reverse()), full, face: maxFace };
    })
    .sort((a, b) => a.depth - b.depth);

  earRenderList.forEach((er, idx) => {
    const foldedFront = er.depth > headDepth + 1.5;
    if ((idx === 1 && earRenderList[0].face >= 0.05) || foldedFront) {
      if (foldedFront) {
        ctx.fillStyle = C.rim;
        for (let i = 2; i < 10; i += 1) {
          const r0 = (er.full[i][1] + 0.9) * ss(-4, 2, er.full[i][0].depth - headDepth);
          const r1 = (er.full[i + 1][1] + 0.9) * ss(-4, 2, er.full[i + 1][0].depth - headDepth);
          if (r0 > 0.3 && r1 > 0.3) drawCapsule2D(ctx, er.full[i][0], r0, er.full[i + 1][0], r1);
        }
      }
      ctx.fillStyle = C.fur;
      for (let i = 2; i < 10; i += 1) {
        const r0 = er.full[i][1] * ss(-12, -4, er.full[i][0].depth - headDepth);
        const r1 = er.full[i + 1][1] * ss(-12, -4, er.full[i + 1][0].depth - headDepth);
        if (r0 > 0.2 && r1 > 0.2) drawCapsule2D(ctx, er.full[i][0], r0, er.full[i + 1][0], r1);
      }
    }
    if (er.face < 0.05 || er.poly.length < 4) return;
    ctx.fillStyle = C.pink;
    ctx.beginPath();
    const P = er.poly;
    const n = P.length;
    ctx.moveTo((P[n - 1].x + P[0].x) * 0.5, (P[n - 1].y + P[0].y) * 0.5);
    for (let i = 0; i < n; i += 1) {
      const q = P[(i + 1) % n];
      ctx.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + q.x) * 0.5, (P[i].y + q.y) * 0.5);
    }
    ctx.closePath();
    ctx.fill();
  });

  // 3c-paws. Raised front paws with crisp soft rim contour
  if (headDepth > torsoMid2.depth - 9) {
    for (const k of ['legFL', 'legFR'] as const) {
      const L = sk.legs[k];
      const isRaised = (pose[k]?.y || 0) > 12;
      const paw2 = project(L.paw);
      const foot2 = project(L.foot);
      const knee2 = project(L.knee);
      if (foot2.depth > headDepth + 3.6 || (isRaised && foot2.depth > torsoMid2.depth + 8.5)) {
        ctx.fillStyle = C.rim;
        drawCapsule2D(ctx, knee2, 5.8, paw2, 5.5);
        drawCapsule2D(ctx, paw2, 5.5, foot2, 5.7);
        ctx.fillStyle = C.fur;
        drawCapsule2D(ctx, knee2, 5.0, paw2, 4.7);
        drawCapsule2D(ctx, paw2, 4.7, foot2, 4.9);
      }
    }
  }

  // 3d. Round light tail puff
  const tTip2 = project(sk.tailTip);
  const tVis =
    notBall *
    ss(0, 5, tTip2.depth + 11 - depthAt(tTip2.x, tTip2.y, 1 << 5)) *
    ss(-17.5, -14, tTip2.depth - project(sk.pelvis).depth);
  if (tVis > 0.04) {
    ctx.fillStyle = C.light;
    ctx.beginPath();
    ctx.arc(tTip2.x, tTip2.y, 5.4 * tVis, 0, TAU);
    ctx.fill();
  }

  // 4. Subtle variable-width overlap rims
  ctx.fillStyle = C.rim;
  for (const partId of [1, 2, 3, 4, 6, 7, 8]) {
    const partLoops =
      partId === 6 && cachedHeadLoops
        ? cachedHeadLoops
        : traceIsoLoops(pFields[partId], gw, gh, minX, minY, gs, 0, 2, pBoxes[partId]);
    const excl =
      partId <= 5
        ? 1 << partId
        : partId === 6
        ? (1 << 6) | (1 << 7) | (1 << 8)
        : (1 << partId) | (1 << 6);
    const minGap = partId >= 7 ? 5.2 : partId === 6 ? 3.2 : 1.1;
    const maxGap = partId >= 7 ? 14.0 : partId === 6 ? 8.5 : 5.2;
    const maxW = partId === 6 ? 1.12 : partId >= 7 ? 1.0 : 1.25;

    for (const lp of partLoops) {
      const n = lp.length >> 1;
      const wArr = new Float32Array(n);
      const nxArr = new Float32Array(n);
      const nyArr = new Float32Array(n);
      let any = false;
      for (let i = 0; i < n; i += 1) {
        const im = (i - 2 + n) % n;
        const ip = (i + 2) % n;
        const tx = lp[ip * 2] - lp[im * 2];
        const ty = lp[ip * 2 + 1] - lp[im * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1;
        nxArr[i] = ty / tl;
        nyArr[i] = -tx / tl;
        const px = lp[i * 2];
        const py = lp[i * 2 + 1];
        const c = clamp(Math.round((px - minX) / gs), 0, gw - 1);
        const r = clamp(Math.round((py - minY) / gs), 0, gh - 1);
        const insideBody = -totalField[r * gw + c];
        if (insideBody <= 0.9) continue;
        const zSelf = analyticDepth(px, py, 0, partId, caps, ells);
        const zBehind = depthAt(px + nxArr[i] * 0.8, py + nyArr[i] * 0.8, excl);
        if (zBehind > -1e8 && zSelf > zBehind + minGap) {
          let w = ss(minGap, maxGap, zSelf - zBehind) * ss(0.9, 2.8, insideBody) * maxW;
          if (partId >= 7) {
            const earTip = partId === 7 ? tipL : tipR;
            w *= 1 - ss(6, 14, Math.hypot(px - earTip.x, py - earTip.y));
          }
          if (w > 0.08) {
            wArr[i] = w;
            any = true;
          }
        }
      }
      if (!any) continue;
      const smW = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        smW[i] = (wArr[(i - 1 + n) % n] + 2 * wArr[i] + wArr[(i + 1) % n]) * 0.25;
      }
      let start = 0;
      while (start < n && smW[start] > 0.08) start += 1;
      if (start === n) start = 0;
      ctx.beginPath();
      for (let s = 0; s < n; ) {
        if (smW[(start + s) % n] <= 0.08) {
          s += 1;
          continue;
        }
        let e = s;
        let arcLen = 0;
        let peak = 0;
        while (e < n && smW[(start + e) % n] > 0.08) {
          const u = (start + e) % n;
          const v = (u + 1) % n;
          arcLen += Math.hypot(lp[v * 2] - lp[u * 2], lp[v * 2 + 1] - lp[u * 2 + 1]);
          peak = Math.max(peak, smW[u]);
          e += 1;
        }
        if (arcLen > 8 && peak > 0.32) {
          for (let k = s; k < e; k += 1) {
            const u = (start + k) % n;
            if (k === s) ctx.moveTo(lp[u * 2], lp[u * 2 + 1]);
            else ctx.lineTo(lp[u * 2], lp[u * 2 + 1]);
          }
          for (let k = e - 1; k >= s; k -= 1) {
            const u = (start + k) % n;
            const w = smW[u];
            ctx.lineTo(lp[u * 2] - nxArr[u] * w, lp[u * 2 + 1] - nyArr[u] * w);
          }
          ctx.closePath();
        }
        s = e;
      }
      ctx.fill();
    }
  }

  if (!outline) {
    ctx.strokeStyle = C.rim;
    ctx.lineWidth = 1.4;
    fillLoops(ctx, bodyLoops);
    ctx.stroke();
  }

  // 5. Eyes, Pink Nose, Forehead Loading Spinner & Speech Mouth
  const eyes = pose.eyes;
  const wOpen = clamp(eyes.open == null ? 1 : eyes.open, 0, 1.25);
  const wHappy = clamp(eyes.happy || 0, 0, 1);
  const wDizzy = clamp(eyes.dizzy || 0, 0, 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const side of [1, -1]) {
    const ed = makeSkullDecal(
      sk,
      side * SPEC.eyeAz + clamp(eyes.lookX || 0, -1, 1) * 0.11,
      SPEC.eyeEl + clamp(eyes.lookY || 0, -1, 1) * 0.1,
      depthAt
    );
    const vis = ss(0.08, 0.26, ed(0, 0).f);
    if (vis <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = vis;

    if (wDizzy > 0.5) {
      const pts = [];
      const ph = (eyes.phase || 0) * side;
      const rMax = SPEC.eyeR + 0.5;
      for (let i = 0; i <= 36; i += 1) {
        const u = i / 36;
        const ang = u * TAU * 2.15 + ph;
        const rr = rMax * (0.06 + 0.94 * u);
        pts.push(ed(Math.cos(ang) * rr * side, Math.sin(ang) * rr));
      }
      ctx.strokeStyle = C.lid;
      ctx.lineWidth = SPEC.eyeW;
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        if (!p.ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.u, p.v);
          started = true;
        } else ctx.lineTo(p.u, p.v);
      }
      ctx.stroke();
    } else if (wHappy > 0.5) {
      const pts = [];
      for (let i = 0; i <= 14; i += 1) {
        const u = (i / 14) * 2 - 1;
        pts.push(ed(u * (SPEC.eyeR + 0.4), (1 - u * u) * 3.8 - 1.4));
      }
      ctx.strokeStyle = C.lid;
      ctx.lineWidth = SPEC.eyeW * 1.12;
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        if (!p.ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.u, p.v);
          started = true;
        } else ctx.lineTo(p.u, p.v);
      }
      ctx.stroke();
    } else if (wOpen < 0.14) {
      const pts = [];
      for (let i = 0; i <= 12; i += 1) {
        const u = (i / 12) * 2 - 1;
        pts.push(ed(u * (SPEC.eyeR + 0.2), -0.6 + (u * u - 1) * 1.3));
      }
      ctx.strokeStyle = C.lid;
      ctx.lineWidth = SPEC.eyeW;
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        if (!p.ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.u, p.v);
          started = true;
        } else ctx.lineTo(p.u, p.v);
      }
      ctx.stroke();
    } else {
      const rX = SPEC.eyeR;
      const rY = SPEC.eyeR * (0.12 + 0.88 * Math.min(1, wOpen));
      const drawEllDecal = (cx: number, cy: number, rx: number, ry: number, fill: string) => {
        const pts = [];
        for (let i = 0; i < 20; i += 1) {
          const a = (i / 20) * TAU;
          const pt = ed(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
          if (pt.ok) pts.push(pt);
        }
        if (pts.length > 4) {
          ctx.fillStyle = fill;
          ctx.beginPath();
          pts.forEach((p, i) => (i ? ctx.lineTo(p.u, p.v) : ctx.moveTo(p.u, p.v)));
          ctx.closePath();
          ctx.fill();
        }
      };
      drawEllDecal(0, 0, rX, rY, C.eye);
      const px = clamp(eyes.lookX || 0, -1, 1) * 1.45;
      const py = clamp(eyes.lookY || 0, -1, 1) * 1.15;
      drawEllDecal(px, py, rX * 0.72, rY * 0.72, C.pupil);
      drawEllDecal(px - rX * 0.26, py + rY * 0.28, rX * 0.23, rY * 0.23, '#FFFFFF');
      if (wOpen > 0.55) {
        drawEllDecal(px + rX * 0.24, py - rY * 0.24, rX * 0.11, rY * 0.11, 'rgba(255,255,255,0.88)');
      }
      const lidPts = [];
      for (let i = 0; i <= 14; i += 1) {
        const a = Math.PI * (0.08 + (0.84 * i) / 14);
        lidPts.push(ed(Math.cos(a) * (rX + 0.35), Math.sin(a) * (rY + 0.35)));
      }
      ctx.strokeStyle = C.lid;
      ctx.lineWidth = SPEC.eyeW * 0.8;
      ctx.beginPath();
      let started = false;
      for (const p of lidPts) {
        if (!p.ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(p.u, p.v);
          started = true;
        } else ctx.lineTo(p.u, p.v);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Pink Twitching Bunny Nose & Coral Speech Mouth
  const nd = makeSkullDecal(sk, 0, -0.14 + 0.04 * (pose._noseTwitch ?? 0), depthAt, 0.5);
  const noseVis = ss(0.05, 0.22, nd(0, 0).f);
  if (noseVis > 0.02) {
    ctx.save();
    ctx.globalAlpha = noseVis;
    const nPts = [
      nd(0, 1.35),
      nd(-2.5, 0.75),
      nd(-2.2, -0.7),
      nd(0, -1.9),
      nd(2.2, -0.7),
      nd(2.5, 0.75),
    ].filter((p) => p.ok);
    if (nPts.length >= 4) {
      ctx.fillStyle = C.nose;
      ctx.beginPath();
      nPts.forEach((p, i) => (i ? ctx.lineTo(p.u, p.v) : ctx.moveTo(p.u, p.v)));
      ctx.closePath();
      ctx.fill();
    }

    const mOpen = clamp(pose.mouth?.open || 0, 0, 0.65);
    if (mOpen > 0.08) {
      const md = makeSkullDecal(sk, 0, -0.28, depthAt, 0.85);
      const mw = lerp(1.7, 3.1, Math.sqrt(Math.min(1, mOpen)));
      const mh = 1.1 + 2.8 * mOpen;
      const mPts = [];
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * TAU;
        const pt = md(Math.cos(a) * mw, Math.sin(a) * mh);
        if (pt.ok) mPts.push(pt);
      }
      if (mPts.length >= 14) {
        ctx.fillStyle = C.mouth;
        ctx.beginPath();
        mPts.forEach((p, i) => (i ? ctx.lineTo(p.u, p.v) : ctx.moveTo(p.u, p.v)));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Forehead Loading Spinner (for Toilet Thinking & Board Waiting!)
  const spAlpha = pose.spinner?.alpha || 0;
  if (spAlpha > 0.02) {
    const sd = makeSkullDecal(sk, 0, 0.56, depthAt, 0.6);
    const sv = ss(0.05, 0.25, sd(0, 0).f) * spAlpha;
    if (sv > 0.02) {
      const [lightRgb, darkRgb] = C.spin;
      const ph = pose.spinner.phase || 0;
      ctx.save();
      ctx.globalAlpha = sv;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * TAU;
        const p0 = sd(Math.cos(ang) * 2.5, Math.sin(ang) * 2.5);
        const p1 = sd(Math.cos(ang) * 5.8, Math.sin(ang) * 5.8);
        if (!p0.ok || !p1.ok) continue;
        const tCol = frac((ang - ph) / TAU);
        const rr = Math.round(lerp(darkRgb[0], lightRgb[0], tCol));
        const gg = Math.round(lerp(darkRgb[1], lightRgb[1], tCol));
        const bb = Math.round(lerp(darkRgb[2], lightRgb[2], tCol));
        ctx.strokeStyle = `rgb(${rr},${gg},${bb})`;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.moveTo(p0.u, p0.v);
        ctx.lineTo(p1.u, p1.v);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore(); // End bodyLoops clip

  // 5b. 3D Coordinated Outing Cap (perched snugly between ears, unclipped!)
  if (wearsHat) {
    drawOutingCap3D(ctx, sk, outfitPal, false);
  }

  // 5c. Authentic Bunny-Held Food cradled right between both front paws!
  if (heldFood) {
    drawHeldBunnyFood(ctx, sk, heldFood, C);
  }

  // 6. Crisp Vector FX
  if (fx && pose.fx) {
    const fxd = pose.fx;
    const fxPh = fxd.phase || 0;
    const head2 = project(sk.head);

    const impL = fxd.impactL || 0;
    const impR = fxd.impactR || 0;
    const bothImp = impL > 0.01 && impR > 0.01;
    const impList: Array<[number, Vec3]> = bothImp
      ? [[Math.max(impL, impR), mixV(sk.legs.legFL.foot, sk.legs.legFR.foot, 0.5)]]
      : [
          [impL, sk.legs.legFL.foot],
          [impR, sk.legs.legFR.foot],
        ];
    const fwd3 = sk.F.dir(V(0, 0, 1));
    const fwdAng = Math.atan2(fwd3.x, fwd3.z);
    for (const [amt, foot3] of impList) {
      if (amt < 0.02) continue;
      ctx.save();
      ctx.globalAlpha = clamp(amt * 1.8, 0, 1);
      ctx.lineCap = 'round';
      const r0 = (bothImp ? 16 : 11) + (1 - amt) * 7;
      const rLen = (3 + 5 * amt) * (bothImp ? 1.15 : 1);
      for (const pass of [0, 1]) {
        ctx.beginPath();
        for (let g = -2; g <= 2; g += 1) {
          const ang = fwdAng + g * 0.62;
          const k = g & 1 ? 0.62 : 1;
          const sa = Math.sin(ang);
          const ca = Math.cos(ang);
          ctx.moveTo(foot3.x + sa * r0, (foot3.z + ca * r0) * SE - pose.root.y * CE);
          ctx.lineTo(
            foot3.x + sa * (r0 + rLen * k),
            (foot3.z + ca * (r0 + rLen * k)) * SE - pose.root.y * CE
          );
        }
        ctx.strokeStyle = pass ? '#2B2B2B' : '#F6F6F3';
        ctx.lineWidth = pass ? 2.0 : 4.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (fxd.zzz > 0.02) {
      for (let i = 0; i < 3; i += 1) {
        const n = (fxPh + i / 3) % 1;
        const alpha = ss(0, 0.16, n) * (1 - ss(0.72, 1, n)) * fxd.zzz;
        if (alpha < 0.02) continue;
        const sz = lerp(3.4, 6.4, n);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(head2.x + 14 + n * 13, head2.y - 18 - n * 28);
        ctx.rotate(-0.14 + 0.1 * Math.sin(n * 6));
        ctx.lineJoin = ctx.lineCap = 'round';
        const zPath = () => {
          ctx.beginPath();
          ctx.moveTo(-sz * 0.8, -sz);
          ctx.lineTo(sz * 0.8, -sz);
          ctx.lineTo(-sz * 0.8, sz);
          ctx.lineTo(sz * 0.8, sz);
        };
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 4.6;
        zPath();
        ctx.stroke();
        ctx.strokeStyle = '#3A3A3A';
        ctx.lineWidth = 2.0;
        zPath();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (fxd.purr > 0.02) {
      const midY = project(mixV(sk.chest, sk.head, 0.2)).y;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#8D8D8D';
      ctx.lineWidth = 1.5;
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i += 1) {
          const c = (fxPh * 2 + i * 0.5) % 1;
          const a = ss(0, 0.25, c) * (1 - ss(0.55, 1, c)) * fxd.purr;
          if (a < 0.02) continue;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(
            head2.x + s * 4,
            midY,
            26 + c * 9,
            s > 0 ? -0.28 : Math.PI - 0.28,
            s > 0 ? 0.28 : Math.PI + 0.28
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (fxd.hearts > 0.02) {
      for (let i = 0; i < 3; i += 1) {
        const n = (fxPh + i / 3) % 1;
        const a = ss(0, 0.15, n) * (1 - ss(0.7, 1, n)) * fxd.hearts;
        if (a < 0.02) continue;
        const dir = i === 1 ? -1 : 1;
        const sc = lerp(2.8, 5.0, ss(0, 0.5, n));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(head2.x + dir * (20 + 9 * n), head2.y - 16 - n * 30);
        ctx.rotate(0.15 * Math.sin(n * 8 + i));
        ctx.scale(sc, sc);
        const hPath = () => {
          ctx.beginPath();
          ctx.moveTo(0, 1);
          ctx.bezierCurveTo(-1.5, -0.05, -1.15, -1.15, -0.5, -1.05);
          ctx.bezierCurveTo(-0.2, -1, 0, -0.75, 0, -0.5);
          ctx.bezierCurveTo(0, -0.75, 0.2, -1, 0.5, -1.05);
          ctx.bezierCurveTo(1.15, -1.15, 1.5, -0.05, 0, 1);
          ctx.closePath();
        };
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 2.6 / sc;
        hPath();
        ctx.stroke();
        ctx.fillStyle = '#F07188';
        ctx.fill();
        ctx.restore();
      }
    }

    if (fxd.stars > 0.02) {
      for (let i = 0; i < 3; i += 1) {
        const ang = fxPh * TAU + (i * TAU) / 3;
        const sx = head2.x + Math.cos(ang) * 18;
        const sy = Math.min(head2.y, minY + 12) - 10 + Math.sin(ang) * 5.5;
        ctx.save();
        ctx.globalAlpha = fxd.stars;
        ctx.translate(sx, sy);
        ctx.rotate(ang * 0.5);
        const stPath = () => {
          ctx.beginPath();
          for (let k = 0; k < 8; k += 1) {
            const a = (k * Math.PI) / 4;
            const r = k % 2 === 0 ? 4.4 : 1.7;
            if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
        };
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 2.4;
        stPath();
        ctx.stroke();
        ctx.fillStyle = '#E8BE54';
        stPath();
        ctx.fill();
        ctx.restore();
      }
    }

    if ((fxd.bubbles || 0) > 0.02) {
      const pawMid2 = project(mixV(sk.legs.legFL.foot, sk.legs.legFR.foot, 0.5));
      for (let i = 0; i < 5; i += 1) {
        const n = (fxPh + i * 0.2) % 1;
        const a = ss(0, 0.18, n) * (1 - ss(0.74, 1, n)) * (fxd.bubbles || 0);
        if (a < 0.02) continue;
        const side = i % 2 === 0 ? 1 : -1;
        const rB = lerp(2.4, 4.8, n);
        const bx = pawMid2.x + side * (13.5 + i * 2.6 + n * 7.5 + Math.sin(n * 6 + i) * 2.5);
        const by = pawMid2.y - 2 - n * 28;
        ctx.save();
        ctx.globalAlpha = a;
        if (outline) {
          ctx.strokeStyle = '#F6F6F3';
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.arc(bx, by, rB, 0, TAU);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(220, 245, 255, 0.78)';
        ctx.strokeStyle = '#6CB4DC';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.arc(bx, by, rB, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bx - rB * 0.32, by - rB * 0.32, rB * 0.26, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    if ((fxd.sparkles || 0) > 0.02) {
      const offsets = [
        [-22, -18, 0],
        [23, -14, 0.33],
        [16, -34, 0.66],
      ];
      for (let i = 0; i < offsets.length; i += 1) {
        const [ox, oy, ph0] = offsets[i];
        const n = (fxPh * 1.5 + ph0) % 1;
        const sc = Math.sin(n * Math.PI) * (fxd.sparkles || 0);
        if (sc < 0.08) continue;
        ctx.save();
        ctx.translate(head2.x + ox, head2.y + oy);
        ctx.scale(sc, sc);
        const spPath = () => {
          ctx.beginPath();
          for (let k = 0; k < 8; k += 1) {
            const ang = (k * Math.PI) / 4;
            const r = k % 2 === 0 ? 5.2 : 1.6;
            if (k === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
            else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          }
          ctx.closePath();
        };
        ctx.lineJoin = 'round';
        if (outline) {
          ctx.strokeStyle = '#F6F6F3';
          ctx.lineWidth = 2.8;
          spPath();
          ctx.stroke();
        }
        ctx.fillStyle = '#F5C438';
        spPath();
        ctx.fill();
        ctx.restore();
      }
    }

    if (fxd.meow > 0.05) {
      const a = ss(0.05, 0.25, fxd.meow);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(head2.x + 22, head2.y - 16);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const ang = -0.5 + i * 0.48;
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 4, Math.sin(ang) * 4);
        ctx.lineTo(Math.cos(ang) * 11, Math.sin(ang) * 11);
        ctx.stroke();
        ctx.strokeStyle = '#E06880';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  ctx.restore();
  return sk;
}
