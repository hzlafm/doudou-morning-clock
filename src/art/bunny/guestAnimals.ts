import type { GardenGuestId } from '../../core/types';
import {
  add,
  bez,
  CE,
  clamp,
  clonePose,
  cross,
  DEG,
  dot,
  LEGS,
  len,
  lerp,
  mixV,
  nrm,
  project,
  SE,
  smin,
  ss,
  sub,
  TAU,
  V,
} from './rigEngine';
import type { Pose, Vec3 } from './types';

type LegKey = (typeof LEGS)[number];
type SpeciesGroup = 'cat' | 'dog' | 'pug' | 'dachshund' | 'hamster';

interface GuestPalette {
  species: SpeciesGroup;
  fur: string;
  rim: string;
  light: string;
  earFur: string;
  innerEar: string;
  nose: string;
  eye: string;
  pupil: string;
  lid: string;
  mouth: string;
  mask?: string;
  stripe?: string;
  tan?: string;
  pawTint?: string;
  whiskers?: string;
}

const GUEST_PALETTES: Record<GardenGuestId, GuestPalette> = {
  orange_cat: {
    species: 'cat',
    fur: '#F19442',
    rim: '#BA601D',
    light: '#FFF4DF',
    earFur: '#F19442',
    innerEar: '#FAD0BE',
    nose: '#DF6E7C',
    eye: '#FFF6DE',
    pupil: '#24140A',
    lid: '#542B12',
    mouth: '#B83F4F',
    stripe: '#C8651E',
    whiskers: 'rgba(130, 68, 24, 0.55)',
  },
  black_cat: {
    species: 'cat',
    fur: '#242228',
    rim: '#56515E',
    light: '#35323B',
    earFur: '#242228',
    innerEar: '#5E4750',
    nose: '#59424B',
    eye: '#F6C647',
    pupil: '#151218',
    lid: '#E9B93B',
    mouth: '#B64456',
    whiskers: 'rgba(218, 212, 224, 0.42)',
  },
  golden_dog: {
    species: 'dog',
    fur: '#E6B055',
    rim: '#B57A2D',
    light: '#FFF3D6',
    earFur: '#C88936',
    innerEar: '#B57A2D',
    nose: '#2C201B',
    eye: '#FFFFFF',
    pupil: '#1D1410',
    lid: '#4B2F18',
    mouth: '#C24A5C',
  },
  brown_dog: {
    species: 'dog',
    fur: '#9B6743',
    rim: '#623A22',
    light: '#F2D2A5',
    earFur: '#683D24',
    innerEar: '#56311B',
    nose: '#241814',
    eye: '#FFFFFF',
    pupil: '#1A120E',
    lid: '#3E2416',
    mouth: '#B84556',
    pawTint: '#F2D2A5',
  },
  pug_dog: {
    species: 'pug',
    fur: '#DFC8A6',
    rim: '#8A7053',
    light: '#F4E7CF',
    earFur: '#3E302A',
    innerEar: '#2E231E',
    mask: '#45352F',
    nose: '#1C1412',
    eye: '#FFFFFF',
    pupil: '#17110F',
    lid: '#2C211D',
    mouth: '#BC4458',
  },
  dachshund_dog: {
    species: 'dachshund',
    fur: '#332622',
    rim: '#5E483E',
    light: '#D48E48',
    earFur: '#2A1E1B',
    innerEar: '#49352E',
    tan: '#D48E48',
    pawTint: '#D48E48',
    nose: '#17110F',
    eye: '#FFFFFF',
    pupil: '#150F0D',
    lid: '#E9C28D',
    mouth: '#B84456',
  },
  hamster: {
    species: 'hamster',
    fur: '#F0BE73',
    rim: '#C89046',
    light: '#FFF8E8',
    earFur: '#E8B165',
    innerEar: '#F7C2CC',
    nose: '#E4748A',
    pawTint: '#F9CFD6',
    eye: '#FFFDF7',
    pupil: '#1B110B',
    lid: '#543318',
    mouth: '#C64C62',
  },
};

interface SpeciesMetrics {
  headScale: number;
  skull: readonly [number, number, number];
  cheek: readonly [number, number, number];
  cheekPos: readonly [number, number, number];
  muzzle?: readonly [number, number, number];
  muzzlePos?: readonly [number, number, number];
  rPel: readonly [number, number];
  rMid: readonly [number, number];
  rCh: readonly [number, number];
  rNeck: readonly [number, number];
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  legFrontR: number;
  legBackR: number;
  eyeAz: number;
  eyeEl: number;
  eyeR: number;
  eyeW: number;
}

const SPECIES_METRICS: Record<SpeciesGroup, SpeciesMetrics> = {
  cat: {
    headScale: 0.86,
    skull: [20.5, 18.8, 19.8],
    cheek: [8.4, 7.6, 8.6],
    cheekPos: [11.0, -7.2, 8.2],
    rPel: [15.8, 16.5],
    rMid: [15.0, 14.8],
    rCh: [13.5, 14.0],
    rNeck: [10.4, 11.4],
    thigh: 12.2,
    shin: 11.2,
    upper: 11.6,
    fore: 11.2,
    legFrontR: 5.5,
    legBackR: 8.8,
    eyeAz: 0.49,
    eyeEl: 0.08,
    eyeR: 5.4,
    eyeW: 1.55,
  },
  dog: {
    headScale: 0.87,
    skull: [20.8, 19.6, 20.6],
    cheek: [8.8, 8.0, 8.8],
    cheekPos: [10.8, -7.2, 7.5],
    muzzle: [9.2, 7.4, 10.6],
    muzzlePos: [0, -5.8, 18.6],
    rPel: [16.5, 17.4],
    rMid: [16.2, 15.8],
    rCh: [14.8, 15.2],
    rNeck: [11.6, 12.6],
    thigh: 11.8,
    shin: 10.8,
    upper: 11.2,
    fore: 10.8,
    legFrontR: 6.2,
    legBackR: 9.6,
    eyeAz: 0.48,
    eyeEl: 0.14,
    eyeR: 5.1,
    eyeW: 1.5,
  },
  pug: {
    headScale: 0.90,
    skull: [21.8, 20.0, 20.2],
    cheek: [9.4, 8.4, 9.2],
    cheekPos: [11.2, -7.4, 8.2],
    muzzle: [9.6, 6.8, 7.2],
    muzzlePos: [0, -5.5, 16.4],
    rPel: [18.2, 18.6],
    rMid: [18.6, 17.8],
    rCh: [16.8, 16.8],
    rNeck: [13.8, 14.5],
    thigh: 10.2,
    shin: 9.4,
    upper: 9.8,
    fore: 9.6,
    legFrontR: 6.4,
    legBackR: 9.8,
    eyeAz: 0.54,
    eyeEl: 0.12,
    eyeR: 5.7,
    eyeW: 1.55,
  },
  dachshund: {
    headScale: 0.84,
    skull: [19.4, 18.2, 20.0],
    cheek: [7.8, 7.2, 8.2],
    cheekPos: [9.6, -6.8, 7.2],
    muzzle: [8.0, 6.4, 11.4],
    muzzlePos: [0, -5.4, 18.8],
    rPel: [14.2, 15.0],
    rMid: [14.6, 14.2],
    rCh: [13.8, 14.2],
    rNeck: [10.4, 11.2],
    thigh: 8.6,
    shin: 7.8,
    upper: 8.2,
    fore: 8.0,
    legFrontR: 5.5,
    legBackR: 8.0,
    eyeAz: 0.48,
    eyeEl: 0.14,
    eyeR: 5.0,
    eyeW: 1.45,
  },
  hamster: {
    headScale: 0.88,
    skull: [21.6, 19.6, 20.4],
    cheek: [11.6, 9.6, 10.4],
    cheekPos: [12.4, -7.8, 8.4],
    rPel: [19.6, 20.4],
    rMid: [21.0, 19.8],
    rCh: [17.4, 17.6],
    rNeck: [15.4, 16.0],
    thigh: 8.5,
    shin: 7.6,
    upper: 8.2,
    fore: 7.8,
    legFrontR: 5.2,
    legBackR: 8.6,
    eyeAz: 0.50,
    eyeEl: 0.14,
    eyeR: 4.8,
    eyeW: 1.4,
  },
};

function adaptGuestProportions(raw: Pose, species: SpeciesGroup): Pose {
  const p = clonePose(raw);
  const Q = p.pelvis;
  const C = p.chest;
  const H = p.head;
  const dx = H.x - C.x;
  const dy = H.y - C.y;
  const dz = H.z - C.z;
  const dcy = C.y - Q.y;

  if (species === 'cat') {
    Q.y = 2.0 + 0.94 * Q.y;
    C.y = Q.y + 0.96 * dcy;
    Q.z *= 0.94;
    C.z *= 0.94;
    H.x = C.x + 0.92 * dx;
    H.y = C.y + 0.92 * dy;
    H.z = C.z + 0.88 * dz;
  } else if (species === 'dog') {
    Q.y = 1.5 + 0.92 * Q.y;
    C.y = Q.y + 0.92 * dcy;
    Q.z *= 0.96;
    C.z *= 0.96;
    H.x = C.x + 0.92 * dx;
    H.y = C.y + 0.88 * dy;
    H.z = C.z + 0.90 * dz;
  } else if (species === 'pug') {
    Q.y = 2.5 + 0.78 * Q.y;
    C.y = Q.y - 0.5 + 0.86 * dcy;
    Q.z *= 0.76;
    C.z *= 0.78;
    H.x = C.x + 0.86 * dx;
    H.y = C.y + 0.78 * dy;
    H.z = C.z + 0.72 * dz + 1.5;
  } else if (species === 'dachshund') {
    Q.y = 1.0 + 0.68 * Q.y;
    C.y = Q.y + 0.78 * dcy;
    Q.z = Q.z * 1.32 - 3.5;
    C.z = C.z * 1.32 + 3.5;
    H.x = C.x + 0.9 * dx;
    H.y = C.y + 0.76 * dy;
    H.z = C.z + 0.86 * dz + 2.0;
    p.legFL.z += 5.0;
    p.legFR.z += 5.0;
    p.legBL.z -= 5.0;
    p.legBR.z -= 5.0;
  } else {
    // Hamster: adorable round chubby teardrop silhouette
    Q.y = 4.0 + 0.66 * Q.y;
    C.y = Q.y - 2.2 + 0.78 * dcy;
    Q.z *= 0.58;
    C.z *= 0.60;
    H.x = C.x + 0.76 * dx;
    H.y = C.y + 0.66 * dy;
    H.z = C.z + 0.56 * dz + 3.2;
    p.legFL.z *= 0.75;
    p.legFR.z *= 0.75;
    p.legBL.z *= 0.75;
    p.legBR.z *= 0.75;
  }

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
    const st = Math.min(dist / maxL, 1.65);
    l1 *= st;
    l2 *= st;
    if (dist > maxL * 1.65) {
      end = add(hip, diff, (maxL * 1.65) / dist);
      diff = sub(end, hip);
      dist = maxL * 1.65;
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

interface LegSolved {
  side: number;
  isFront: boolean;
  hip: Vec3;
  knee: Vec3;
  paw: Vec3;
  foot: Vec3;
  dir: Vec3;
}

interface GuestSkeleton {
  species: SpeciesGroup;
  metrics: SpeciesMetrics;
  pose: Pose;
  F: RootFrame;
  pelvis: Vec3;
  chest: Vec3;
  mid: Vec3;
  neckCtl: Vec3;
  head: Vec3;
  headAxes: { x: Vec3; y: Vec3; z: Vec3 };
  hp: (lx: number, ly: number, lz: number) => Vec3;
  legs: Record<LegKey, LegSolved>;
  tailPts: Vec3[];
  tailRads: number[];
  earLBase: Vec3;
  earLTip: Vec3;
  earRBase: Vec3;
  earRTip: Vec3;
  up: number;
  spLen: number;
}

function solveGuestSkeleton(rawPose: Pose, species: SpeciesGroup): GuestSkeleton {
  const m = SPECIES_METRICS[species];
  const pose = adaptGuestProportions(rawPose, species);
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
  const archAmt = clamp(1.2 + (28 - spLen) * 0.25, -1.5, 6);
  const midL = add(mixV(pelL, chL, 0.5), arch, archAmt);

  const floorClear = 7.5 - Math.min(F.pt(pelL).y - pose.root.y, F.pt(chL).y - pose.root.y);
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
  const hs = m.headScale;
  const headAxes = {
    x: F.vec(hRot(hs, 0, 0)),
    y: F.vec(hRot(0, hs, 0)),
    z: F.vec(hRot(0, 0, hs)),
  };
  const head = F.pt(V(hd.x, hd.y, hd.z));
  const headRadiusY = Math.hypot(
    headAxes.x.y * m.skull[0],
    headAxes.y.y * m.skull[1],
    headAxes.z.y * m.skull[2]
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
    return add(add(V(base.x, base.y + rx * s + ry * c, base.z), right, rx * c - ry * s), fwd, fwdOff);
  };

  const legs = {} as Record<LegKey, LegSolved>;
  const buildLeg = (key: LegKey, side: number, isFront: boolean, lp: Pose['legFL']) => {
    const hipL = isFront
      ? hipOffset(chL, side, species === 'hamster' ? 9.5 : 8.2, 4.8 + up, 1 + 8.5 * up, pose.chest.roll || 0)
      : hipOffset(pelL, side, species === 'hamster' ? 10.5 : 8.8 + 1.8 * up, 4.8 - 3.6 * up, 2.2 * up, pose.pelvis.roll || 0);
    const lift = ss(4, 16, lp.y);
    const curl = clamp(lp.curl || 0, 0, 1);
    const restFootDir = nrm(add(V(0.08 * side, 0, 1), fwd, 0.6));
    const ankleTarget = V(lp.x, lp.y + 4.2, lp.z);
    const legAxis = nrm(sub(ankleTarget, hipL), V(0, -1, 0));
    const kneeCross = cross(legAxis, right);
    const sign = isFront ? -1 : 1;
    const bendHint = add(
      add(
        V(kneeCross.x * sign, kneeCross.y * sign, kneeCross.z * sign),
        isFront ? V(0, 1, 0) : fwd,
        0.65 * sign * Math.pow(dot(legAxis, right), 2)
      ),
      right,
      0.24 * side
    );
    const ik = isFront
      ? solveIK(hipL, ankleTarget, m.upper, m.fore, bendHint)
      : solveIK(hipL, ankleTarget, m.thigh, m.shin, bendHint);
    const shinDir = nrm(add(nrm(sub(ik.paw, ik.knee), V(0, -1, 0)), fwd, isFront ? 0.85 : 0));
    let footDir = nrm(mixV(restFootDir, shinDir, lift * 0.82), restFootDir);
    footDir = nrm(mixV(footDir, V(0, -1, -0.25), curl * 0.78), restFootDir);
    const footL = add(ik.paw, footDir, species === 'hamster' ? 1.4 : 2.1);
    footL.y -= 0.2;
    legs[key] = {
      side,
      isFront,
      hip: F.pt(hipL),
      knee: F.pt(ik.knee),
      paw: F.pt(ik.paw),
      foot: F.pt(footL),
      dir: F.dir(footDir),
    };
  };
  buildLeg('legFL', 1, true, pose.legFL);
  buildLeg('legFR', -1, true, pose.legFR);
  buildLeg('legBL', 1, false, pose.legBL);
  buildLeg('legBR', -1, false, pose.legBR);

  // Species-specific articulated tails
  const tailRootL = add(add(pelL, spDir, -8.5 - up), fwd, -2.5 - 4.5 * up);
  const backDir = nrm(V(-fwd.x, 0.28, -fwd.z));
  const wag = Math.sin((pose.tail.phase || 0) * 2.2) * (0.28 + Math.abs(pose.tail.wave || 0) * 0.45) + (pose.tail.side || 0) * 0.55;
  const liftAngle = clamp((pose.tail.lift ?? 35 * DEG) * 0.85, -0.35, 1.45);
  const tailPts: Vec3[] = [];
  const tailRads: number[] = [];

  if (species === 'cat') {
    const segs = 6;
    let cur = tailRootL;
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      tailPts.push(F.pt(cur));
      tailRads.push(lerp(4.6, 3.1, t));
      const pitch = lerp(liftAngle * 0.55, liftAngle + 0.65, t) + Math.sin(t * Math.PI * 1.4 + (pose.tail.phase || 0)) * 0.22;
      const sway = wag * (0.4 + 0.9 * t) + Math.sin((pose.tail.phase || 0) + t * 2.8) * 0.25;
      const stepDir = nrm(
        add(add(add(V(0, 0, 0), backDir, Math.cos(pitch)), V(0, 1, 0), Math.sin(pitch) + 0.35 * t), right, sway)
      );
      cur = add(cur, stepDir, 6.2);
    }
  } else if (species === 'pug') {
    // Adorable curled cinnamon-roll tail perched above the rump
    const base = add(tailRootL, V(0, 4.0, 2.0));
    for (let i = 0; i <= 5; i += 1) {
      const ang = lerp(-0.4, Math.PI * 1.55, i / 5);
      const rLoop = 5.4;
      const ptL = add(
        add(add(base, backDir, Math.cos(ang) * rLoop * 0.85 - 2.2), V(0, 1, 0), 3.6 + Math.sin(ang) * rLoop * 0.78),
        right,
        wag * 2.2 + 1.8 * Math.sin(i * 0.7)
      );
      tailPts.push(F.pt(ptL));
      tailRads.push(lerp(3.9, 2.7, i / 5));
    }
  } else if (species === 'hamster') {
    // Tiny cute stubby puff tail
    tailPts.push(F.pt(tailRootL), F.pt(add(tailRootL, backDir, 4.6)));
    tailRads.push(4.4, 4.6);
  } else {
    // Friendly wagging dog tail (fluffy for golden/brown, sleek for dachshund)
    const isDach = species === 'dachshund';
    const segs = 5;
    const stepLen = isDach ? 4.4 : 5.4;
    let cur = tailRootL;
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      tailPts.push(F.pt(cur));
      tailRads.push(isDach ? lerp(4.0, 2.4, t) : lerp(5.0, 4.2 + Math.sin(t * Math.PI) * 1.6, t));
      const pitch = lerp(0.55, 1.05, t);
      const sway = wag * (0.65 + 1.15 * t);
      const stepDir = nrm(
        add(add(add(V(0, 0, 0), backDir, Math.cos(pitch)), V(0, 1, 0), Math.sin(pitch)), right, sway)
      );
      cur = add(cur, stepDir, stepLen);
    }
  }

  // Ear anchor vectors (used for cat pointed ears, dog floppy ears, or hamster round ears)
  const earPitch = clamp((pose.earL.pitch + pose.earR.pitch) * 0.5, -0.5, 1.2);
  let earLBase: Vec3;
  let earLTip: Vec3;
  let earRBase: Vec3;
  let earRTip: Vec3;

  if (species === 'cat') {
    earLBase = hp(11.0, 12.2, -1.5);
    earLTip = hp(14.5 + pose.earL.splay * 3.5, 28.5 - earPitch * 4.5, -2.5 - earPitch * 4.0);
    earRBase = hp(-11.0, 12.2, -1.5);
    earRTip = hp(-14.5 - pose.earR.splay * 3.5, 28.5 - earPitch * 4.5, -2.5 - earPitch * 4.0);
  } else if (species === 'hamster') {
    earLBase = hp(13.5, 13.5, -1.0);
    earLTip = hp(16.0, 19.2, -1.5);
    earRBase = hp(-13.5, 13.5, -1.0);
    earRTip = hp(-16.0, 19.2, -1.5);
  } else {
    // Floppy dog ears hanging naturally beside the cheeks!
    const droop = species === 'pug' ? 11.5 : species === 'dachshund' ? 20.5 : 17.5;
    const flare = clamp(earPitch * 2.8 + Math.abs(pose.head.roll) * 4.0, -2, 6);
    earLBase = hp(14.5, 10.2, 0.5);
    earLTip = hp(18.5 + flare, 10.2 - droop, 2.5 - earPitch * 2.5);
    earRBase = hp(-14.5, 10.2, 0.5);
    earRTip = hp(-18.5 - flare, 10.2 - droop, 2.5 - earPitch * 2.5);
  }

  return {
    species,
    metrics: m,
    pose,
    F,
    pelvis: F.pt(pelL),
    chest: F.pt(chL),
    mid: F.pt(midL),
    neckCtl: F.pt(add(chL, spDir, 5.5)),
    head,
    headAxes,
    hp,
    legs,
    tailPts,
    tailRads,
    earLBase,
    earLTip,
    earRBase,
    earRTip,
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

function buildGuestPrimitives(sk: GuestSkeleton): { caps: Cap2D[]; ells: Ell2D[] } {
  const caps: Cap2D[] = [];
  const ells: Ell2D[] = [];
  const m = sk.metrics;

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
  const stretchK = clamp(Math.pow(28 / Math.max(sk.spLen, 8), 0.2), 0.94, 1.1);
  const rPel = lerp(m.rPel[0], m.rPel[1], up) * stretchK;
  const rMid = lerp(m.rMid[0], m.rMid[1], up) * stretchK;
  const rCh = lerp(m.rCh[0], m.rCh[1], up) * stretchK;
  const rNeck = lerp(m.rNeck[0], m.rNeck[1], up);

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

  LEGS.forEach((k, idx) => {
    const L = sk.legs[k];
    const pid = 1 + idx;
    const root = mixV(L.hip, L.isFront ? sk.chest : sk.pelvis, 0.22);
    const ctl = V(
      L.knee.x * 1.7 - (L.hip.x + L.paw.x) * 0.35,
      L.knee.y * 1.7 - (L.hip.y + L.paw.y) * 0.35,
      L.knee.z * 1.7 - (L.hip.z + L.paw.z) * 0.35
    );
    const r0 = L.isFront ? m.legFrontR : lerp(m.legBackR, m.legBackR + 1.6, up);
    const r1 = L.isFront ? m.legFrontR * 0.84 : lerp(m.legBackR * 0.78, m.legBackR * 0.92, up);
    const r2 = sk.species === 'hamster' ? 3.8 : 4.4;
    const pts: Vec3[] = [];
    const rads: number[] = [];
    for (let i = 0; i <= 5; i += 1) {
      const t = i / 5;
      pts.push(bez(root, ctl, L.paw, t));
      rads.push((1 - t) * (1 - t) * r0 + 2 * t * (1 - t) * r1 + t * t * r2);
    }
    addCapChain(pid, pts, rads);
    const fSide = nrm(cross(V(0, 1, 0), L.dir), V(1, 0, 0));
    const fw = sk.species === 'hamster' ? 4.0 : 4.7;
    const fl = sk.species === 'hamster' ? 4.8 : 6.0;
    ells.push(
      makeEll2D(
        pid,
        L.foot,
        add(V(0, 0, 0), fSide, fw),
        V(0, 3.8, 0),
        add(V(0, 0, 0), L.dir, fl)
      )
    );
  });

  // Tail (part 5)
  addCapChain(5, sk.tailPts, sk.tailRads);

  // Head + cheeks + optional protruding 3D dog muzzle (part 6)
  const ax = sk.headAxes;
  const S = m.skull;
  const CK = m.cheek;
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
        sk.hp(s * m.cheekPos[0], m.cheekPos[1], m.cheekPos[2]),
        add(V(0, 0, 0), ax.x, CK[0]),
        add(V(0, 0, 0), ax.y, CK[1]),
        add(V(0, 0, 0), ax.z, CK[2])
      )
    );
  }
  if (m.muzzle && m.muzzlePos) {
    ells.push(
      makeEll2D(
        6,
        sk.hp(m.muzzlePos[0], m.muzzlePos[1], m.muzzlePos[2]),
        add(V(0, 0, 0), ax.x, m.muzzle[0]),
        add(V(0, 0, 0), ax.y, m.muzzle[1]),
        add(V(0, 0, 0), ax.z, m.muzzle[2])
      )
    );
  }

  // Ears (part 7 = Left, part 8 = Right)
  if (sk.species === 'cat') {
    addCapChain(7, [sk.earLBase, mixV(sk.earLBase, sk.earLTip, 0.52), sk.earLTip], [7.6, 5.1, 2.2]);
    addCapChain(8, [sk.earRBase, mixV(sk.earRBase, sk.earRTip, 0.52), sk.earRTip], [7.6, 5.1, 2.2]);
  } else if (sk.species === 'hamster') {
    ells.push(
      makeEll2D(7, sk.earLTip, add(V(0, 0, 0), ax.x, 6.2), add(V(0, 0, 0), ax.y, 6.2), add(V(0, 0, 0), ax.z, 3.8)),
      makeEll2D(8, sk.earRTip, add(V(0, 0, 0), ax.x, 6.2), add(V(0, 0, 0), ax.y, 6.2), add(V(0, 0, 0), ax.z, 3.8))
    );
  } else {
    const rTop = sk.species === 'pug' ? 6.2 : 6.6;
    const rMidEar = sk.species === 'dachshund' ? 6.4 : sk.species === 'pug' ? 5.6 : 6.2;
    const rTip = sk.species === 'pug' ? 4.4 : 5.4;
    addCapChain(7, [sk.earLBase, mixV(sk.earLBase, sk.earLTip, 0.55), sk.earLTip], [rTop, rMidEar, rTip]);
    addCapChain(8, [sk.earRBase, mixV(sk.earRBase, sk.earRTip, 0.55), sk.earRTip], [rTop, rMidEar, rTip]);
  }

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

const GUEST_POOL = {
  cap: 0,
  pFields: [] as Float32Array[],
  total: new Float32Array(0),
  tmp: new Float32Array(0),
  nextEdge: new Int32Array(0),
  ensure(N: number) {
    if (N > this.cap) {
      const sz = Math.ceil(N * 1.35);
      this.cap = sz;
      this.pFields = Array.from({ length: 9 }, () => new Float32Array(sz));
      this.total = new Float32Array(sz);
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
  smoothPasses = 2,
  box: [number, number, number, number] | null = null
): number[][] {
  const cMin = box ? Math.max(0, box[0] - 1) : 0;
  const rMin = box ? Math.max(0, box[1] - 1) : 0;
  const cMax = box ? Math.min(gw - 2, box[2] + 1) : gw - 2;
  const rMax = box ? Math.min(gh - 2, box[3] + 1) : gh - 2;
  const nextEdge = GUEST_POOL.nextEdge;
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
    if (pts.length >= 10) {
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

function makeSkullDecal(
  sk: GuestSkeleton,
  az: number,
  el: number,
  depthAt: (px: number, py: number, excludeMask?: number) => number,
  lift = 0.5
) {
  const S = sk.metrics.skull;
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
    const ok = f > 0.02 && p2.depth + 3.8 > depthAt(p2.x, p2.y, (1 << 6) | (1 << 7) | (1 << 8));
    return { u: p2.x, v: p2.y, f, ok };
  };
}

export interface DrawGuestAnimalOptions {
  x: number;
  y: number;
  scale?: number;
  guestId: GardenGuestId;
  shadow?: boolean;
  fx?: boolean;
}

/**
 * Renders any of the 7 storybook garden guest animals onto a 2D canvas
 * using the exact shared Pose skeleton & live 3D camera elevation lockstep.
 */
export function drawGuestAnimal(
  ctx: CanvasRenderingContext2D,
  rawPose: Pose,
  opts: DrawGuestAnimalOptions
): void {
  const { x, y, scale = 1.6, guestId, shadow = false, fx = true } = opts;
  const pal = GUEST_PALETTES[guestId] ?? GUEST_PALETTES.orange_cat;
  const sk = solveGuestSkeleton(rawPose, pal.species);
  const { caps, ells } = buildGuestPrimitives(sk);

  let minX = 1e9;
  let minY = 1e9;
  let maxX = -1e9;
  let maxY = -1e9;
  const margin = 13;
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

  const gs = clamp(1.9 / Math.max(0.85, scale * 0.85), 1.0, 1.55);
  const gw = Math.ceil((maxX - minX) / gs) + 2;
  const gh = Math.ceil((maxY - minY) / gs) + 2;
  const N = gw * gh;
  GUEST_POOL.ensure(N);

  const pFields = GUEST_POOL.pFields;
  for (let p = 0; p < 9; p += 1) pFields[p].fill(40, 0, N);
  const pBoxes: Array<[number, number, number, number]> = Array.from({ length: 9 }, () => [
    gw - 1,
    gh - 1,
    0,
    0,
  ]);
  const totalField = GUEST_POOL.total;
  const tmp = GUEST_POOL.tmp;

  for (let ci = 0; ci < caps.length; ci += 1) {
    const cp = caps[ci];
    const f = pFields[cp.part];
    const pad = Math.max(cp.rA, cp.rB) + 6.0;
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
    const smoothK = cp.part === 0 || cp.part === 5 ? 2.2 : 1.0;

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
        f[idx] = smoothK > 1.2 ? smin(f[idx], dist, smoothK) : dist < f[idx] ? dist : f[idx];
      }
    }
  }

  for (let ei = 0; ei < ells.length; ei += 1) {
    const el = ells[ei];
    const f = pFields[el.part];
    const c0 = Math.max(0, Math.floor((el.cx - el.rx - 6.0 - minX) / gs));
    const c1 = Math.min(gw - 1, Math.ceil((el.cx + el.rx + 6.0 - minX) / gs));
    const r0 = Math.max(0, Math.floor((el.cy - el.ry - 6.0 - minY) / gs));
    const r1 = Math.min(gh - 1, Math.ceil((el.cy + el.ry + 6.0 - minY) / gs));
    const pb = pBoxes[el.part];
    if (c0 < pb[0]) pb[0] = c0;
    if (r0 < pb[1]) pb[1] = r0;
    if (c1 > pb[2]) pb[2] = c1;
    if (r1 > pb[3]) pb[3] = r1;
    const selfK = el.part === 6 ? 3.0 : 1.5;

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

  const f0 = pFields[0];
  const f1 = pFields[1];
  const f2 = pFields[2];
  const f3 = pFields[3];
  const f4 = pFields[4];
  const f5 = pFields[5];
  const f6 = pFields[6];
  const f7 = pFields[7];
  const f8 = pFields[8];
  const earMelt = pal.species === 'cat' ? 2.4 : 2.8;
  for (let i = 0; i < N; i += 1) {
    const dBody = f0[i];
    const dHead = f6[i];
    let d = smin(dBody, dHead, 3.8);
    let dl = smin(dBody, f1[i], 3.0);
    if (dl < d) d = dl;
    dl = smin(dBody, f2[i], 3.0);
    if (dl < d) d = dl;
    dl = smin(dBody, f3[i], 3.0);
    if (dl < d) d = dl;
    dl = smin(dBody, f4[i], 3.0);
    if (dl < d) d = dl;
    const dEars = f7[i] < f8[i] ? f7[i] : f8[i];
    const dHE = smin(dHead, dEars, earMelt);
    if (dHE < d) d = dHE;
    totalField[i] = smin(d, f5[i], 3.6);
  }
  blurField(totalField, gw, gh, 2, tmp);

  const depthAt = (px: number, py: number, excludeMask = 0) =>
    analyticDepth(px, py, excludeMask, -1, caps, ells);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (shadow) {
    const sc = sk.pose.shadow?.scale ?? 1;
    const c2 = project(mixV(sk.pelvis, sk.chest, 0.5));
    ctx.save();
    ctx.fillStyle = 'rgba(42, 28, 22, 0.14)';
    ctx.beginPath();
    ctx.ellipse(c2.x, 4, 28 * sc, 28 * SE * sc, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  const bodyLoops = traceIsoLoops(totalField, gw, gh, minX, minY, gs, 0, 2);
  ctx.fillStyle = pal.fur;
  fillLoops(ctx, bodyLoops);
  ctx.fill();

  ctx.save();
  fillLoops(ctx, bodyLoops);
  ctx.clip();

  const torsoMid2 = project(mixV(sk.pelvis, sk.chest, 0.52));
  const head2 = project(sk.head);
  const hdFwd = sk.headAxes.z;
  const fVis = hdFwd.y * SE + hdFwd.z * CE;

  // 1. Front-facing-only light belly / chest patch (never bleeds onto back when turned away!)
  const fwdDir = sk.F.dir(V(0, 0, 1));
  const bellyNormal = sk.F.dir(V(0, -0.92, 0.38));
  const bellyFacing = bellyNormal.y * SE + bellyNormal.z * CE;
  const bellyVis = Math.max(
    ss(0.42, 0.85, sk.up) * ss(0.02, 0.36, fwdDir.z * CE),
    ss(0.28, 0.58, bellyFacing),
    ss(0.18, 0.52, fwdDir.z * CE) * 0.88
  );
  if (bellyVis > 0.05 && pal.species !== 'pug' && guestId !== 'black_cat') {
    ctx.fillStyle = pal.light;
    const chest2 = project(mixV(sk.chest, sk.pelvis, pal.species === 'hamster' ? 0.52 : 0.32));
    const rx = pal.species === 'hamster' ? 14.5 : pal.species === 'dachshund' ? 9.6 : 10.6;
    const ry = pal.species === 'hamster' ? 15.0 : 12.2;
    ctx.beginPath();
    ctx.ellipse(chest2.x + fwdDir.x * 5.2, chest2.y + 4.5, rx * clamp(bellyVis, 0.12, 1), ry * clamp(bellyVis + 0.15, 0.2, 1), 0, 0, TAU);
    ctx.fill();
  }

  // 2. Orange tabby dorsal stripes
  if (pal.stripe) {
    ctx.fillStyle = pal.stripe;
    for (const u of [0.24, 0.48, 0.72]) {
      const sp3 = bez(sk.pelvis, sk.mid, sk.chest, u);
      const sp2 = project(add(sp3, V(0, 11, 0)));
      ctx.beginPath();
      ctx.ellipse(sp2.x, sp2.y, 3.2, 8.6, 0.15, 0, TAU);
      ctx.fill();
    }
  }

  // 3. Cute paw socks — depth-tested so far-side paws occluded behind the torso never bleed onto the flank!
  if (pal.pawTint) {
    ctx.fillStyle = pal.pawTint;
    LEGS.forEach((k, idx) => {
      const p2 = project(sk.legs[k].foot);
      const behind = depthAt(p2.x, p2.y, 1 << (1 + idx));
      if (p2.depth + 2.2 > behind) {
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, pal.species === 'hamster' ? 4.2 : 4.6, 0, TAU);
        ctx.fill();
      }
    });
  }

  // 3b. Subtle curled tail accent for pug so cinnamon-roll tail pops cleanly even from behind
  if (pal.species === 'pug' && sk.tailPts.length >= 4) {
    const tailDepth = project(sk.tailPts[3]).depth;
    if (tailDepth + 4.0 >= torsoMid2.depth - 2.0) {
      ctx.save();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      sk.tailPts.forEach((pt, idx) => {
        const p2 = project(pt);
        if (idx === 0) ctx.moveTo(p2.x, p2.y);
        else ctx.lineTo(p2.x, p2.y);
      });
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Separate Ear coloring (distinct floppy dog ears, hamster pink inner cups, cat inner triangles)
  const drawEarLayer = (pid: 7 | 8, isBackPass: boolean) => {
    const base = pid === 7 ? sk.earLBase : sk.earRBase;
    const tip = pid === 7 ? sk.earLTip : sk.earRTip;
    const eDepth = project(mixV(base, tip, 0.5)).depth;
    const isFront = eDepth >= head2.depth - 1.5;
    if (isBackPass === isFront) return;

    const loops = traceIsoLoops(pFields[pid], gw, gh, minX, minY, gs, 0, 2, pBoxes[pid]);
    if (loops.length > 0 && pal.earFur !== pal.fur) {
      ctx.fillStyle = pal.earFur;
      fillLoops(ctx, loops);
      ctx.fill();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    if ((pal.species === 'cat' || pal.species === 'hamster') && fVis > 0.05) {
      const b2 = project(base);
      const t2 = project(tip);
      ctx.fillStyle = pal.innerEar;
      if (pal.species === 'hamster') {
        ctx.beginPath();
        ctx.arc(t2.x, t2.y, 3.2, 0, TAU);
        ctx.fill();
      } else {
        const midX = lerp(b2.x, t2.x, 0.45);
        const midY = lerp(b2.y, t2.y, 0.45);
        const dx = t2.x - b2.x;
        const dy = t2.y - b2.y;
        const d = Math.hypot(dx, dy) || 1;
        const nx = (-dy / d) * 3.0;
        const ny = (dx / d) * 3.0;
        ctx.beginPath();
        ctx.moveTo(lerp(b2.x, t2.x, 0.82), lerp(b2.y, t2.y, 0.82));
        ctx.lineTo(midX + nx, midY + ny);
        ctx.lineTo(midX - nx, midY - ny);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  drawEarLayer(7, true);
  drawEarLayer(8, true);

  // 5. Head clean redraw + breed facial patches (muzzle / cheek puffs / pug dark mask / tabby forehead)
  if (head2.depth > torsoMid2.depth - 9) {
    const headLoops = traceIsoLoops(pFields[6], gw, gh, minX, minY, gs, 0, 2, pBoxes[6]);
    ctx.save();
    fillLoops(ctx, headLoops);
    ctx.fillStyle = pal.fur;
    ctx.fill();
    ctx.clip();

    if (fVis > 0.02) {
      if (pal.species === 'hamster') {
        // Big bright fluffy white hamster cheek pouches!
        const ckL = project(sk.hp(11.5, -7.8, 10.5));
        const ckR = project(sk.hp(-11.5, -7.8, 10.5));
        const chin = project(sk.hp(0, -11.5, 13.0));
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.ellipse(ckL.x, ckL.y, 9.6, 8.2, 0, 0, TAU);
        ctx.ellipse(ckR.x, ckR.y, 9.6, 8.2, 0, 0, TAU);
        ctx.ellipse(chin.x, chin.y, 10.5, 7.5, 0, 0, TAU);
        ctx.fill();
      } else if (pal.species === 'pug' && pal.mask) {
        // Classic velvety dark pug muzzle mask!
        const muz = project(sk.hp(0, -5.2, 17.5));
        ctx.fillStyle = pal.mask;
        ctx.beginPath();
        ctx.ellipse(muz.x, muz.y, 11.4, 8.6, 0, 0, TAU);
        ctx.fill();
      } else if (pal.species === 'dachshund' && pal.tan) {
        // Dachshund tan cheeks + iconic caramel round eyebrows!
        const muz = project(sk.hp(0, -6.2, 18.0));
        ctx.fillStyle = pal.tan;
        ctx.beginPath();
        ctx.ellipse(muz.x, muz.y + 1.0, 9.6, 6.4, 0, 0, TAU);
        ctx.fill();
        for (const s of [1, -1]) {
          const brow = project(sk.hp(s * 7.6, 6.6, 15.6));
          ctx.beginPath();
          ctx.ellipse(brow.x, brow.y, 2.7, 1.9, s * -0.25, 0, TAU);
          ctx.fill();
        }
      } else if (pal.species === 'dog') {
        // Warm cream/biscuit dog muzzle highlight
        const muz = project(sk.hp(0, -6.0, 18.2));
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.ellipse(muz.x, muz.y + 0.8, 10.2, 7.4, 0, 0, TAU);
        ctx.fill();
      } else if (pal.stripe) {
        // Orange tabby forehead 'M' stripes & cream lower muzzle
        const muz = project(sk.hp(0, -6.8, 16.4));
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.ellipse(muz.x, muz.y + 1.0, 8.8, 6.2, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = pal.stripe;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        for (const sx of [-4.2, 0, 4.2]) {
          const fTop = project(sk.hp(sx, 14.5, 11.5));
          const fBot = project(sk.hp(sx * 0.85, 9.0, 16.2));
          ctx.beginPath();
          ctx.moveTo(fTop.x, fTop.y);
          ctx.lineTo(fBot.x, fBot.y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Front floppy ears draw cleanly over the cheek edge!
  drawEarLayer(7, false);
  drawEarLayer(8, false);

  // 6. Soft outer storybook contour stroke
  ctx.strokeStyle = pal.rim;
  ctx.lineWidth = 1.45;
  fillLoops(ctx, bodyLoops);
  ctx.stroke();

  // 7. Eyes, Nose, Whiskers & Happy Mouth
  const eyes = sk.pose.eyes;
  const wOpen = clamp(eyes.open == null ? 1 : eyes.open, 0, 1.25);
  const wHappy = clamp(eyes.happy || 0, 0, 1);
  const wDizzy = clamp(eyes.dizzy || 0, 0, 1);
  const m = sk.metrics;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const side of [1, -1]) {
    const ed = makeSkullDecal(
      sk,
      side * m.eyeAz + clamp(eyes.lookX || 0, -1, 1) * 0.1,
      m.eyeEl + clamp(eyes.lookY || 0, -1, 1) * 0.09,
      depthAt
    );
    const vis = ss(0.08, 0.26, ed(0, 0).f);
    if (vis <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = vis;

    if (wDizzy > 0.5) {
      const ph = (eyes.phase || 0) * side;
      const rMax = m.eyeR + 0.3;
      ctx.strokeStyle = pal.lid;
      ctx.lineWidth = m.eyeW;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 32; i += 1) {
        const u = i / 32;
        const ang = u * TAU * 2.1 + ph;
        const rr = rMax * (0.08 + 0.92 * u);
        const p = ed(Math.cos(ang) * rr * side, Math.sin(ang) * rr);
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
      ctx.strokeStyle = pal.lid;
      ctx.lineWidth = m.eyeW * 1.15;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 12; i += 1) {
        const u = (i / 12) * 2 - 1;
        const p = ed(u * (m.eyeR + 0.2), (1 - u * u) * 3.5 - 1.3);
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
      ctx.strokeStyle = pal.lid;
      ctx.lineWidth = m.eyeW;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 10; i += 1) {
        const u = (i / 10) * 2 - 1;
        const p = ed(u * m.eyeR, -0.5 + (u * u - 1) * 1.2);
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
      const rX = m.eyeR;
      const rY = m.eyeR * (0.14 + 0.86 * Math.min(1, wOpen));
      const drawEllDecal = (cx: number, cy: number, rx: number, ry: number, fill: string) => {
        const pts: Array<{ u: number; v: number }> = [];
        for (let i = 0; i < 18; i += 1) {
          const a = (i / 18) * TAU;
          const pt = ed(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
          if (pt.ok) pts.push(pt);
        }
        if (pts.length > 4) {
          ctx.fillStyle = fill;
          ctx.beginPath();
          pts.forEach((p, idx) => (idx ? ctx.lineTo(p.u, p.v) : ctx.moveTo(p.u, p.v)));
          ctx.closePath();
          ctx.fill();
        }
      };
      drawEllDecal(0, 0, rX, rY, pal.eye);
      const px = clamp(eyes.lookX || 0, -1, 1) * 1.3;
      const py = clamp(eyes.lookY || 0, -1, 1) * 1.0;
      const pupilRatio = guestId === 'black_cat' ? 0.56 : 0.72;
      drawEllDecal(px, py, rX * pupilRatio, rY * pupilRatio, pal.pupil);
      drawEllDecal(px - rX * 0.25, py + rY * 0.26, rX * 0.22, rY * 0.22, '#FFFFFF');
    }
    ctx.restore();
  }

  // Nose & Mouth
  if (fVis > 0.04) {
    const nose3 = m.muzzle && m.muzzlePos
      ? sk.hp(0, m.muzzlePos[1] + 2.4, m.muzzlePos[2] + m.muzzle[2] * 0.86)
      : sk.hp(0, -3.4, m.skull[2] * 0.96);
    const n2 = project(nose3);
    if (n2.depth + 4.0 > depthAt(n2.x, n2.y, (1 << 6) | (1 << 7) | (1 << 8))) {
      ctx.save();
      ctx.globalAlpha = ss(0.04, 0.22, fVis);
      ctx.fillStyle = pal.nose;
      const nw = m.muzzle ? 3.8 : 2.6;
      const nh = m.muzzle ? 2.7 : 2.0;
      ctx.beginPath();
      ctx.ellipse(n2.x, n2.y, nw, nh, 0, 0, TAU);
      ctx.fill();

      // Cute subtle cat whiskers
      if (pal.whiskers) {
        ctx.strokeStyle = pal.whiskers;
        ctx.lineWidth = 1.05;
        for (const s of [1, -1]) {
          for (const dy of [-1.2, 1.4]) {
            ctx.beginPath();
            ctx.moveTo(n2.x + s * 4.5, n2.y + 1.5 + dy);
            ctx.lineTo(n2.x + s * 13.5, n2.y + 0.5 + dy * 1.9);
            ctx.stroke();
          }
        }
      }

      // Open cheerful mouth when barking/meowing/squeaking or happy
      const mOpen = clamp(sk.pose.mouth?.open || 0, 0, 0.72);
      if (mOpen > 0.08) {
        ctx.fillStyle = pal.mouth;
        ctx.beginPath();
        ctx.ellipse(n2.x, n2.y + 4.2, lerp(1.8, 3.4, mOpen), lerp(1.1, 3.2, mOpen), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  ctx.restore(); // end bodyLoops clip

  // 8. Crisp Vector FX (hearts / stars / purr / impact)
  if (fx && sk.pose.fx) {
    const fxd = sk.pose.fx;
    const fxPh = fxd.phase || 0;

    if (fxd.hearts > 0.02) {
      for (let i = 0; i < 3; i += 1) {
        const n = (fxPh + i / 3) % 1;
        const a = ss(0, 0.15, n) * (1 - ss(0.7, 1, n)) * fxd.hearts;
        if (a < 0.02) continue;
        const dir = i === 1 ? -1 : 1;
        const sc = lerp(2.8, 4.9, ss(0, 0.5, n));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(head2.x + dir * (18 + 9 * n), head2.y - 16 - n * 28);
        ctx.rotate(0.15 * Math.sin(n * 8 + i));
        ctx.scale(sc, sc);
        ctx.beginPath();
        ctx.moveTo(0, 1);
        ctx.bezierCurveTo(-1.5, -0.05, -1.15, -1.15, -0.5, -1.05);
        ctx.bezierCurveTo(-0.2, -1, 0, -0.75, 0, -0.5);
        ctx.bezierCurveTo(0, -0.75, 0.2, -1, 0.5, -1.05);
        ctx.bezierCurveTo(1.15, -1.15, 1.5, -0.05, 0, 1);
        ctx.closePath();
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 2.6 / sc;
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
        const sy = Math.min(head2.y, minY + 12) - 8 + Math.sin(ang) * 5.2;
        ctx.save();
        ctx.globalAlpha = fxd.stars;
        ctx.translate(sx, sy);
        ctx.rotate(ang * 0.5);
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const a = (k * Math.PI) / 4;
          const r = k % 2 === 0 ? 4.4 : 1.7;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.strokeStyle = '#F6F6F3';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#E8BE54';
        ctx.fill();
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
            24 + c * 8,
            s > 0 ? -0.28 : Math.PI - 0.28,
            s > 0 ? 0.28 : Math.PI + 0.28
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  ctx.restore();
}
