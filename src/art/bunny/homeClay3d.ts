import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BunnyCoatId, DinnerVariantId, GardenGuestId, OutfitVariantId } from '../../core/types';
import {
  CLAY_THEMES,
  createFramedArtTexture,
  createGardenGrassTexture,
  createStripedRugTexture,
  createTileTexture,
  createWallClockTexture,
  createWindowSkyTexture,
  createWoodFloorTexture,
} from './clayTextures';
import { drawGuestAnimal } from './guestAnimals';
import {
  clamp,
  DEG,
  drawBunny,
  lerp,
  OUTFIT_PALETTES,
  withProjectionElev,
  wrap,
} from './rigEngine';
import type { BunnyFoodKind, HeldFoodSpec, Pose, StarlightTier } from './types';
import type { PropSceneKind } from './stageProps';

export type ClayHomeRoomId =
  | 'overview'
  | 'master_bed_wake'
  | 'master_bed_dress'
  | 'master_bath_wash'
  | 'master_bath_toilet'
  | 'master_bath_shower'
  | 'dining_breakfast'
  | 'entry_shoes'
  | 'outdoor_bus'
  | 'living_reward'
  | 'garden_reward';

/**
 * Strictly flat, obstacle-free playable meadow inside the outdoor fenced Soft-Clay Courtyard Garden.
 * Both animals and the 3D yarn ball stay strictly clamped inside these bounds — zero wall/sofa/fence clipping!
 */
export const GARDEN_PLAY_BOUNDS = {
  minX: -10.32,
  maxX: -6.28,
  minZ: -2.32,
  maxZ: 1.38,
} as const;

export const GARDEN_BUNNY_START: readonly [number, number] = [-7.42, -0.05];
export const GARDEN_GUEST_START: readonly [number, number] = [-9.05, -0.45];
export const GARDEN_YARN_START: readonly [number, number] = [-8.25, 0.35];

/**
 * After-school homecoming paths: Doudou Bunny and her kindergarten guest friend trot home
 * side-by-side along the sunlit sidewalk, turn north up the stepping stones, pass together
 * through the wooden garden arch gate, and arrive on the open meadow (zero obstacle clipping!).
 */
export const SCHOOL_HOMECOMING_TO_GARDEN_PATH: ReadonlyArray<readonly [number, number]> = [
  [-10.55, 4.36],
  [-6.05, 4.36],
  [-5.92, 3.05],
  [-5.98, 2.02],
  [GARDEN_BUNNY_START[0], GARDEN_BUNNY_START[1]],
] as const;

export const SCHOOL_HOMECOMING_GUEST_PATH: ReadonlyArray<readonly [number, number]> = [
  [-11.20, 4.52],
  [-6.42, 4.52],
  [-6.05, 3.22],
  [-5.98, 2.02],
  [GARDEN_GUEST_START[0], GARDEN_GUEST_START[1]],
] as const;

export const SCHOOL_HOMECOMING_TO_HOUSE_START: readonly [number, number] = [-10.55, 4.36];

export interface ClayRoomCameraSpec {
  id: ClayHomeRoomId;
  target: [number, number, number];
  /** [distance, azimuthRad, polarRad] */
  camSpherical: [number, number, number];
  bunnyPos: [number, number, number];
  /** World-space facing yaw of Doudou Bunny (radians) */
  bunnyWorldYaw: number;
  /** Foreground objects strictly in front (+Z) of cutPlaneZ tuck cleanly away when zoomed in */
  cutPlaneZ: number | null;
}

export const CLAY_ROOM_SPECS: Record<ClayHomeRoomId, ClayRoomCameraSpec> = {
  overview: {
    id: 'overview',
    target: [-0.22, 0.34, 0.14],
    camSpherical: [20.2, 0.44, 0.90],
    bunnyPos: [1.55, 0.04, 3.05],
    bunnyWorldYaw: 0.28,
    cutPlaneZ: null,
  },
  living_reward: {
    id: 'living_reward',
    target: [1.45, 0.48, 2.85],
    camSpherical: [8.4, 0.24, 1.04],
    bunnyPos: [1.55, 0.04, 3.05],
    bunnyWorldYaw: 0.18,
    cutPlaneZ: 4.18,
  },
  garden_reward: {
    id: 'garden_reward',
    target: [-8.28, 0.34, -0.46],
    camSpherical: [10.4, 0.14, 0.94],
    bunnyPos: [-7.42, 0.04, -0.05],
    bunnyWorldYaw: -0.95,
    cutPlaneZ: null,
  },
  master_bed_wake: {
    id: 'master_bed_wake',
    target: [2.78, 0.62, -3.10],
    camSpherical: [6.4, 0.22, 1.12],
    bunnyPos: [2.85, 0.04, -2.35],
    bunnyWorldYaw: -0.22,
    cutPlaneZ: -1.78,
  },
  master_bed_dress: {
    id: 'master_bed_dress',
    target: [2.14, 0.62, -3.00],
    camSpherical: [6.2, 0.26, 1.12],
    bunnyPos: [2.28, 0.04, -2.32],
    bunnyWorldYaw: -0.36,
    cutPlaneZ: -1.78,
  },
  master_bath_wash: {
    id: 'master_bath_wash',
    target: [-0.88, 0.62, -3.90],
    camSpherical: [5.9, 0.16, 1.12],
    bunnyPos: [-0.98, 0.04, -3.52],
    bunnyWorldYaw: 0.42,
    cutPlaneZ: -2.96,
  },
  master_bath_toilet: {
    id: 'master_bath_toilet',
    target: [-1.38, 0.58, -3.86],
    camSpherical: [5.9, 0.18, 1.12],
    bunnyPos: [-1.38, 0.04, -3.52],
    bunnyWorldYaw: 0.18,
    cutPlaneZ: -2.96,
  },
  master_bath_shower: {
    id: 'master_bath_shower',
    target: [-2.76, 0.58, -4.12],
    camSpherical: [5.6, -0.14, 1.06],
    bunnyPos: [-2.80, 0.04, -4.15],
    bunnyWorldYaw: 0.22,
    cutPlaneZ: -2.96,
  },
  dining_breakfast: {
    id: 'dining_breakfast',
    target: [-1.24, 0.66, 2.02],
    camSpherical: [5.4, 0.24, 1.08],
    bunnyPos: [-0.80, 0.04, 2.02],
    bunnyWorldYaw: -1.18,
    cutPlaneZ: 3.16,
  },
  entry_shoes: {
    id: 'entry_shoes',
    target: [-2.85, 0.58, 3.84],
    camSpherical: [6.0, 0.24, 1.12],
    bunnyPos: [-2.78, 0.04, 3.98],
    bunnyWorldYaw: 0.10,
    cutPlaneZ: 4.30,
  },
  outdoor_bus: {
    id: 'outdoor_bus',
    target: [-7.45, 0.56, 4.66],
    camSpherical: [9.4, 0.14, 0.86],
    bunnyPos: [-5.62, 0.04, 4.36],
    bunnyWorldYaw: -1.45,
    cutPlaneZ: null,
  },
};

export function shouldStayInCurrentRoomOnBoard(specialMode?: string): boolean {
  return specialMode === 'board_waiting';
}

export interface ClayFloorRegion {
  id: string;
  kind: 'wood' | 'bath' | 'pubBath' | 'kitchen' | 'entry' | 'balcony';
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/**
 * Strictly non-overlapping partition of the real-home floorplan (zero coplanar Z-fighting!).
 */
export const CLAY_FLOOR_REGIONS: readonly ClayFloorRegion[] = [
  { id: 'master_bath', kind: 'bath', x0: -3.4, x1: 0.6, z0: -4.8, z1: -2.9 },
  { id: 'master_bed', kind: 'wood', x0: 0.6, x1: 4.9, z0: -4.8, z1: -1.7 },
  { id: 'study', kind: 'wood', x0: -3.4, x1: -0.8, z0: -2.9, z1: -0.7 },
  { id: 'pub_bath', kind: 'pubBath', x0: -3.4, x1: -0.8, z0: -0.7, z1: 0.9 },
  { id: 'corridor', kind: 'wood', x0: -0.8, x1: 0.6, z0: -2.9, z1: 0.9 },
  { id: 'guest_bed', kind: 'wood', x0: 0.6, x1: 3.7, z0: -1.7, z1: 1.2 },
  { id: 'kitchen', kind: 'kitchen', x0: -4.9, x1: -2.8, z0: 0.9, z1: 3.2 },
  { id: 'dining', kind: 'wood', x0: -2.8, x1: 0.6, z0: 0.9, z1: 3.2 },
  { id: 'living', kind: 'wood', x0: 0.6, x1: 3.7, z0: 1.2, z1: 4.8 },
  { id: 'south_hall', kind: 'wood', x0: -0.6, x1: 0.6, z0: 3.2, z1: 4.8 },
  { id: 'entry', kind: 'entry', x0: -4.9, x1: -0.6, z0: 3.2, z1: 4.8 },
  { id: 'balcony', kind: 'balcony', x0: 3.7, x1: 4.9, z0: -1.7, z1: 4.8 },
] as const;

export function resolveClayRoomForStage(params: {
  propKind: PropSceneKind;
  isNightDim: boolean;
  isRewardPlay: boolean;
  specialMode?: string;
}): ClayHomeRoomId {
  const { propKind, isNightDim, isRewardPlay, specialMode } = params;
  if (isRewardPlay) return 'garden_reward';
  if (propKind === 'bus_cinema' || propKind === 'walk_to_school') return 'outdoor_bus';
  if (specialMode === 'night_sleep' || (isNightDim && specialMode === 'wake_ready')) {
    return 'overview';
  }
  if (specialMode === 'wake_ready') return 'master_bed_wake';
  if (
    specialMode === 'board_waiting' ||
    specialMode === 'daytime_school_dormant' ||
    specialMode === 'afternoon_story' ||
    specialMode === 'home_rest_late'
  ) {
    return 'overview';
  }
  switch (propKind) {
    case 'wakeup_bed':
    case 'bed_lotion':
    case 'bed_story':
    case 'bed_pretend':
      return 'master_bed_wake';
    case 'dress_basket':
      return 'master_bed_dress';
    case 'wash_stand':
    case 'dinner_handwash':
    case 'dinner_rinse':
    case 'bed_footbath':
    case 'bed_blowdry':
      return 'master_bath_wash';
    case 'toilet_potty':
    case 'toilet_wash':
      return 'master_bath_toilet';
    case 'bed_wash_bum':
    case 'bed_bath':
    case 'bed_bath_hair':
      return 'master_bath_shower';
    case 'breakfast_table':
    case 'dinner_table':
      return 'dining_breakfast';
    case 'shoes_entry':
      return 'entry_shoes';
    default:
      return 'overview';
  }
}

interface CutawayEntry {
  obj: THREE.Object3D;
  zMin: number;
  zMax: number;
  baseScaleY: number;
  isWall: boolean;
}

function clayMat(color: number, roughness = 0.78, metalness = 0.0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function hexNum(cssHex: string): number {
  return parseInt(cssHex.replace('#', ''), 16);
}

function addRoundedBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  r: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function addPottedClayTree(parent: THREE.Object3D, x: number, z: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.125, 0.28, 20), clayMat(0xd98456, 0.72));
  pot.position.y = 0.14;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.024, 12, 24), clayMat(0xe39467, 0.68));
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.27;
  rim.castShadow = true;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16), clayMat(0x7c5439, 0.9));
  soil.position.y = 0.26;
  g.add(soil);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.045, 0.24, 12), clayMat(0xa8764c, 0.85));
  trunk.position.y = 0.36;
  trunk.castShadow = true;
  g.add(trunk);

  const puffs: Array<[number, number, number, number, number]> = [
    [0, 0.66, 0, 0.23, 0x8bd17a],
    [-0.14, 0.56, 0.08, 0.16, 0x9ce08b],
    [0.15, 0.57, -0.05, 0.155, 0x7bc26b],
    [0.03, 0.77, -0.06, 0.14, 0xa2e690],
  ];
  for (const [px, py, pz, pr, col] of puffs) {
    const sph = new THREE.Mesh(new THREE.SphereGeometry(pr, 20, 16), clayMat(col, 0.48));
    sph.position.set(px, py, pz);
    sph.castShadow = true;
    sph.receiveShadow = true;
    g.add(sph);
  }
  parent.add(g);
  return g;
}

function addColorfulBookshelf(
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  woodMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const w = 1.15;
  const h = 1.05;
  const d = 0.30;
  // Clean non-overlapping joinery (zero coplanar Z-fighting on sides or back!)
  addRoundedBox(g, w - 0.004, h - 0.004, 0.04, 0.015, woodMat, 0, h * 0.5, -d * 0.5 + 0.02);
  addRoundedBox(g, 0.055, h, d, 0.02, woodMat, -w * 0.5 + 0.028, h * 0.5, 0);
  addRoundedBox(g, 0.055, h, d, 0.02, woodMat, w * 0.5 - 0.028, h * 0.5, 0);
  for (const sy of [0.08, 0.40, 0.72, 1.02]) {
    addRoundedBox(g, w - 0.112, 0.045, d - 0.044, 0.015, woodMat, 0, sy, 0.022);
  }

  const bookPalette = [0xf27d95, 0x6ec3e8, 0xffd268, 0x85d494, 0xb89ef2, 0xffa06e, 0x6cd4c6];
  let idx = 0;
  for (const sy of [0.105, 0.425, 0.745]) {
    let bx = -w * 0.5 + 0.11;
    while (bx < w * 0.5 - 0.11) {
      const bw = 0.062 + ((idx * 17) % 3) * 0.014;
      const bh = 0.19 + ((idx * 13) % 4) * 0.02;
      addRoundedBox(
        g,
        bw,
        bh,
        0.19,
        0.014,
        clayMat(bookPalette[idx % bookPalette.length], 0.62),
        bx + bw * 0.5,
        sy + bh * 0.5,
        0.02,
        true,
        false
      );
      bx += bw + 0.016;
      idx += 1;
    }
  }
  parent.add(g);
  return g;
}

function addFramedWindow(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  skyMat: THREE.MeshStandardMaterial,
  panesX = 2
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const frameMat = clayMat(0xffffff, 0.55);
  const frameDepth = 0.22; // Spans cleanly through 0.16m wall thickness so window shows from BOTH inside & outside!
  const paneGeo = new THREE.PlaneGeometry(w - 0.08, h - 0.08);

  const paneIn = new THREE.Mesh(paneGeo, skyMat);
  paneIn.position.z = 0.092;
  g.add(paneIn);

  const paneOut = new THREE.Mesh(paneGeo, skyMat);
  paneOut.position.z = -0.092;
  paneOut.rotation.y = Math.PI;
  g.add(paneOut);

  const t = 0.055;
  // Butt-jointed outer frame & staggered-depth mullions (zero corner or cross Z-fighting!)
  addRoundedBox(g, w, t, frameDepth, 0.02, frameMat, 0, h * 0.5 - t * 0.5, 0, false, false);
  addRoundedBox(g, w + 0.06, t * 1.25, frameDepth + 0.04, 0.025, frameMat, 0, -h * 0.5 + t * 0.5, 0.015, true, false);
  addRoundedBox(g, t, h - t * 2, frameDepth, 0.02, frameMat, -w * 0.5 + t * 0.5, 0, 0, false, false);
  addRoundedBox(g, t, h - t * 2, frameDepth, 0.02, frameMat, w * 0.5 - t * 0.5, 0, 0, false, false);

  // Horizontal transom bar
  addRoundedBox(g, w - t * 2, 0.032, frameDepth - 0.012, 0.01, frameMat, 0, 0.04, 0, false, false);
  // Vertical mullions (staggered depth so center cross never Z-fights!)
  for (let i = 1; i < panesX; i += 1) {
    const mx = -w * 0.5 + (w * i) / panesX;
    addRoundedBox(g, 0.032, h - t * 2, frameDepth - 0.022, 0.01, frameMat, mx, 0, 0, false, false);
  }

  parent.add(g);
  return g;
}

function addBuntingGarland(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  y: number,
  z: number,
  count: number
): THREE.Group {
  const g = new THREE.Group();
  const colors = [0xff8b94, 0xffd56b, 0x8ce0a8, 0x7cc8f5, 0xffb27d, 0xc3a6f5];
  const triGeo = new THREE.ConeGeometry(0.085, 0.16, 3);
  for (let i = 0; i < count; i += 1) {
    const u = (i + 0.5) / count;
    const sag = Math.sin(u * Math.PI) * 0.10;
    const flag = new THREE.Mesh(triGeo, clayMat(colors[i % colors.length], 0.65));
    flag.position.set(lerp(x0, x1, u), y - sag, z);
    flag.rotation.z = Math.PI;
    flag.scale.set(1, 1, 0.25);
    g.add(flag);
  }
  parent.add(g);
  return g;
}

function addPendantLamp(
  parent: THREE.Object3D,
  x: number,
  yTop: number,
  z: number,
  coneColor: number
): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.position.set(x, yTop, z);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.52, 8), clayMat(0xb89a7e, 0.8));
  cord.position.y = -0.26;
  g.add(cord);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.20, 22, 1, false), clayMat(coneColor, 0.58));
  shade.position.y = -0.56;
  shade.castShadow = true;
  g.add(shade);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8df,
    emissive: 0xffd584,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 12), bulbMat);
  bulb.position.y = -0.66;
  g.add(bulb);

  parent.add(g);
  return { group: g, bulbMat };
}

function createSoftShadowDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(62, 38, 22, 0.34)');
  g.addColorStop(0.55, 'rgba(62, 38, 22, 0.14)');
  g.addColorStop(1, 'rgba(62, 38, 22, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createReactionHaloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Soft inner sunlit aura
  const inner = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
  inner.addColorStop(0, 'rgba(255, 246, 208, 0.56)');
  inner.addColorStop(0.45, 'rgba(255, 220, 126, 0.28)');
  inner.addColorStop(0.76, 'rgba(255, 208, 108, 0.52)');
  inner.addColorStop(0.86, 'rgba(255, 232, 166, 0.24)');
  inner.addColorStop(1, 'rgba(255, 220, 126, 0)');
  ctx.fillStyle = inner;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate luminous rim stroke
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.78)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ClayNavNode {
  id: string;
  x: number;
  z: number;
  neighbors: readonly string[];
}

/**
 * Doorway-respecting navigation graph mapped 1:1 to the real family floorplan.
 * Every edge stays strictly inside open doorways, aisles and corridors — zero wall clipping!
 */
export const CLAY_NAV_NODES: readonly ClayNavNode[] = [
  // Master Bedroom (X: 0.6..4.9, Z: -4.8..-1.7)
  { id: 'master_bed_wake', x: 2.85, z: -2.35, neighbors: ['master_bed_dress'] },
  { id: 'master_bed_dress', x: 2.28, z: -2.32, neighbors: ['master_bed_wake', 'master_door'] },
  // Clear opening south of wardrobe (zMax=-3.00) & north of Master/Guest divider wall (zMin=-1.80)
  { id: 'master_door', x: 0.96, z: -2.32, neighbors: ['master_bed_dress', 'corridor_north'] },

  // Master Bathroom (X: -3.4..0.6, Z: -4.8..-2.9)
  { id: 'bath_door', x: -0.10, z: -2.90, neighbors: ['corridor_north', 'bath_mid'] },
  { id: 'bath_mid', x: -0.28, z: -3.38, neighbors: ['bath_door', 'master_bath_wash'] },
  { id: 'master_bath_wash', x: -0.98, z: -3.52, neighbors: ['bath_mid', 'master_bath_toilet'] },
  { id: 'master_bath_toilet', x: -1.38, z: -3.52, neighbors: ['master_bath_wash', 'bath_shower_door'] },
  { id: 'bath_shower_door', x: -2.42, z: -3.44, neighbors: ['master_bath_toilet', 'master_bath_shower'] },
  { id: 'master_bath_shower', x: -2.80, z: -4.15, neighbors: ['bath_shower_door'] },

  // Central Corridor spine (X: -0.72..+0.52 clear runway)
  { id: 'corridor_north', x: -0.08, z: -2.42, neighbors: ['master_door', 'bath_door', 'corridor_mid'] },
  { id: 'corridor_mid', x: -0.10, z: -0.55, neighbors: ['corridor_north', 'corridor_exit'] },
  // Clean turn south of public bath wall (zMax=0.98) & west of living sofa (xMin=0.54)
  { id: 'corridor_exit', x: -0.16, z: 1.40, neighbors: ['corridor_mid', 'corridor_south'] },
  { id: 'corridor_south', x: -0.64, z: 1.48, neighbors: ['corridor_exit', 'dining_breakfast'] },

  // Dining Room baby high-chair seat at East head of table (0.29m clear of dining_table xMax=-1.09!)
  { id: 'dining_breakfast', x: -0.80, z: 2.02, neighbors: ['corridor_south', 'hall_junction'] },

  // Open South Hall (south of dining chairs & sofa; north of TV & entry front cabinet)
  { id: 'hall_junction', x: -0.65, z: 3.12, neighbors: ['dining_breakfast', 'living_rug', 'entry_approach'] },

  // Living Room striped rug (overview & living_reward)
  { id: 'living_rug', x: 1.55, z: 3.05, neighbors: ['hall_junction'] },

  // Entryway foyer aisle (south of shoe bench & north of front cabinet) -> dead-center front door -> bus & garden!
  { id: 'entry_approach', x: -1.58, z: 3.92, neighbors: ['hall_junction', 'entry_shoes'] },
  { id: 'entry_shoes', x: -2.78, z: 3.98, neighbors: ['entry_approach', 'entry_door_in'] },
  { id: 'entry_door_in', x: -4.15, z: 3.88, neighbors: ['entry_shoes', 'front_door'] },
  { id: 'front_door', x: -4.96, z: 3.86, neighbors: ['entry_door_in', 'outdoor_entry_pad'] },
  { id: 'outdoor_entry_pad', x: -5.58, z: 3.86, neighbors: ['front_door', 'outdoor_bus', 'outdoor_garden_path'] },
  { id: 'outdoor_bus', x: -5.62, z: 4.36, neighbors: ['outdoor_entry_pad'] },
  { id: 'outdoor_garden_path', x: -5.92, z: 3.05, neighbors: ['outdoor_entry_pad', 'garden_gate'] },
  { id: 'garden_gate', x: -5.98, z: 2.02, neighbors: ['outdoor_garden_path', 'garden_lawn'] },
  { id: 'garden_lawn', x: -7.42, z: -0.05, neighbors: ['garden_gate'] },
] as const;

/**
 * Exported solid obstacle AABBs (walls, furniture, props, opened front door, bus stop sign & parked bus)
 * used by automated clearance guard tests so future edits can never re-introduce clipping!
 */
export const CLAY_SOLID_OBSTACLES: ReadonlyArray<{
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  excludeNodes?: readonly string[];
}> = [
  { id: 'wall_bath_south', x0: -3.40, x1: -0.72, z0: -2.98, z1: -2.82 },
  { id: 'wall_master_guest', x0: 1.38, x1: 4.86, z0: -1.80, z1: -1.64 },
  { id: 'wall_pub_dining', x0: -3.40, x1: -0.78, z0: 0.82, z1: 0.98 },
  { id: 'wall_guest_living', x0: 0.52, x1: 3.72, z0: 1.12, z1: 1.28 },
  { id: 'master_bed', x0: 1.72, x1: 3.54, z0: -4.64, z1: -3.08 },
  { id: 'master_wardrobe', x0: 0.70, x1: 1.22, z0: -4.56, z1: -3.00 },
  { id: 'bath_vanity', x0: -0.98, x1: 0.34, z0: -4.75, z1: -4.21 },
  { id: 'dining_table', x0: -2.27, x1: -1.09, z0: 1.56, z1: 2.48 },
  { id: 'dining_chairs_n', x0: -2.14, x1: -1.22, z0: 1.23, z1: 1.57 },
  { id: 'dining_chairs_s', x0: -2.14, x1: -1.22, z0: 2.47, z1: 2.81 },
  { id: 'living_sofa', x0: 0.54, x1: 3.02, z0: 1.34, z1: 2.18 },
  { id: 'tv_console', x0: 0.32, x1: 2.44, z0: 4.25, z1: 4.67 },
  { id: 'entry_back_cab', x0: -4.63, x1: -3.28, z0: 3.19, z1: 3.53 },
  { id: 'entry_front_cab', x0: -4.23, x1: -1.28, z0: 4.35, z1: 4.73 },
  { id: 'dress_basket', x0: 1.32, x1: 1.84, z0: -3.28, z1: -2.76 },
  { id: 'wash_stand', x0: -0.61, x1: -0.07, z0: -4.17, z1: -3.75 },
  { id: 'entry_bench', x0: -3.01, x1: -2.35, z0: 3.23, z1: 3.57 },
  { id: 'open_front_door', x0: -5.26, x1: -5.00, z0: 2.30, z1: 3.36 },
  { id: 'bus_stop_sign', x0: -6.98, x1: -6.78, z0: 3.78, z1: 3.98 },
  { id: 'school_bus_parked', x0: -8.68, x1: -6.42, z0: 5.23, z1: 6.29 },
  { id: 'garden_bench', x0: -9.29, x1: -8.01, z0: -3.02, z1: -2.66 },
] as const;

const NAV_NODE_MAP = new Map<string, ClayNavNode>(CLAY_NAV_NODES.map((n) => [n.id, n]));

function findNearestNavNode(x: number, z: number): ClayNavNode {
  let best = CLAY_NAV_NODES[0];
  let bestD2 = Infinity;
  for (const n of CLAY_NAV_NODES) {
    const dx = n.x - x;
    const dz = n.z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = n;
    }
  }
  return best;
}

/**
 * Computes the shortest doorway-respecting polyline path on the XZ floorplane
 * from any current position in the home (including mid-corridor) to any target room spot.
 */
export function planClayHomePath(
  from: readonly [number, number],
  to: readonly [number, number]
): Array<[number, number]> {
  const directDist = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (directDist < 0.08) return [[to[0], to[1]]];

  const startNode = findNearestNavNode(from[0], from[1]);
  const endNode = findNearestNavNode(to[0], to[1]);

  if (startNode.id === endNode.id) {
    return [
      [from[0], from[1]],
      [to[0], to[1]],
    ];
  }
  // Adjacent intra-room spots (e.g., master_bed_wake <-> master_bed_dress, wash <-> toilet)
  if (directDist < 0.95 && startNode.neighbors.includes(endNode.id)) {
    return [
      [from[0], from[1]],
      [to[0], to[1]],
    ];
  }

  // Tiny Dijkstra across the 19-node doorway graph
  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>();
  for (const n of CLAY_NAV_NODES) {
    dist.set(n.id, Infinity);
    prev.set(n.id, null);
    unvisited.add(n.id);
  }
  dist.set(startNode.id, 0);

  while (unvisited.size > 0) {
    let curId: string | null = null;
    let curBest = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < curBest) {
        curBest = d;
        curId = id;
      }
    }
    if (!curId || curBest === Infinity) break;
    unvisited.delete(curId);
    if (curId === endNode.id) break;

    const curNode = NAV_NODE_MAP.get(curId)!;
    for (const nbId of curNode.neighbors) {
      if (!unvisited.has(nbId)) continue;
      const nb = NAV_NODE_MAP.get(nbId);
      if (!nb) continue;
      const alt = curBest + Math.hypot(nb.x - curNode.x, nb.z - curNode.z);
      if (alt < (dist.get(nbId) ?? Infinity)) {
        dist.set(nbId, alt);
        prev.set(nbId, curId);
      }
    }
  }

  const nodeChain: ClayNavNode[] = [];
  let walkId: string | null = endNode.id;
  while (walkId) {
    const n = NAV_NODE_MAP.get(walkId);
    if (!n) break;
    nodeChain.push(n);
    if (walkId === startNode.id) break;
    walkId = prev.get(walkId) ?? null;
  }
  nodeChain.reverse();

  const raw: Array<[number, number]> = [[from[0], from[1]]];
  for (const n of nodeChain) raw.push([n.x, n.z]);
  raw.push([to[0], to[1]]);

  // Deduplicate close consecutive points
  const pts: Array<[number, number]> = [raw[0]];
  for (let i = 1; i < raw.length; i += 1) {
    const last = pts[pts.length - 1];
    if (Math.hypot(raw[i][0] - last[0], raw[i][1] - last[1]) >= 0.06) {
      pts.push(raw[i]);
    }
  }
  if (pts.length === 0) pts.push([to[0], to[1]]);
  else pts[pts.length - 1] = [to[0], to[1]];

  // Avoid tiny backward twitch when retargeted mid-segment past the nearest node
  if (pts.length >= 3) {
    const [p0, p1, p2] = pts;
    const vx0 = p1[0] - p0[0];
    const vz0 = p1[1] - p0[1];
    const vx1 = p2[0] - p1[0];
    const vz1 = p2[1] - p1[1];
    const d01 = Math.hypot(vx0, vz0);
    const d02 = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const d12 = Math.hypot(vx1, vz1);
    if (vx0 * vx1 + vz0 * vz1 < 0 && d01 + d02 <= d12 * 1.15) {
      pts.splice(1, 1);
    }
  }
  return pts;
}

export interface ClayNavStepResult {
  isTraveling: boolean;
  travelStyle: 'run' | 'walk';
  travelProgress: number;
  totalDistance: number;
  justArrived: boolean;
  roomId: ClayHomeRoomId;
}

export interface ClayGuestRenderParams {
  visible: boolean;
  guestId: GardenGuestId;
  worldPos: readonly [number, number, number];
  worldYaw: number;
  hopLiftY?: number;
  pose: Pose;
}

export interface ClayYarnBallRenderParams {
  visible: boolean;
  x: number;
  z: number;
  rotX: number;
  rotZ: number;
  tail: ReadonlyArray<{ x: number; z: number }>;
}

export interface ClayHomeFrameParams {
  dt: number;
  roomId: ClayHomeRoomId;
  propKind: PropSceneKind;
  stageIndex?: number;
  eatStage: 0 | 1 | 2;
  foodKind: BunnyFoodKind;
  dinnerVariantId?: DinnerVariantId;
  isNightDim: boolean;
  isSleepInMasterBed: boolean;
  /** True while Doudou Bunny hops off the 3D floor onto the top overlay canvas to pat a button */
  hideInSceneBunny: boolean;
  /** Hide bunny while riding inside bus */
  bunnyVisible: boolean;
  /** Optional world position override (e.g. during school bus boarding or 3D garden lawn play) */
  bunnyWorldOverride?: [number, number, number];
  /** Optional world-space facing yaw override (e.g. during 3D garden chase) */
  bunnyWorldYawOverride?: number;
  /** Optional camera lookAt override (used during smooth after-school homecoming walk) */
  cameraTargetOverride?: readonly [number, number, number];
  /** Subtle clip-synced vertical hop lift in world meters while bounding between rooms */
  hopLiftY?: number;
  /** Pose computed by clips.ts + poseSmoother for the ORIGINAL fine Doudou Bunny */
  pose: Pose;
  coatId: BunnyCoatId;
  outfitId: OutfitVariantId;
  wearsVest: boolean;
  wearsHat: boolean;
  heldFood: HeldFoodSpec | null;
  /** Bus departure normalized timeline 0..1 */
  busProgress?: number;
  /** Optional visiting forest kindergarten guest animal standing on the 3D garden lawn */
  guest?: ClayGuestRenderParams | null;
  /** Optional 3D soft-clay yarn ball & ground tail rolling inside the 3D garden fence */
  yarnBall?: ClayYarnBallRenderParams | null;
}

export interface ClayHomeEngine {
  /** Resize renderer and align frustum center to visible left/top stage region */
  resize: (fullW: number, fullH: number, visibleW: number, visibleH: number) => void;
  /** Enable/disable user orbit controls (disabled during 2-min afternoon yarn play so drag moves yarn!) */
  setOrbitEnabled: (enabled: boolean) => void;
  /** Reset user manual orbit/zoom smoothly back to focused room */
  resetOrbit: () => void;
  /** Project viewport client coordinates onto the exact 3D garden lawn ground plane (y = 0.04) */
  projectScreenToGardenGround: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Sync navigation origin to an exact world XZ spot (used cleanly when exiting garden lawn play back home!) */
  syncBunnyWorldPos: (x: number, z: number, yaw?: number) => void;
  /** Trigger real 3D warm celebration light + 3D floor halo ring right around Guaiguai Bunny in her room */
  triggerReactionGlow: (tier: StarlightTier) => void;
  /** Advance doorway-respecting bunny hopping locomotion BEFORE computing the bunny's pose */
  advanceNavigation: (params: {
    dt: number;
    roomId: ClayHomeRoomId;
    isSleepInMasterBed: boolean;
    holdPosition: boolean;
    stayInCurrentRoom?: boolean;
  }) => ClayNavStepResult;
  /** Advance camera, lighting, cutaway, bus cinema, garden yarn ball & both live animal billboards */
  renderFrame: (params: ClayHomeFrameParams) => {
    bunnyScreenX: number;
    bunnyScreenY: number;
    bunnyScreenScale: number;
    guestScreenX: number | null;
    guestScreenY: number | null;
    yarnScreenX: number | null;
    yarnScreenY: number | null;
    camAz: number;
    camElev: number;
    isSceneActive: boolean;
  };
  destroy: () => void;
}

/**
 * Checks safely whether WebGL can initialize on the current browser without noisy exceptions.
 */
export function isWebGLAvailable(): boolean {
  try {
    const test = document.createElement('canvas');
    const gl = test.getContext('webgl2') || test.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Creates the Storybook Soft-Clay 3D Real-Home Dollhouse Engine (Theme 1: 暖阳绘本软陶屋)
 * paired with the ORIGINAL volumetric fine Doudou Bunny rendered onto a live 3D depth-tested
 * camera-synced billboard (360° orbit lockstep + real furniture occlusion + dynamic elevation!).
 */
export function createClayHomeEngine(
  canvas: HTMLCanvasElement,
  onInteractionWake?: () => void
): ClayHomeEngine | null {
  if (!isWebGLAvailable()) return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
  } catch {
    return null;
  }

  const pal = CLAY_THEMES.storybook_oak;
  renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const bgCol = new THREE.Color(pal.bgDay);
  scene.background = bgCol;

  const camera = new THREE.PerspectiveCamera(29, 1.4, 0.8, 80);

  // Soft sunlit clay-toy lighting rig
  const hemiLight = new THREE.HemisphereLight(0xfffdf8, 0xe8caa6, 1.42);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff3de, 1.38);
  sunLight.position.set(8.5, 15.5, 7.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 42;
  sunLight.shadow.camera.left = -14.0;
  sunLight.shadow.camera.right = 11.5;
  sunLight.shadow.camera.top = 11.5;
  sunLight.shadow.camera.bottom = -11.5;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.radius = 4.2;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0xffe7cf, 0.42);
  fillLight.position.set(-7.5, 8.5, -5.5);
  scene.add(fillLight);

  // Warm Master Bedroom Bedside Lamp (illuminates Master Bed at night!)
  const nightLampLight = new THREE.PointLight(0xffc268, 0, 8.4, 1.45);
  nightLampLight.position.set(3.81, 1.18, -3.72);
  scene.add(nightLampLight);

  // Warm Starlight Reaction PointLight (gently illuminates nearby 3D clay furniture & floor when starlight arrives!)
  const reactionPointLight = new THREE.PointLight(0xffd782, 0, 5.2, 1.55);
  reactionPointLight.position.set(1.55, 0.96, 3.05);
  scene.add(reactionPointLight);

  // =========================================================================
  // 1. REAL HOME 3D SOFT-CLAY ARCHITECTURE (9.7m × 10.1m, Master Bed + Bath!)
  // =========================================================================
  const houseRoot = new THREE.Group();
  scene.add(houseRoot);

  const cutawayItems: CutawayEntry[] = [];
  const registerCutaway = (obj: THREE.Object3D, zMin: number, zMax: number, isWall = false) => {
    cutawayItems.push({ obj, zMin, zMax, baseScaleY: obj.scale.y, isWall });
  };

  const woodFloorTex = createWoodFloorTexture(pal, 1, 1);
  const bathTileTex = createTileTexture(pal.bathTileBg, pal.bathTileGrout, 3.8, 2.2);
  const pubBathTileTex = createTileTexture(pal.bathTileBg, pal.bathTileGrout, 2.6, 1.8);
  const kitchenTileTex = createTileTexture(pal.kitchenTileBg, 'rgba(170,150,126,0.24)', 2.4, 2.4);
  const entryTileTex = createTileTexture(pal.entryTileBg, 'rgba(165,140,114,0.24)', 4.2, 1.8);
  const balconyTileTex = createTileTexture(pal.balconyTileBg, 'rgba(145,126,102,0.22)', 1.5, 6.0);
  const rugTex = createStripedRugTexture(pal.rugStripes);
  const gardenGrassTex = createGardenGrassTexture();
  const daySkyTex = createWindowSkyTexture(false);
  const nightSkyTex = createWindowSkyTexture(true);
  const moonArtTex = createFramedArtTexture('moon');
  const clockTex = createWallClockTexture();
  const shadowDiscTex = createSoftShadowDiscTexture();
  const reactionHaloTex = createReactionHaloTexture();

  const plinthTrimMat = clayMat(pal.plinthTrim, 0.72);
  const plinthBaseMat = clayMat(pal.plinthBase, 0.78);
  const wallMat = clayMat(pal.wallColor, 0.85);
  const bathWallMat = clayMat(0xe8f6f0, 0.56);
  const baseboardMat = clayMat(pal.baseboardColor, 0.75);
  const woodFloorMat = new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: 0.76 });
  const bathFloorMat = new THREE.MeshStandardMaterial({ map: bathTileTex, roughness: 0.38 });
  const pubBathFloorMat = new THREE.MeshStandardMaterial({ map: pubBathTileTex, roughness: 0.42 });
  const kitchenFloorMat = new THREE.MeshStandardMaterial({ map: kitchenTileTex, roughness: 0.55 });
  const entryFloorMat = new THREE.MeshStandardMaterial({ map: entryTileTex, roughness: 0.62 });
  const balconyFloorMat = new THREE.MeshStandardMaterial({ map: balconyTileTex, roughness: 0.75 });
  const woodLightMat = clayMat(pal.woodLight, 0.68);
  const woodMidMat = clayMat(pal.woodMid, 0.70);
  const woodDarkMat = clayMat(pal.woodDark, 0.74);
  const sofaMat = clayMat(pal.sofaMain, 0.74);
  const sofaPillowAMat = clayMat(pal.sofaPillowA, 0.78);
  const sofaPillowBMat = clayMat(pal.sofaPillowB, 0.78);
  const masterDuvetMat = clayMat(pal.masterDuvet, 0.78);
  const guestDuvetMat = clayMat(pal.guestDuvet, 0.78);
  const whiteFabricMat = clayMat(0xfffdf9, 0.82);
  const ceramicMat = clayMat(0xffffff, 0.28);
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.2, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd4f0fb,
    roughness: 0.12,
    transparent: true,
    opacity: 0.36,
  });
  const chairAMat = clayMat(pal.chairA, 0.65);
  const chairBMat = clayMat(pal.chairB, 0.65);
  const windowSkyMat = new THREE.MeshStandardMaterial({
    map: daySkyTex,
    emissiveMap: daySkyTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.28,
    roughness: 0.4,
  });
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, transparent: true, roughness: 0.88 });

  // Dynamic outfit-coordinated clay materials (update whenever daily outfitId changes!)
  const foldedVestMat = clayMat(0xf6d56b, 0.74);
  const foldedVestRibMat = clayMat(0xe5bf52, 0.76);
  const shoePropMat = clayMat(0xdf8e42, 0.6);
  const shoeStrapMat = clayMat(0xb86d28, 0.58);
  const backpackBodyMat = clayMat(0xf2ae34, 0.65);
  const backpackFlapMat = clayMat(0xfbd56e, 0.65);
  const canteenMat = clayMat(0x7ccbd6, 0.38);
  const waitingCapMat = clayMat(0xf8c943, 0.6);
  const waitingCapVisorMat = clayMat(0xdca728, 0.62);

  // Diorama Wooden Baseplate (Exact Stepped Floorplan Footprint — zero coplanar overlap!)
  addRoundedBox(houseRoot, 8.76, 0.42, 10.08, 0.14, plinthBaseMat, 0.76, -0.22, 0.0, true, true);
  addRoundedBox(houseRoot, 8.86, 0.14, 10.18, 0.06, plinthTrimMat, 0.76, -0.05, 0.0, true, true);
  addRoundedBox(houseRoot, 1.58, 0.412, 4.35, 0.14, plinthBaseMat, -4.39, -0.224, 2.86, true, true);
  addRoundedBox(houseRoot, 1.56, 0.132, 4.44, 0.06, plinthTrimMat, -4.43, -0.054, 2.86, true, true);

  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.ShadowMaterial({ opacity: 0.14 })
  );
  shadowFloor.rotation.x = -Math.PI * 0.5;
  shadowFloor.position.y = -0.44;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  // Strictly Non-Overlapping Floors (World-Space Continuous Wood Planks + Zero Z-Fighting!)
  const floorMaterials: Record<ClayFloorRegion['kind'], THREE.Material> = {
    wood: woodFloorMat,
    bath: bathFloorMat,
    pubBath: pubBathFloorMat,
    kitchen: kitchenFloorMat,
    entry: entryFloorMat,
    balcony: balconyFloorMat,
  };
  for (const reg of CLAY_FLOOR_REGIONS) {
    const rw = reg.x1 - reg.x0;
    const rd = reg.z1 - reg.z0;
    const geo = new THREE.BoxGeometry(rw, 0.05, rd);
    if (reg.kind === 'wood') {
      const pos = geo.attributes.position;
      const nrm = geo.attributes.normal;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        if (nrm.getY(i) > 0.5) {
          const wx = (reg.x0 + reg.x1) * 0.5 + pos.getX(i);
          const wz = (reg.z0 + reg.z1) * 0.5 + pos.getZ(i);
          uv.setXY(i, wx * 0.62, wz * 0.62);
        }
      }
      uv.needsUpdate = true;
    }
    const m = new THREE.Mesh(geo, floorMaterials[reg.kind]);
    m.position.set((reg.x0 + reg.x1) * 0.5, 0.005, (reg.z0 + reg.z1) * 0.5);
    m.receiveShadow = true;
    houseRoot.add(m);
  }

  // Striped Circular Rugs
  const livingRug = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.40, 0.024, 40), rugMat);
  livingRug.position.set(1.55, 0.036, 3.05);
  livingRug.receiveShadow = true;
  houseRoot.add(livingRug);

  const masterRug = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.024, 36), rugMat);
  masterRug.scale.set(1.12, 1, 0.72);
  masterRug.position.set(2.68, 0.036, -2.42);
  masterRug.receiveShadow = true;
  houseRoot.add(masterRug);

  // Smooth Rounded Walls + Baseboards
  const T = 0.16;
  const addClayWall = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    h: number,
    mat: THREE.Material = wallMat,
    withBaseboard = true
  ) => {
    const g = new THREE.Group();
    const w = Math.max(T, Math.abs(x1 - x0));
    const d = Math.max(T, Math.abs(z1 - z0));
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    addRoundedBox(g, w, h, d, 0.032, mat, cx, h * 0.5 + 0.02, cz, true, true);
    if (withBaseboard && h > 0.45) {
      // Expand baseboard only perpendicular to the wall so T/L corners never overlap or Z-fight!
      const isEastWest = w >= d;
      const bw = isEastWest ? Math.max(0.04, w - 0.004) : w + 0.024;
      const bd = isEastWest ? d + 0.024 : Math.max(0.04, d - 0.004);
      addRoundedBox(g, bw, 0.11, bd, 0.015, baseboardMat, cx, 0.075, cz, false, true);
    }
    houseRoot.add(g);
    registerCutaway(g, Math.min(z0, z1), Math.max(z0, z1), true);
    return g;
  };

  // Clean Butt-Jointed Walls (Zero Overlapping Corners!)
  addClayWall(-3.56, 0.62, -4.96, -4.80, 1.68, bathWallMat);
  addClayWall(0.62, 5.02, -4.96, -4.80, 1.68, wallMat);
  addClayWall(-3.56, -3.40, -4.80, -2.88, 1.68, bathWallMat);
  addClayWall(-3.56, -3.40, -2.88, 0.96, 1.48, wallMat);
  addClayWall(-5.04, -3.56, 0.80, 0.96, 1.42, wallMat);
  addClayWall(-5.04, -4.88, 0.96, 3.32, 1.42, wallMat);
  addClayWall(-5.04, -4.88, 4.42, 4.78, 1.12, wallMat);
  addClayWall(4.86, 5.02, -4.80, -1.72, 1.48, wallMat);

  const railGroup = new THREE.Group();
  addRoundedBox(railGroup, 0.06, 0.36, 6.50, 0.015, glassMat, 4.92, 0.22, 1.54, false, false);
  addRoundedBox(railGroup, 0.11, 0.065, 6.56, 0.025, woodMidMat, 4.92, 0.42, 1.54, true, true);
  houseRoot.add(railGroup);
  registerCutaway(railGroup, -1.7, 4.8);

  addClayWall(-5.04, 5.00, 4.78, 4.94, 0.22, wallMat, false);
  addClayWall(0.52, 0.68, -4.80, -3.68, 1.48, wallMat);
  addClayWall(-3.40, -0.72, -2.98, -2.82, 0.94, wallMat);
  addClayWall(1.38, 4.86, -1.80, -1.64, 0.96, wallMat);
  addClayWall(-0.88, -0.72, -2.82, -1.56, 0.92, wallMat);
  addClayWall(-0.88, -0.72, -0.62, 0.12, 0.92, wallMat);
  addClayWall(-3.40, -0.72, -0.78, -0.62, 0.92, wallMat);
  addClayWall(-3.40, -0.78, 0.82, 0.98, 1.24, wallMat);
  addClayWall(0.52, 0.68, -1.72, 0.36, 0.96, wallMat);
  addClayWall(0.52, 3.72, 1.12, 1.28, 1.02, wallMat);

  // Wall Decor: Double-Sided Sunny Windows (Master East Full Panoramic, Study West, Kitchen North), Bunting, Moon Art, Clock, Pendant Lamps
  // 1. Master Bedroom full-width panoramic window along the entire East exterior wall (+X)
  addFramedWindow(houseRoot, 4.94, 0.94, -3.32, 2.86, 0.92, -Math.PI * 0.5, windowSkyMat, 4);
  // 2. Study window on the West exterior wall (-X)
  const studyWindow = addFramedWindow(houseRoot, -3.48, 0.96, -1.80, 1.24, 0.78, Math.PI * 0.5, windowSkyMat, 2);
  registerCutaway(studyWindow, -2.88, 0.96);
  // 3. Kitchen window on the North wall (-Z) right above the wash sink
  const kitchenWindow = addFramedWindow(houseRoot, -4.16, 1.04, 0.88, 1.12, 0.64, 0, windowSkyMat, 2);
  registerCutaway(kitchenWindow, 0.80, 0.96);

  addBuntingGarland(houseRoot, 0.95, 4.65, 1.56, -4.76, 11);
  const diningBunting = addBuntingGarland(houseRoot, -3.22, -0.96, 1.16, 1.01, 6);
  registerCutaway(diningBunting, 0.9, 1.1);

  const moonArt = new THREE.Group();
  addRoundedBox(moonArt, 0.68, 0.68, 0.045, 0.02, woodMidMat, 2.63, 1.16, -4.77, true, false);
  const moonPic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.58),
    new THREE.MeshStandardMaterial({ map: moonArtTex, roughness: 0.7 })
  );
  moonPic.position.set(2.63, 1.16, -4.74);
  moonArt.add(moonPic);
  houseRoot.add(moonArt);

  const clockGroup = new THREE.Group();
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 24), woodMidMat);
  clockRim.rotation.x = Math.PI * 0.5;
  clockRim.position.set(-1.55, 0.96, 1.00);
  clockRim.castShadow = true;
  clockGroup.add(clockRim);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 24),
    new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5 })
  );
  clockFace.position.set(-1.55, 0.96, 1.026);
  clockGroup.add(clockFace);
  houseRoot.add(clockGroup);
  registerCutaway(clockGroup, 0.92, 1.08);

  const diningLamp = addPendantLamp(houseRoot, -1.65, 2.28, 2.02, pal.lampCone);
  registerCutaway(diningLamp.group, 1.8, 2.2);
  const livingLamp = addPendantLamp(houseRoot, 3.22, 2.26, 2.15, pal.lampCone);
  registerCutaway(livingLamp.group, 1.9, 2.4);

  // --- MASTER BEDROOM FURNITURE (Bed + Nightstands + Full-Width East Bay Window Seat 飘窗) ---
  const masterBedGroup = new THREE.Group();
  addRoundedBox(masterBedGroup, 1.88, 0.88, 0.16, 0.06, woodMidMat, 2.63, 0.46, -4.64);
  addRoundedBox(masterBedGroup, 1.82, 0.24, 1.56, 0.07, woodLightMat, 2.63, 0.15, -3.86);
  addRoundedBox(masterBedGroup, 1.74, 0.22, 1.48, 0.09, whiteFabricMat, 2.63, 0.36, -3.86);
  addRoundedBox(masterBedGroup, 1.80, 0.20, 1.04, 0.09, masterDuvetMat, 2.63, 0.41, -3.58);
  addRoundedBox(masterBedGroup, 1.78, 0.10, 0.18, 0.045, whiteFabricMat, 2.63, 0.48, -4.06);
  for (const px of [2.24, 3.02]) {
    const pil = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), whiteFabricMat);
    pil.scale.set(1.25, 0.48, 0.78);
    pil.position.set(px, 0.54, -4.34);
    pil.rotation.x = 0.22;
    pil.castShadow = true;
    pil.receiveShadow = true;
    masterBedGroup.add(pil);
  }
  for (const nx of [1.47, 3.81]) {
    addRoundedBox(masterBedGroup, 0.40, 0.42, 0.40, 0.06, woodMidMat, nx, 0.23, -4.46);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), woodDarkMat);
    knob.position.set(nx, 0.30, -4.25);
    masterBedGroup.add(knob);
  }
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.14, 16), woodLightMat);
  lampBase.position.set(3.81, 0.50, -4.46);
  masterBedGroup.add(lampBase);
  const nightShadeMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffc668,
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.22, 20), nightShadeMat);
  lampShade.position.set(3.81, 0.67, -4.46);
  lampShade.castShadow = true;
  masterBedGroup.add(lampShade);

  // Full-width sunny bay window seat (飘窗) along East panoramic window (+X)
  addRoundedBox(masterBedGroup, 0.62, 0.36, 2.92, 0.05, woodLightMat, 4.55, 0.20, -3.32);
  addRoundedBox(masterBedGroup, 0.58, 0.09, 2.84, 0.04, whiteFabricMat, 4.55, 0.415, -3.32);
  const bayPilA = addRoundedBox(masterBedGroup, 0.14, 0.30, 0.34, 0.06, sofaPillowAMat, 4.68, 0.58, -2.42);
  bayPilA.rotation.set(0.08, -0.18, 0.24);
  const bayPilB = addRoundedBox(masterBedGroup, 0.14, 0.30, 0.34, 0.06, sofaPillowBMat, 4.68, 0.58, -4.22);
  bayPilB.rotation.set(-0.08, 0.18, 0.24);

  addRoundedBox(masterBedGroup, 0.52, 1.38, 1.56, 0.06, woodMidMat, 0.96, 0.71, -3.78);
  addRoundedBox(masterBedGroup, 0.04, 1.24, 0.68, 0.015, woodLightMat, 1.22, 0.71, -4.16, false, true);
  addRoundedBox(masterBedGroup, 0.04, 1.24, 0.68, 0.015, woodLightMat, 1.22, 0.71, -3.40, false, true);
  for (const hz of [-3.90, -3.66]) {
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), woodDarkMat);
    hd.position.set(1.26, 0.72, hz);
    masterBedGroup.add(hd);
  }
  houseRoot.add(masterBedGroup);

  // --- MASTER BATHROOM FURNITURE ---
  const masterBathGroup = new THREE.Group();
  addRoundedBox(masterBathGroup, 1.12, 0.08, 1.12, 0.03, ceramicMat, -2.80, 0.06, -4.18);
  const showerGlass = addRoundedBox(masterBathGroup, 0.04, 1.32, 1.10, 0.01, glassMat, -2.24, 0.72, -4.18, false, false);
  showerGlass.renderOrder = 3;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.18, 10), chromeMat);
  pipe.position.set(-3.26, 0.74, -4.45);
  masterBathGroup.add(pipe);
  const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 16), chromeMat);
  showerHead.position.set(-3.04, 1.30, -4.45);
  masterBathGroup.add(showerHead);

  addRoundedBox(masterBathGroup, 0.42, 0.56, 0.24, 0.06, ceramicMat, -1.86, 0.30, -4.58);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.15, 0.32, 20), ceramicMat);
  bowl.position.set(-1.86, 0.18, -4.28);
  bowl.castShadow = true;
  masterBathGroup.add(bowl);
  const seat = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 12, 22), ceramicMat);
  seat.rotation.x = Math.PI * 0.5;
  seat.position.set(-1.86, 0.34, -4.28);
  masterBathGroup.add(seat);

  addRoundedBox(masterBathGroup, 1.32, 0.56, 0.54, 0.06, woodLightMat, -0.32, 0.36, -4.48);
  addRoundedBox(masterBathGroup, 1.36, 0.07, 0.58, 0.03, ceramicMat, -0.32, 0.66, -4.48);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.04, 24), clayMat(0xcdeaf8, 0.2));
  basin.scale.set(1.25, 1, 0.85);
  basin.position.set(-0.32, 0.69, -4.46);
  masterBathGroup.add(basin);
  const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 10, 16, Math.PI), chromeMat);
  faucet.position.set(-0.32, 0.74, -4.64);
  masterBathGroup.add(faucet);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.11, 14), clayMat(0xffde75, 0.4));
  cup.position.set(0.14, 0.74, -4.52);
  masterBathGroup.add(cup);
  const brush = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.13, 6, 8), clayMat(0xf47b96, 0.4));
  brush.position.set(0.16, 0.83, -4.52);
  brush.rotation.z = -0.32;
  masterBathGroup.add(brush);
  const mirFrame = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 14, 32), woodMidMat);
  mirFrame.position.set(-0.32, 1.18, -4.77);
  mirFrame.castShadow = true;
  masterBathGroup.add(mirFrame);
  const mirGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 32),
    new THREE.MeshStandardMaterial({ color: 0xe6f6fe, roughness: 0.12, metalness: 0.18 })
  );
  mirGlass.position.set(-0.32, 1.18, -4.76);
  masterBathGroup.add(mirGlass);
  houseRoot.add(masterBathGroup);

  // --- STUDY, PUBLIC BATH, GUEST BEDROOM ---
  const studyGroup = new THREE.Group();
  // Tatami sits cleanly below the West exterior window; colorful bookshelf sits along North wall so window is unobstructed!
  addRoundedBox(studyGroup, 1.48, 0.24, 1.56, 0.05, woodLightMat, -2.58, 0.14, -1.58);
  const tatamiCush = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.09, 20), sofaPillowAMat);
  tatamiCush.position.set(-2.45, 0.30, -1.52);
  tatamiCush.castShadow = true;
  studyGroup.add(tatamiCush);
  addColorfulBookshelf(studyGroup, -2.32, -2.64, 0, woodMidMat);
  houseRoot.add(studyGroup);
  registerCutaway(studyGroup, -2.85, -0.8);

  const pubBathGroup = new THREE.Group();
  addRoundedBox(pubBathGroup, 0.92, 0.08, 1.25, 0.03, ceramicMat, -2.88, 0.06, 0.10);
  addRoundedBox(pubBathGroup, 0.85, 0.52, 0.44, 0.05, woodLightMat, -1.52, 0.30, -0.38);
  addRoundedBox(pubBathGroup, 0.88, 0.06, 0.48, 0.025, ceramicMat, -1.52, 0.58, -0.38);
  houseRoot.add(pubBathGroup);
  registerCutaway(pubBathGroup, -0.65, 0.85);

  const guestBedGroup = new THREE.Group();
  addRoundedBox(guestBedGroup, 1.72, 0.78, 0.15, 0.06, woodMidMat, 2.38, 0.41, -1.52);
  addRoundedBox(guestBedGroup, 1.66, 0.22, 1.42, 0.07, woodLightMat, 2.38, 0.14, -0.78);
  addRoundedBox(guestBedGroup, 1.58, 0.20, 1.34, 0.08, whiteFabricMat, 2.38, 0.33, -0.78);
  addRoundedBox(guestBedGroup, 1.64, 0.18, 0.92, 0.08, guestDuvetMat, 2.38, 0.38, -0.54);
  for (const px of [2.02, 2.74]) {
    const pil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), whiteFabricMat);
    pil.scale.set(1.2, 0.46, 0.76);
    pil.position.set(px, 0.49, -1.26);
    pil.rotation.x = 0.2;
    pil.castShadow = true;
    guestBedGroup.add(pil);
  }
  addRoundedBox(guestBedGroup, 0.46, 1.18, 1.25, 0.06, woodMidMat, 0.94, 0.61, -0.88);
  houseRoot.add(guestBedGroup);
  registerCutaway(guestBedGroup, -1.62, 0.15);

  // --- KITCHEN & DINING (L-Shaped: North Wash Sink under Window + West 2-Burner Stove + East Bar) ---
  const kitchenGroup = new THREE.Group();
  // North counter (under kitchen window): Wash Sink (洗碗台)
  addRoundedBox(kitchenGroup, 1.94, 0.68, 0.58, 0.05, woodLightMat, -3.88, 0.36, 1.28);
  addRoundedBox(kitchenGroup, 1.98, 0.07, 0.62, 0.03, ceramicMat, -3.88, 0.72, 1.28);
  // Double wash sink basins + curved chrome faucet under the North kitchen window
  addRoundedBox(kitchenGroup, 0.30, 0.03, 0.34, 0.015, clayMat(0xcde8f5, 0.22), -4.18, 0.76, 1.30);
  addRoundedBox(kitchenGroup, 0.26, 0.03, 0.34, 0.015, clayMat(0xcde8f5, 0.22), -3.84, 0.76, 1.30);
  const kFaucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.14, 10), chromeMat);
  kFaucetStem.position.set(-4.01, 0.82, 1.07);
  kitchenGroup.add(kFaucetStem);
  const kFaucetArc = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 10, 16, Math.PI), chromeMat);
  kFaucetArc.rotation.y = Math.PI * 0.5;
  kFaucetArc.position.set(-4.01, 0.89, 1.14);
  kitchenGroup.add(kFaucetArc);
  addRoundedBox(kitchenGroup, 0.09, 0.035, 0.06, 0.014, clayMat(0xffdc6e, 0.7), -3.52, 0.77, 1.26);

  // West counter (along left exterior wall — butt-joined cleanly at z=1.59, zero overlap!): 2-Burner Gas Stove (灶台)
  addRoundedBox(kitchenGroup, 0.58, 0.68, 1.52, 0.05, woodLightMat, -4.56, 0.36, 2.35);
  addRoundedBox(kitchenGroup, 0.62, 0.07, 1.54, 0.03, ceramicMat, -4.56, 0.72, 2.36);
  addRoundedBox(kitchenGroup, 0.38, 0.03, 0.68, 0.015, clayMat(0x46484f, 0.45), -4.56, 0.76, 2.26);
  for (const bz of [2.08, 2.44]) {
    const burner = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 18), clayMat(0x2d2f34, 0.5));
    burner.rotation.x = Math.PI * 0.5;
    burner.position.set(-4.56, 0.78, bz);
    kitchenGroup.add(burner);
  }
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.12, 16), clayMat(0xf4847a, 0.42));
  pot.position.set(-4.56, 0.84, 2.44);
  pot.castShadow = true;
  kitchenGroup.add(pot);
  const potKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), clayMat(0xffe09c, 0.45));
  potKnob.position.set(-4.56, 0.91, 2.44);
  kitchenGroup.add(potKnob);

  // East bar counter separating kitchen & dining
  addRoundedBox(kitchenGroup, 0.42, 0.76, 1.72, 0.06, woodMidMat, -2.76, 0.40, 2.08);
  addRoundedBox(kitchenGroup, 0.48, 0.07, 1.78, 0.03, whiteFabricMat, -2.76, 0.80, 2.08);
  houseRoot.add(kitchenGroup);
  registerCutaway(kitchenGroup, 0.95, 3.0);

  const diningGroup = new THREE.Group();
  addRoundedBox(diningGroup, 1.18, 0.09, 0.92, 0.04, woodLightMat, -1.68, 0.56, 2.02);
  for (const [lx, lz] of [
    [-2.14, 1.66],
    [-1.22, 1.66],
    [-2.14, 2.38],
    [-1.22, 2.38],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.54, 12), woodMidMat);
    leg.position.set(lx, 0.28, lz);
    leg.castShadow = true;
    diningGroup.add(leg);
  }
  const chairSpecs: Array<[number, number, number, THREE.Material]> = [
    [-1.96, 1.40, 0, chairAMat],
    [-1.40, 1.40, 0, chairBMat],
    [-1.96, 2.64, Math.PI, chairBMat],
    [-1.40, 2.64, Math.PI, chairAMat],
  ];
  for (const [cx, cz, ry, mat] of chairSpecs) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;
    addRoundedBox(cg, 0.36, 0.07, 0.34, 0.03, mat, 0, 0.34, 0);
    addRoundedBox(cg, 0.36, 0.34, 0.07, 0.03, mat, 0, 0.52, -0.14);
    for (const [fx, fz] of [
      [-0.12, -0.11],
      [0.12, -0.11],
      [-0.12, 0.11],
      [0.12, 0.11],
    ]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.32, 8), woodDarkMat);
      f.position.set(fx, 0.17, fz);
      cg.add(f);
    }
    diningGroup.add(cg);
  }
  // Bunny's Dedicated Oak & Mint Baby Dining Chair at East Head of the Family Table (-0.80, 0, 2.02)!
  // Puts Guaiguai Bunny right AT the dining table (paws & face cleanly level with tabletop) instead of on the floor!
  const bunnyDiningChair = new THREE.Group();
  bunnyDiningChair.position.set(-0.80, 0, 2.02);
  const chairCushionMat = clayMat(0xcdebd9, 0.76);
  for (const [fx, fz] of [
    [-0.14, -0.14],
    [0.14, -0.14],
    [-0.14, 0.14],
    [0.14, 0.14],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.27, 10), woodMidMat);
    leg.position.set(fx, 0.135, fz);
    leg.castShadow = true;
    bunnyDiningChair.add(leg);
  }
  // Wooden side stretchers & front footrest facing the dining table (-X)
  addRoundedBox(bunnyDiningChair, 0.036, 0.028, 0.30, 0.01, woodLightMat, -0.14, 0.12, 0);
  addRoundedBox(bunnyDiningChair, 0.28, 0.024, 0.024, 0.008, woodMidMat, 0, 0.10, -0.14);
  addRoundedBox(bunnyDiningChair, 0.28, 0.024, 0.024, 0.008, woodMidMat, 0, 0.10, 0.14);
  // Seat board + plump mint-cream cushion (top surface ~ Y = 0.295)
  addRoundedBox(bunnyDiningChair, 0.34, 0.045, 0.36, 0.02, woodLightMat, 0, 0.265, 0);
  addRoundedBox(bunnyDiningChair, 0.30, 0.048, 0.32, 0.024, chairCushionMat, -0.005, 0.295, 0);
  // Curved oak backrest on the East (+X) side behind Bunny + gentle side armrests (never blocks camera or table!)
  for (const bz of [-0.13, 0.13]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 10), woodMidMat);
    post.position.set(0.15, 0.40, bz);
    post.castShadow = true;
    bunnyDiningChair.add(post);
    // Low side armrest rail
    addRoundedBox(bunnyDiningChair, 0.24, 0.028, 0.032, 0.012, woodLightMat, 0.04, 0.38, bz * 1.18);
  }
  addRoundedBox(bunnyDiningChair, 0.042, 0.14, 0.34, 0.02, woodLightMat, 0.155, 0.49, 0);
  addRoundedBox(bunnyDiningChair, 0.028, 0.10, 0.26, 0.014, chairCushionMat, 0.132, 0.49, 0);
  diningGroup.add(bunnyDiningChair);

  // Woven Silicone Placemat on the East half of the Dining Table right in front of Bunny's chair!
  const placemat = addRoundedBox(
    diningGroup,
    0.58,
    0.014,
    0.52,
    0.006,
    clayMat(0xfbe8d3, 0.82),
    -1.42,
    0.612,
    2.02,
    false,
    true
  );
  addRoundedBox(placemat, 0.52, 0.006, 0.46, 0.003, clayMat(0xfff6ea, 0.86), 0, 0.006, 0, false, true);

  // =========================================================================
  // 1b. REFINED BREAKFAST SETS (3 Daily Rotating Clay Meals + Milk Mug w/ Straw!)
  // =========================================================================
  const breakfastTableGroup = new THREE.Group();
  breakfastTableGroup.position.set(-1.42, 0.62, 2.02);

  // Porcelain plate with sculpted inner well
  const bfPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.145, 0.028, 28), ceramicMat);
  bfPlate.position.set(0.06, 0.014, 0.04);
  bfPlate.castShadow = true;
  bfPlate.receiveShadow = true;
  breakfastTableGroup.add(bfPlate);
  const bfPlateRim = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.014, 10, 28), clayMat(0xf4e3cf, 0.35));
  bfPlateRim.rotation.x = Math.PI * 0.5;
  bfPlateRim.position.set(0.06, 0.028, 0.04);
  breakfastTableGroup.add(bfPlateRim);

  // Warm cream milk mug with curved handle & cute pastel drinking straw
  const bfMilkGroup = new THREE.Group();
  bfMilkGroup.position.set(-0.18, 0, -0.09);
  const bfMugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.125, 20), clayMat(0xdff3fc, 0.32));
  bfMugBody.position.y = 0.063;
  bfMugBody.castShadow = true;
  bfMilkGroup.add(bfMugBody);
  const bfMugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 8, 16, Math.PI), clayMat(0xbce3f7, 0.34));
  bfMugHandle.rotation.z = Math.PI * 0.5;
  bfMugHandle.position.set(-0.058, 0.065, 0);
  bfMilkGroup.add(bfMugHandle);
  const bfMilkTop = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.01, 18), whiteFabricMat);
  bfMilkTop.position.y = 0.122;
  bfMilkGroup.add(bfMilkTop);
  const bfStraw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 10), clayMat(0xf58fa6, 0.4));
  bfStraw.position.set(0.018, 0.155, 0.01);
  bfStraw.rotation.z = -0.28;
  bfMilkGroup.add(bfStraw);
  breakfastTableGroup.add(bfMilkGroup);

  // Wooden fork neatly beside plate
  const bfFork = new THREE.Group();
  bfFork.position.set(0.06, 0.01, -0.19);
  addRoundedBox(bfFork, 0.15, 0.012, 0.02, 0.005, woodMidMat, 0, 0, 0);
  addRoundedBox(bfFork, 0.045, 0.012, 0.036, 0.005, woodMidMat, -0.08, 0, 0);
  breakfastTableGroup.add(bfFork);

  const bfFoodGroup = new THREE.Group();
  bfFoodGroup.position.set(0.06, 0.034, 0.04);

  // Breakfast Variant 1: Sculpted Clay Carrot w/ Leafy Fronds + Lettuce + Cherry Tomatoes
  const bfSetCarrot = new THREE.Group();
  const carrotBody = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 16), clayMat(0xf57e2c, 0.45));
  carrotBody.rotation.z = -Math.PI * 0.46;
  carrotBody.rotation.y = 0.35;
  carrotBody.position.set(0.01, 0.028, 0.02);
  carrotBody.castShadow = true;
  bfSetCarrot.add(carrotBody);
  for (const ang of [-0.35, 0, 0.35]) {
    const frond = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), clayMat(0x64be5c, 0.5));
    frond.scale.set(1.5, 0.5, 0.6);
    frond.position.set(-0.085, 0.038, 0.04 + ang * 0.045);
    frond.rotation.y = ang;
    bfSetCarrot.add(frond);
  }
  for (const [lx, lz, sc] of [
    [-0.04, -0.04, 1.0],
    [0.05, -0.05, 0.85],
  ] as const) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055 * sc, 12, 10), clayMat(0x83d673, 0.54));
    leaf.scale.set(1.25, 0.34, 0.92);
    leaf.position.set(lx, 0.012, lz);
    bfSetCarrot.add(leaf);
  }
  for (const [tx, tz] of [
    [0.075, 0.055],
    [0.03, 0.085],
  ] as const) {
    const tom = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), clayMat(0xe85348, 0.3));
    tom.position.set(tx, 0.022, tz);
    tom.castShadow = true;
    bfSetCarrot.add(tom);
  }
  bfFoodGroup.add(bfSetCarrot);

  // Breakfast Variant 2: Ruby Apple Wedges w/ Cream Flesh + Buttered Golden Toast
  const bfSetApple = new THREE.Group();
  const toastSlice = addRoundedBox(bfSetApple, 0.13, 0.028, 0.13, 0.012, clayMat(0xdf9f53, 0.72), -0.045, 0.014, -0.02);
  addRoundedBox(toastSlice, 0.105, 0.012, 0.105, 0.005, clayMat(0xfbe8c0, 0.8), 0, 0.012, 0, false, true);
  addRoundedBox(toastSlice, 0.042, 0.012, 0.042, 0.005, clayMat(0xffe173, 0.42), 0.005, 0.021, 0);
  for (const [ax, az, ry] of [
    [0.065, -0.03, 0.4],
    [0.075, 0.045, -0.25],
    [0.015, 0.075, -0.9],
  ] as const) {
    const wedge = new THREE.Group();
    wedge.position.set(ax, 0.022, az);
    wedge.rotation.y = ry;
    const skin = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), clayMat(0xea4f5e, 0.34));
    skin.scale.set(1.15, 0.55, 0.52);
    wedge.add(skin);
    const flesh = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), clayMat(0xfff6dc, 0.52));
    flesh.scale.set(1.05, 0.46, 0.45);
    flesh.position.set(0, 0.009, 0.008);
    wedge.add(flesh);
    bfSetApple.add(wedge);
  }
  bfFoodGroup.add(bfSetApple);

  // Breakfast Variant 3: Lush Baby Salad Greens + Two Plump Golden-Cream Steamed Mini-Buns (小馒头)
  const bfSetLeaf = new THREE.Group();
  for (const [bx, bz] of [
    [-0.045, 0.035],
    [0.045, 0.045],
  ] as const) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), clayMat(0xfff1d2, 0.72));
    bun.scale.set(1.12, 0.78, 1.05);
    bun.position.set(bx, 0.032, bz);
    bun.castShadow = true;
    bfSetLeaf.add(bun);
  }
  for (const [lx, lz, ry] of [
    [-0.05, -0.055, 0.2],
    [0.01, -0.065, -0.15],
    [0.065, -0.045, -0.5],
  ] as const) {
    const gLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), clayMat(0x6ec967, 0.5));
    gLeaf.scale.set(1.3, 0.34, 0.82);
    gLeaf.rotation.y = ry;
    gLeaf.position.set(lx, 0.015, lz);
    bfSetLeaf.add(gLeaf);
  }
  bfFoodGroup.add(bfSetLeaf);
  breakfastTableGroup.add(bfFoodGroup);
  diningGroup.add(breakfastTableGroup);

  // =========================================================================
  // 1c. REFINED DINNER SETS (3 Daily Rotating Home-Cooked Clay Meals + Rising Steam!)
  // =========================================================================
  const dinnerTableGroup = new THREE.Group();
  dinnerTableGroup.position.set(-1.42, 0.62, 2.02);

  // Shared wooden spoon & chopsticks resting cleanly on placemat
  const dnSpoon = new THREE.Group();
  dnSpoon.position.set(0.18, 0.01, -0.18);
  addRoundedBox(dnSpoon, 0.14, 0.012, 0.018, 0.005, woodMidMat, -0.01, 0, 0);
  const dnSpoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), woodLightMat);
  dnSpoonHead.scale.set(1.25, 0.38, 0.9);
  dnSpoonHead.position.set(-0.085, 0.002, 0);
  dnSpoon.add(dnSpoonHead);
  dinnerTableGroup.add(dnSpoon);

  // Dinner Variant 1: Pumpkin Soup Bowl + Nori Rice Ball + Broccoli & Carrot Plate
  const dnSetPumpkin = new THREE.Group();
  const pumpkinBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.075, 0.082, 22), clayMat(0xf4a855, 0.42));
  pumpkinBowl.position.set(-0.11, 0.042, 0.03);
  pumpkinBowl.castShadow = true;
  dnSetPumpkin.add(pumpkinBowl);
  const dnPumpkinFood = new THREE.Group();
  const pumpkinSoup = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.014, 20), clayMat(0xf8b936, 0.25));
  pumpkinSoup.position.set(-0.11, 0.082, 0.03);
  dnPumpkinFood.add(pumpkinSoup);
  const soupSwirl = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 18), whiteFabricMat);
  soupSwirl.rotation.x = Math.PI * 0.5;
  soupSwirl.position.set(-0.11, 0.09, 0.03);
  dnPumpkinFood.add(soupSwirl);
  const ricePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.10, 0.022, 22), ceramicMat);
  ricePlate.position.set(0.13, 0.011, 0.04);
  dnSetPumpkin.add(ricePlate);
  // Plump triangular rice ball (onigiri) wrapped in dark nori band
  const onigiri = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.042, 3), whiteFabricMat);
  onigiri.rotation.x = Math.PI * 0.5;
  onigiri.position.set(0.10, 0.052, 0.06);
  onigiri.castShadow = true;
  dnPumpkinFood.add(onigiri);
  addRoundedBox(dnPumpkinFood, 0.042, 0.048, 0.048, 0.008, clayMat(0x2d4234, 0.72), 0.10, 0.036, 0.06);
  // Broccoli florets & carrot coins
  for (const [bx, bz] of [
    [0.17, 0.01],
    [0.145, -0.025],
    [0.185, 0.06],
  ] as const) {
    const broc = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), clayMat(0x4ea854, 0.58));
    broc.position.set(bx, 0.04, bz);
    broc.castShadow = true;
    dnPumpkinFood.add(broc);
  }
  const carrotCoin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), clayMat(0xf58030, 0.45));
  carrotCoin.position.set(0.16, 0.028, 0.09);
  dnPumpkinFood.add(carrotCoin);
  dnSetPumpkin.add(dnPumpkinFood);
  dinnerTableGroup.add(dnSetPumpkin);

  // Dinner Variant 2: Tomato & Scrambled Eggs + Terracotta Rice Bowl + Jade Greens
  const dnSetTomatoEgg = new THREE.Group();
  const teRiceBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.068, 0.085, 22), clayMat(0xe88352, 0.4));
  teRiceBowl.position.set(0.14, 0.043, 0.07);
  teRiceBowl.castShadow = true;
  dnSetTomatoEgg.add(teRiceBowl);
  const tePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.11, 0.024, 24), ceramicMat);
  tePlate.position.set(-0.11, 0.012, 0.01);
  dnSetTomatoEgg.add(tePlate);
  const teVeggieBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 0.052, 18), clayMat(0x9bd6b5, 0.44));
  teVeggieBowl.position.set(0.08, 0.026, -0.12);
  dnSetTomatoEgg.add(teVeggieBowl);

  const dnTomatoEggFood = new THREE.Group();
  const teRiceMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.092, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    whiteFabricMat
  );
  teRiceMound.scale.set(1, 0.62, 1);
  teRiceMound.position.set(0.14, 0.082, 0.07);
  dnTomatoEggFood.add(teRiceMound);
  // Glossy tomato wedges & fluffy golden scrambled eggs
  for (const [tx, tz, col] of [
    [-0.14, 0.03, 0xe84d3d],
    [-0.08, -0.02, 0xe84d3d],
    [-0.11, -0.04, 0xfcd556],
    [-0.07, 0.04, 0xfcd556],
    [-0.14, -0.02, 0xf9c83c],
    [-0.10, 0.055, 0xfbe074],
  ] as const) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), clayMat(col, 0.36));
    puff.scale.set(1.15, 0.62, 1.0);
    puff.position.set(tx, 0.036, tz);
    puff.castShadow = true;
    dnTomatoEggFood.add(puff);
  }
  for (const [gx, gz] of [
    [0.06, -0.12],
    [0.10, -0.11],
    [0.08, -0.14],
  ] as const) {
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), clayMat(0x61bd59, 0.52));
    gl.scale.set(1.2, 0.45, 0.9);
    gl.position.set(gx, 0.052, gz);
    dnTomatoEggFood.add(gl);
  }
  dnSetTomatoEgg.add(dnTomatoEggFood);
  dinnerTableGroup.add(dnSetTomatoEgg);

  // Dinner Variant 3: Coral Two-Handled Stew Pot (Potato & Carrot) + Sweet Corn Plate + Warm Water Cup
  const dnSetStew = new THREE.Group();
  const stewPot = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.105, 22), clayMat(0xed786c, 0.42));
  stewPot.position.set(-0.10, 0.053, 0.02);
  stewPot.castShadow = true;
  dnSetStew.add(stewPot);
  for (const hx of [-0.228, 0.028]) {
    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.009, 8, 14), clayMat(0xd96154, 0.45));
    ear.rotation.y = Math.PI * 0.5;
    ear.position.set(hx, 0.072, 0.02);
    dnSetStew.add(ear);
  }
  const cornPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.088, 0.022, 20), ceramicMat);
  cornPlate.position.set(0.14, 0.011, 0.06);
  dnSetStew.add(cornPlate);
  const warmCup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.095, 16), clayMat(0xfbe5a4, 0.36));
  warmCup.position.set(0.09, 0.048, -0.14);
  warmCup.castShadow = true;
  dnSetStew.add(warmCup);

  const dnStewFood = new THREE.Group();
  const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.014, 20), clayMat(0xe59c42, 0.25));
  broth.position.set(-0.10, 0.098, 0.02);
  dnStewFood.add(broth);
  for (const [sx, sz, col] of [
    [-0.13, 0.04, 0xf6d378],
    [-0.07, 0.01, 0xf47a2c],
    [-0.11, -0.02, 0x6ec967],
    [-0.06, 0.05, 0xf6d378],
  ] as const) {
    addRoundedBox(dnStewFood, 0.036, 0.024, 0.036, 0.008, clayMat(col, 0.45), sx, 0.106, sz);
  }
  for (const [cx, cz] of [
    [0.115, 0.05],
    [0.165, 0.07],
  ] as const) {
    const corn = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 16), clayMat(0xfad246, 0.4));
    corn.rotation.z = Math.PI * 0.5;
    corn.rotation.y = 0.4;
    corn.position.set(cx, 0.044, cz);
    corn.castShadow = true;
    dnStewFood.add(corn);
  }
  dnSetStew.add(dnStewFood);
  dinnerTableGroup.add(dnSetStew);

  // Subtle translucent rising steam puffs above hot dinner bowl (Stages 0 & 1)
  const dinnerSteamGroup = new THREE.Group();
  dinnerSteamGroup.position.set(-0.10, 0.14, 0.02);
  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf2,
    emissive: 0xfff5e4,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    transparent: true,
    opacity: 0.52,
  });
  const dinnerSteamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i += 1) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.024 + i * 0.006, 10, 8), steamMat);
    dinnerSteamGroup.add(sp);
    dinnerSteamPuffs.push(sp);
  }
  dinnerTableGroup.add(dinnerSteamGroup);

  dinnerTableGroup.visible = false;
  diningGroup.add(dinnerTableGroup);

  houseRoot.add(diningGroup);
  registerCutaway(diningGroup, 1.35, 2.75);

  // --- LIVING ROOM (Plump Matcha-Green Clay Sofa + Bookshelf + TV Console) ---
  const livingGroup = new THREE.Group();
  const sofa = new THREE.Group();
  sofa.position.set(1.78, 0, 1.76);
  for (const [lx, lz] of [
    [-1.12, -0.30],
    [1.12, -0.30],
    [-1.12, 0.32],
    [1.12, 0.32],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.14, 12), woodDarkMat);
    leg.position.set(lx, 0.08, lz);
    sofa.add(leg);
  }
  addRoundedBox(sofa, 2.48, 0.18, 0.84, 0.08, sofaMat, 0, 0.22, 0.02);
  for (const sx of [-0.72, 0, 0.72]) {
    addRoundedBox(sofa, 0.70, 0.20, 0.68, 0.09, sofaMat, sx, 0.38, 0.08);
  }
  addRoundedBox(sofa, 2.44, 0.56, 0.26, 0.11, sofaMat, 0, 0.58, -0.28);
  addRoundedBox(sofa, 0.26, 0.48, 0.84, 0.11, sofaMat, -1.16, 0.44, 0.02);
  addRoundedBox(sofa, 0.26, 0.48, 0.84, 0.11, sofaMat, 1.16, 0.44, 0.02);
  const pA = addRoundedBox(sofa, 0.34, 0.32, 0.14, 0.065, sofaPillowAMat, -0.78, 0.58, -0.05);
  pA.rotation.set(-0.22, 0.24, 0.16);
  const pB = addRoundedBox(sofa, 0.34, 0.32, 0.14, 0.065, sofaPillowBMat, 0.80, 0.58, -0.05);
  pB.rotation.set(-0.20, -0.26, -0.14);
  livingGroup.add(sofa);
  houseRoot.add(livingGroup);
  registerCutaway(livingGroup, 1.30, 2.25);

  const tvGroup = new THREE.Group();
  addRoundedBox(tvGroup, 2.12, 0.34, 0.42, 0.06, woodMidMat, 1.38, 0.20, 4.46);
  addRoundedBox(tvGroup, 1.38, 0.62, 0.06, 0.03, clayMat(0x363942, 0.38), 1.38, 0.66, 4.54);
  // Colorful living-room bookshelf right beside the TV console (facing into living room!)
  addColorfulBookshelf(tvGroup, 3.08, 4.50, Math.PI, woodMidMat);
  houseRoot.add(tvGroup);
  registerCutaway(tvGroup, 4.25, 4.78);

  // --- ENTRYWAY FOYER (Outer-north hinged Front Door folds flat along kitchen wall when open — zero path/bus clipping!) ---
  const entryBackGroup = new THREE.Group();
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-5.02, 0, 3.34);
  addRoundedBox(frontDoorPivot, 0.12, 1.44, 1.04, 0.04, woodMidMat, 0, 0.74, 0.52);
  addRoundedBox(frontDoorPivot, 0.15, 0.42, 0.42, 0.03, glassMat, 0, 1.06, 0.52, false, false);
  const knobDoorIn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 12), clayMat(0xf5c856, 0.32, 0.4));
  knobDoorIn.position.set(0.10, 0.66, 0.86);
  frontDoorPivot.add(knobDoorIn);
  const knobDoorOut = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), clayMat(0xf5c856, 0.32, 0.4));
  knobDoorOut.position.set(-0.08, 0.66, 0.86);
  frontDoorPivot.add(knobDoorOut);
  entryBackGroup.add(frontDoorPivot);
  addRoundedBox(entryBackGroup, 1.35, 0.96, 0.34, 0.06, woodLightMat, -3.95, 0.50, 3.36);
  for (const hx of [-4.32, -3.95, -3.58]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 12), woodDarkMat);
    peg.rotation.x = Math.PI * 0.5;
    peg.position.set(hx, 0.80, 3.55);
    entryBackGroup.add(peg);
  }
  houseRoot.add(entryBackGroup);
  registerCutaway(entryBackGroup, 3.18, 4.20);

  const entryFrontCab = new THREE.Group();
  addRoundedBox(entryFrontCab, 2.95, 0.76, 0.38, 0.06, woodMidMat, -2.75, 0.40, 4.54);
  houseRoot.add(entryFrontCab);
  registerCutaway(entryFrontCab, 4.34, 4.78);

  // --- BALCONY POTTED TREES ---
  registerCutaway(addPottedClayTree(houseRoot, 4.35, -0.92, 1.12), -1.2, -0.6);
  registerCutaway(addPottedClayTree(houseRoot, 4.35, 1.55, 1.24), 1.2, 1.9);
  registerCutaway(addPottedClayTree(houseRoot, 4.32, 3.78, 1.05), 3.4, 4.1);

  // =========================================================================
  // 2. REFINED CONTEXTUAL 3D CLAY STAGE PROPS (Handcrafted Soft-Clay Detail!)
  // =========================================================================
  // 2a. Scalloped Cloud Donut Bed + Folded Blanket + Bunny Pillow + House Slippers
  const donutBed = new THREE.Group();
  donutBed.position.set(2.85, 0.04, -2.35);
  const bedPinkMat = clayMat(0xf7c5d2, 0.8);
  const bedLightPinkMat = clayMat(0xfde0e8, 0.82);
  const bolster = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.075, 16, 36), bedPinkMat);
  bolster.rotation.x = Math.PI * 0.5;
  bolster.position.y = 0.062;
  bolster.castShadow = true;
  bolster.receiveShadow = true;
  donutBed.add(bolster);
  // 10 scalloped cloud-petal bolster puffs around rim
  for (let i = 0; i < 10; i += 1) {
    const ang = (i / 10) * Math.PI * 2;
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 14, 12),
      i % 2 === 0 ? bedPinkMat : bedLightPinkMat
    );
    puff.scale.set(1.15, 0.72, 1.0);
    puff.position.set(Math.cos(ang) * 0.47, 0.075, Math.sin(ang) * 0.47);
    puff.castShadow = true;
    puff.receiveShadow = true;
    donutBed.add(puff);
  }
  const padInner = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.43, 0.06, 28), whiteFabricMat);
  padInner.position.y = 0.036;
  padInner.receiveShadow = true;
  donutBed.add(padInner);
  // Plump cream bedtime pillow & folded pastel corner blanket
  const bedPillow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), clayMat(0xfff9ee, 0.82));
  bedPillow.scale.set(1.25, 0.48, 0.82);
  bedPillow.position.set(-0.22, 0.11, -0.22);
  bedPillow.rotation.y = 0.65;
  bedPillow.castShadow = true;
  donutBed.add(bedPillow);
  const bedBlanket = addRoundedBox(donutBed, 0.34, 0.065, 0.28, 0.03, clayMat(0xfbe5b8, 0.82), 0.18, 0.085, 0.16);
  bedBlanket.rotation.y = -0.35;
  // Cute pair of soft house slippers lined neatly beside the cloud bed
  for (const [sx, sz] of [
    [-0.14, 0.62],
    [0.04, 0.64],
  ] as const) {
    const slip = new THREE.Group();
    slip.position.set(sx, 0, sz);
    slip.rotation.y = 0.18;
    addRoundedBox(slip, 0.095, 0.025, 0.17, 0.012, whiteFabricMat, 0, 0.014, 0);
    const vamp = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), clayMat(0xf7b2c4, 0.76));
    vamp.scale.set(0.95, 0.65, 1.25);
    vamp.position.set(0, 0.042, 0.022);
    vamp.castShadow = true;
    slip.add(vamp);
    donutBed.add(slip);
  }
  houseRoot.add(donutBed);

  // 2b. Braided Rattan Wardrobe Basket + Detailed Folded Knitted Vest + Rolled Socks
  const dressBasket = new THREE.Group();
  dressBasket.position.set(1.58, 0.04, -3.02);
  const rattanMat = clayMat(0xdda86e, 0.78);
  const rattanDarkMat = clayMat(0xc48b52, 0.76);
  const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.195, 0.25, 24), rattanMat);
  bBody.position.y = 0.125;
  bBody.castShadow = true;
  dressBasket.add(bBody);
  for (const [wy, wr] of [
    [0.07, 0.215],
    [0.14, 0.232],
    [0.20, 0.246],
  ] as const) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(wr, 0.016, 8, 28), rattanDarkMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = wy;
    dressBasket.add(band);
  }
  const bRim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.028, 10, 28), rattanDarkMat);
  bRim.rotation.x = Math.PI * 0.5;
  bRim.position.y = 0.255;
  dressBasket.add(bRim);
  // Arched side carrying handles
  for (const hx of [-0.255, 0.255]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 16, Math.PI), rattanDarkMat);
    handle.rotation.y = Math.PI * 0.5;
    handle.position.set(hx, 0.255, 0);
    dressBasket.add(handle);
  }
  // Detailed folded knitted vest (body + ribbed hem + cream collar + wooden buttons)
  const foldedVestMesh = new THREE.Group();
  foldedVestMesh.position.set(-0.02, 0.275, 0);
  foldedVestMesh.rotation.y = 0.14;
  addRoundedBox(foldedVestMesh, 0.28, 0.082, 0.23, 0.036, foldedVestMat, 0, 0.025, 0);
  addRoundedBox(foldedVestMesh, 0.285, 0.026, 0.045, 0.012, foldedVestRibMat, 0, 0.016, 0.105);
  addRoundedBox(foldedVestMesh, 0.12, 0.025, 0.07, 0.012, whiteFabricMat, 0, 0.068, -0.06);
  for (const bz of [-0.01, 0.05]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10), woodDarkMat);
    btn.position.set(0, 0.07, bz);
    foldedVestMesh.add(btn);
  }
  dressBasket.add(foldedVestMesh);
  // Neatly rolled tiny socks beside the basket
  for (const [sx, sz, col] of [
    [0.24, 0.20, 0xfff5e4],
    [0.31, 0.16, 0xf7c5d2],
  ] as const) {
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 12), clayMat(col, 0.8));
    sock.rotation.z = Math.PI * 0.5;
    sock.rotation.y = 0.5;
    sock.position.set(sx, 0.034, sz);
    sock.castShadow = true;
    dressBasket.add(sock);
  }
  dressBasket.visible = false;
  houseRoot.add(dressBasket);

  // 2c. Handcrafted Oak Wash Stand + Gooseneck Faucet + Pump Soap + Towel Bar + Toothbrush/Rinse Cup
  const washStand = new THREE.Group();
  washStand.position.set(-0.34, 0.04, -3.96);
  // Top oak slab, lower slatted shelf & sculpted backsplash
  addRoundedBox(washStand, 0.56, 0.055, 0.44, 0.022, woodLightMat, 0, 0.285, 0);
  addRoundedBox(washStand, 0.48, 0.03, 0.34, 0.012, woodMidMat, 0, 0.09, 0);
  addRoundedBox(washStand, 0.54, 0.12, 0.036, 0.016, woodLightMat, 0, 0.36, -0.20);
  for (const [lx, lz] of [
    [-0.22, -0.16],
    [0.22, -0.16],
    [-0.22, 0.16],
    [0.22, 0.16],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.28, 12), woodMidMat);
    leg.position.set(lx, 0.14, lz);
    leg.castShadow = true;
    washStand.add(leg);
  }
  // Side wooden towel rod with draped folded mint washcloth
  const towelRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 10), woodDarkMat);
  towelRod.rotation.x = Math.PI * 0.5;
  towelRod.position.set(-0.31, 0.25, 0);
  washStand.add(towelRod);
  addRoundedBox(washStand, 0.042, 0.15, 0.18, 0.016, clayMat(0xbbe9d7, 0.82), -0.32, 0.19, 0);

  // Ceramic washbasin + curved gooseneck chrome faucet + hot/cold knobs + sparkling water ripple
  const washBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.12, 0.095, 24), ceramicMat);
  washBasin.position.set(-0.07, 0.355, 0.02);
  washBasin.castShadow = true;
  washStand.add(washBasin);
  const washBasinRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 10, 24), ceramicMat);
  washBasinRim.rotation.x = Math.PI * 0.5;
  washBasinRim.position.set(-0.07, 0.402, 0.02);
  washStand.add(washBasinRim);
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.016, 22), clayMat(0xbbe6fc, 0.12));
  waterDisc.position.set(-0.07, 0.392, 0.02);
  washStand.add(waterDisc);
  const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.12, 10), chromeMat);
  faucetStem.position.set(-0.07, 0.43, -0.15);
  washStand.add(faucetStem);
  const faucetArc = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 16, Math.PI), chromeMat);
  faucetArc.rotation.y = Math.PI * 0.5;
  faucetArc.position.set(-0.07, 0.488, -0.095);
  washStand.add(faucetArc);
  for (const [kx, col] of [
    [-0.13, 0xf28b82],
    [-0.01, 0x7bc3eb],
  ] as const) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), clayMat(col, 0.35));
    knob.position.set(kx, 0.33, -0.15);
    washStand.add(knob);
  }

  // Chubby pink pump-soap bottle with curved pump nozzle & foam dot
  const soapBottle = new THREE.Group();
  soapBottle.position.set(0.17, 0.312, -0.08);
  const soapBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.115, 16), clayMat(0xf7b2c4, 0.38));
  soapBody.position.y = 0.058;
  soapBody.castShadow = true;
  soapBottle.add(soapBody);
  const soapCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.028, 12), whiteFabricMat);
  soapCollar.position.y = 0.128;
  soapBottle.add(soapCollar);
  const soapNozzle = addRoundedBox(soapBottle, 0.052, 0.016, 0.018, 0.007, whiteFabricMat, -0.018, 0.152, 0);
  soapNozzle.castShadow = false;
  const soapFoam = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), clayMat(0xeef9ff, 0.2));
  soapFoam.position.set(-0.045, 0.145, 0);
  soapBottle.add(soapFoam);
  washStand.add(soapBottle);

  // Sunny yellow ceramic rinse/toothbrush cup (toothbrush shows during morning wash; water sparkles during dinner rinse!)
  const rinseCupMesh = new THREE.Group();
  rinseCupMesh.position.set(0.16, 0.312, 0.09);
  const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.043, 0.11, 18), clayMat(0xfbe082, 0.34));
  cupBody.position.y = 0.055;
  cupBody.castShadow = true;
  rinseCupMesh.add(cupBody);
  const cupWater = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), clayMat(0xb8e6fb, 0.15));
  cupWater.position.y = 0.098;
  rinseCupMesh.add(cupWater);
  const cupToothbrush = new THREE.Group();
  const tbHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.12, 6, 8), clayMat(0xf47b96, 0.38));
  tbHandle.position.set(0.012, 0.12, 0);
  tbHandle.rotation.z = -0.28;
  cupToothbrush.add(tbHandle);
  const tbHead = addRoundedBox(cupToothbrush, 0.022, 0.034, 0.016, 0.006, whiteFabricMat, 0.038, 0.175, 0);
  tbHead.rotation.z = -0.28;
  rinseCupMesh.add(cupToothbrush);
  washStand.add(rinseCupMesh);
  washStand.visible = false;
  houseRoot.add(washStand);

  const bubbleGroup = new THREE.Group();
  const bubbleMeshes: THREE.Mesh[] = [];
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: 0xe6f8ff,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.68,
  });
  for (let i = 0; i < 7; i += 1) {
    const bm = new THREE.Mesh(new THREE.SphereGeometry(0.04 + (i % 3) * 0.018, 12, 10), bubbleMat);
    bubbleGroup.add(bm);
    bubbleMeshes.push(bm);
  }
  bubbleGroup.visible = false;
  houseRoot.add(bubbleGroup);

  // 2d. Sculpted Ergonomic Toddler Potty + Flush Button + Oak Footstool + Tissue Stand
  const toddlerPotty = new THREE.Group();
  toddlerPotty.position.set(-1.38, 0.04, -3.58);
  const pottyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 26), ceramicMat);
  pottyBase.position.y = 0.11;
  pottyBase.castShadow = true;
  toddlerPotty.add(pottyBase);
  const pottyRing = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.052, 14, 28), clayMat(0x9ce0c6, 0.44));
  pottyRing.rotation.x = Math.PI * 0.5;
  pottyRing.position.y = 0.23;
  pottyRing.castShadow = true;
  toddlerPotty.add(pottyRing);
  // Sculpted tank backrest + top lip + mint flush button
  addRoundedBox(toddlerPotty, 0.30, 0.35, 0.13, 0.055, ceramicMat, 0, 0.28, -0.22);
  addRoundedBox(toddlerPotty, 0.33, 0.045, 0.15, 0.02, whiteFabricMat, 0, 0.465, -0.22);
  addRoundedBox(toddlerPotty, 0.08, 0.028, 0.05, 0.012, clayMat(0x88d6b8, 0.35), 0.08, 0.495, -0.22);
  // Low oak anti-slip toddler footstool in front
  const footStool = new THREE.Group();
  footStool.position.set(0, 0, 0.33);
  addRoundedBox(footStool, 0.32, 0.036, 0.16, 0.016, woodLightMat, 0, 0.095, 0);
  addRoundedBox(footStool, 0.24, 0.01, 0.10, 0.004, clayMat(0xbbe9d7, 0.7), 0, 0.115, 0, false, true);
  for (const fx of [-0.12, 0.12]) {
    addRoundedBox(footStool, 0.036, 0.085, 0.13, 0.01, woodMidMat, fx, 0.045, 0);
  }
  toddlerPotty.add(footStool);
  // Cute wooden tissue roll stand beside potty
  const tissueStand = new THREE.Group();
  tissueStand.position.set(0.36, 0, -0.10);
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.022, 16), woodMidMat);
  tBase.position.y = 0.011;
  tissueStand.add(tBase);
  const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 10), woodMidMat);
  tPole.position.y = 0.15;
  tissueStand.add(tPole);
  const tRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 16), whiteFabricMat);
  tRoll.position.y = 0.21;
  tRoll.castShadow = true;
  tissueStand.add(tRoll);
  toddlerPotty.add(tissueStand);
  toddlerPotty.visible = false;
  houseRoot.add(toddlerPotty);

  // 2e. Handcrafted Entryway Shoe Bench + Detailed Backpack + Straw Canteen + Visor Cap + Sneakers
  const entryProps = new THREE.Group();
  entryProps.position.set(-2.78, 0.04, 3.98);
  const entryMatMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.024, 30), rugMat);
  entryMatMesh.position.y = 0.012;
  entryMatMesh.receiveShadow = true;
  entryProps.add(entryMatMesh);
  // Two-tier oak shoe bench tucked cleanly against north entry wall (world X:-3.01..-2.35, Z:3.23..3.57)
  addRoundedBox(entryProps, 0.66, 0.055, 0.34, 0.024, woodLightMat, 0.10, 0.265, -0.58);
  addRoundedBox(entryProps, 0.56, 0.026, 0.26, 0.01, woodMidMat, 0.10, 0.09, -0.58);
  for (const lx of [-0.14, 0.34]) {
    addRoundedBox(entryProps, 0.062, 0.25, 0.29, 0.02, woodMidMat, lx, 0.125, -0.58);
  }
  // Detailed 3D Kindergarten Backpack (body + top loop + flap + front zip pocket + brass clasps + cloud charm)
  const backpackGroup = new THREE.Group();
  backpackGroup.position.set(-0.04, 0.295, -0.58);
  addRoundedBox(backpackGroup, 0.28, 0.30, 0.17, 0.065, backpackBodyMat, 0, 0.15, 0);
  const bpHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 8, 16, Math.PI), backpackFlapMat);
  bpHandle.position.set(0, 0.295, -0.01);
  backpackGroup.add(bpHandle);
  addRoundedBox(backpackGroup, 0.25, 0.13, 0.065, 0.035, backpackFlapMat, 0, 0.20, 0.072);
  addRoundedBox(backpackGroup, 0.20, 0.10, 0.055, 0.026, backpackFlapMat, 0, 0.075, 0.078);
  for (const bx of [-0.055, 0.055]) {
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), clayMat(0xffe594, 0.3));
    clasp.position.set(bx, 0.15, 0.106);
    backpackGroup.add(clasp);
  }
  // Fluffy white cloud charm on backpack flap
  const charm = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), whiteFabricMat);
  charm.scale.set(1.25, 0.85, 0.7);
  charm.position.set(0, 0.205, 0.11);
  backpackGroup.add(charm);
  entryProps.add(backpackGroup);

  // Detailed Canteen Water Bottle (rounded body + contrast collar + flip straw lid)
  const canteenGroup = new THREE.Group();
  canteenGroup.position.set(0.19, 0.295, -0.56);
  const canteenBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.165, 16), canteenMat);
  canteenBody.position.y = 0.082;
  canteenBody.castShadow = true;
  canteenGroup.add(canteenBody);
  const canteenCap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.036, 16), whiteFabricMat);
  canteenCap.position.y = 0.178;
  canteenGroup.add(canteenCap);
  const canteenStraw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.036, 8), clayMat(0xffd268, 0.4));
  canteenStraw.position.set(0.012, 0.208, 0);
  canteenStraw.rotation.z = -0.22;
  canteenGroup.add(canteenStraw);
  entryProps.add(canteenGroup);

  // Detailed Coordinated Outing Visor Cap (dome + curved visor + band + top button)
  const waitingCapMesh = new THREE.Group();
  waitingCapMesh.position.set(0.33, 0.295, -0.56);
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    waitingCapMat
  );
  capCrown.castShadow = true;
  waitingCapMesh.add(capCrown);
  const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.013, 8, 20), whiteFabricMat);
  capBand.rotation.x = Math.PI * 0.5;
  capBand.position.y = 0.015;
  waitingCapMesh.add(capBand);
  const capVisor = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.016, 16), waitingCapVisorMat);
  capVisor.scale.set(1.05, 1, 0.72);
  capVisor.position.set(0, 0.01, 0.075);
  waitingCapMesh.add(capVisor);
  const capPom = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), whiteFabricMat);
  capPom.position.y = 0.108;
  waitingCapMesh.add(capPom);
  entryProps.add(waitingCapMesh);

  // Detailed Pair of Toddler Sneakers (white rubber sole + white toe-cap + colored upper + velcro strap)
  for (const [sx, ry] of [
    [-0.135, 0.14],
    [0.135, -0.14],
  ] as const) {
    const shoe = new THREE.Group();
    shoe.position.set(sx, 0.024, 0.24);
    shoe.rotation.y = ry;
    addRoundedBox(shoe, 0.125, 0.032, 0.215, 0.014, whiteFabricMat, 0, 0.016, 0);
    addRoundedBox(shoe, 0.112, 0.068, 0.175, 0.032, shoePropMat, 0, 0.058, -0.012);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), whiteFabricMat);
    toeCap.scale.set(1.0, 0.62, 0.92);
    toeCap.position.set(0, 0.044, 0.068);
    shoe.add(toeCap);
    addRoundedBox(shoe, 0.118, 0.02, 0.042, 0.008, shoeStrapMat, 0, 0.085, 0.015);
    entryProps.add(shoe);
  }
  entryProps.visible = false;
  houseRoot.add(entryProps);

  // =========================================================================
  // 2f. HANDCRAFTED SOFT-CLAY BEDTIME PROPS (Footbath, Warm Basin, Bathtub +
  //     Duck + Shampoo Cap, Hair Dryer + Comb, Lotion Jar, Storybook & Bear!)
  // =========================================================================
  // 2f-1. Wooden Footbath Tub + Rising Warm Steam + Stool + Dry Mat & Foot Towel (Master Bath)
  const footbathGroup = new THREE.Group();
  footbathGroup.position.set(-0.98, 0.04, -3.52);
  // Low oak foot-soak stool behind bunny
  addRoundedBox(footbathGroup, 0.34, 0.045, 0.24, 0.02, woodLightMat, 0, 0.14, -0.06);
  for (const fx of [-0.12, 0.12]) {
    addRoundedBox(footbathGroup, 0.04, 0.13, 0.18, 0.012, woodMidMat, fx, 0.065, -0.06);
  }
  // Wooden footbath bucket in front of bunny
  const fbBucket = new THREE.Group();
  fbBucket.position.set(0.06, 0, 0.24);
  const fbWood = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.24, 24), clayMat(0xdba166, 0.72));
  fbWood.position.y = 0.12;
  fbWood.castShadow = true;
  fbWood.receiveShadow = true;
  fbBucket.add(fbWood);
  for (const hy of [0.08, 0.18]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(hy === 0.08 ? 0.188 : 0.206, 0.012, 8, 26),
      clayMat(0xb67d46, 0.45, 0.25)
    );
    hoop.rotation.x = Math.PI * 0.5;
    hoop.position.y = hy;
    fbBucket.add(hoop);
  }
  const fbWater = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.198, 0.016, 22), clayMat(0xb4e4fb, 0.16));
  fbWater.position.y = 0.215;
  fbBucket.add(fbWater);
  footbathGroup.add(fbBucket);
  // Rising soft warm steam puffs above footbath bucket (Stage 0)
  const footbathSteamGroup = new THREE.Group();
  footbathSteamGroup.position.set(0.06, 0.26, 0.24);
  const footbathSteamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.032 + i * 0.006, 10, 8), steamMat);
    footbathSteamGroup.add(sp);
    footbathSteamPuffs.push(sp);
  }
  footbathGroup.add(footbathSteamGroup);
  // Soft mint foot-drying mat & folded foot towel (Stage 1)
  const footbathDryGroup = new THREE.Group();
  addRoundedBox(footbathDryGroup, 0.56, 0.022, 0.36, 0.012, clayMat(0xcdecd9, 0.85), 0.12, 0.012, 0.18, false, true);
  addRoundedBox(footbathDryGroup, 0.22, 0.055, 0.16, 0.022, clayMat(0xfde6be, 0.84), -0.26, 0.032, 0.18);
  footbathGroup.add(footbathDryGroup);
  footbathGroup.visible = false;
  houseRoot.add(footbathGroup);

  // 2f-2. Warm Wash Basin + Cloud Bubbles + Soft Sponge + Dedicated Towel (Master Bath Shower)
  const washBumGroup = new THREE.Group();
  washBumGroup.position.set(-2.80, 0.04, -4.15);
  addRoundedBox(washBumGroup, 0.72, 0.024, 0.62, 0.014, clayMat(0xd5eef8, 0.8), 0, 0.056, 0, false, true);
  const wbBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.20, 0.16, 26), clayMat(0xf7d2c2, 0.42));
  wbBasin.position.set(0.04, 0.14, 0.22);
  wbBasin.castShadow = true;
  washBumGroup.add(wbBasin);
  const wbWater = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.016, 22), clayMat(0xbae7fc, 0.14));
  wbWater.position.set(0.04, 0.21, 0.22);
  washBumGroup.add(wbWater);
  // Modest plump cloud bubbles shielding cleanly in front
  const cloudBubbleMat = clayMat(0xf4fbff, 0.26);
  const wbBubbles = new THREE.Group();
  for (const [bx, by, bz, br] of [
    [-0.14, 0.24, 0.20, 0.095],
    [0.02, 0.27, 0.24, 0.115],
    [0.18, 0.24, 0.20, 0.09],
    [-0.06, 0.31, 0.18, 0.082],
    [0.11, 0.30, 0.16, 0.078],
  ] as const) {
    const sph = new THREE.Mesh(new THREE.SphereGeometry(br, 14, 12), cloudBubbleMat);
    sph.position.set(bx, by, bz);
    wbBubbles.add(sph);
  }
  washBumGroup.add(wbBubbles);
  // Soft yellow sponge & folded pink towel
  addRoundedBox(washBumGroup, 0.11, 0.045, 0.08, 0.018, clayMat(0xfce17d, 0.78), 0.30, 0.09, 0.20);
  const wbTowelMesh = addRoundedBox(washBumGroup, 0.24, 0.06, 0.18, 0.024, clayMat(0xf9c6d3, 0.84), -0.32, 0.095, 0.18);
  washBumGroup.visible = false;
  houseRoot.add(washBumGroup);

  // 2f-3. Soft-Clay Bubble Bathtub + Rubber Duck + Shower Mist + Ice-Cream Shampoo Cap + Towels
  const bathtubGroup = new THREE.Group();
  bathtubGroup.position.set(-2.80, 0.04, -4.15);
  const tubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.36, 0.34, 30), ceramicMat);
  tubBody.scale.set(1.06, 1.0, 0.88);
  tubBody.position.y = 0.22;
  tubBody.castShadow = true;
  tubBody.receiveShadow = true;
  bathtubGroup.add(tubBody);
  const tubRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.042, 14, 32), clayMat(0xf5e8d6, 0.48));
  tubRim.rotation.x = Math.PI * 0.5;
  tubRim.scale.set(1.06, 0.88, 1.0);
  tubRim.position.y = 0.38;
  bathtubGroup.add(tubRim);
  const tubWater = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.016, 26), clayMat(0xbce8fc, 0.15));
  tubWater.scale.set(1.05, 1.0, 0.86);
  tubWater.position.y = 0.36;
  bathtubGroup.add(tubWater);
  // Chest-high soft white foam bubble puffs around tub rim
  const bathFoamGroup = new THREE.Group();
  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const rad = 0.31 + (i % 2) * 0.06;
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.088 + (i % 3) * 0.02, 14, 12),
      cloudBubbleMat
    );
    puff.position.set(Math.cos(ang) * rad, 0.39 + (i % 2) * 0.03, Math.sin(ang) * rad * 0.84);
    bathFoamGroup.add(puff);
  }
  bathtubGroup.add(bathFoamGroup);
  // Sculpted Yellow Soft-Clay Rubber Duck floating on bath bubbles!
  const rubberDuck = new THREE.Group();
  rubberDuck.position.set(0.24, 0.42, 0.18);
  const duckMat = clayMat(0xfad149, 0.36);
  const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), duckMat);
  duckBody.scale.set(1.22, 0.82, 0.92);
  duckBody.castShadow = true;
  rubberDuck.add(duckBody);
  const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), duckMat);
  duckHead.position.set(0.048, 0.068, 0.012);
  duckHead.castShadow = true;
  rubberDuck.add(duckHead);
  const duckBeak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 10), clayMat(0xf08238, 0.42));
  duckBeak.rotation.z = -Math.PI * 0.5;
  duckBeak.position.set(0.095, 0.062, 0.012);
  rubberDuck.add(duckBeak);
  bathtubGroup.add(rubberDuck);
  // Gentle falling warm shower-mist droplets from overhead showerhead
  const showerMistGroup = new THREE.Group();
  showerMistGroup.position.set(-0.18, 0.95, -0.22);
  const mistDropMat = new THREE.MeshStandardMaterial({
    color: 0xdff5ff,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    roughness: 0.12,
    transparent: true,
    opacity: 0.65,
  });
  const showerMistDrops: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i += 1) {
    const drop = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.055, 6, 8), mistDropMat);
    showerMistGroup.add(drop);
    showerMistDrops.push(drop);
  }
  bathtubGroup.add(showerMistGroup);
  // Swirled Ice-Cream Shampoo Foam Cap above bunny's head (bed_bath_hair Stage 0!)
  const shampooCapGroup = new THREE.Group();
  shampooCapGroup.position.set(0, 1.02, 0.08);
  const foamBase = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), cloudBubbleMat);
  foamBase.scale.set(1.25, 0.68, 1.05);
  shampooCapGroup.add(foamBase);
  const foamMid = new THREE.Mesh(new THREE.SphereGeometry(0.10, 14, 12), cloudBubbleMat);
  foamMid.position.set(0, 0.09, 0);
  shampooCapGroup.add(foamMid);
  const foamTip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.13, 14), cloudBubbleMat);
  foamTip.position.set(0.015, 0.18, 0);
  foamTip.rotation.z = -0.22;
  shampooCapGroup.add(foamTip);
  bathtubGroup.add(shampooCapGroup);
  // Warm cream bath towel drape & pastel ear-drying towel (final drying stages!)
  const bathTowelMesh = new THREE.Group();
  addRoundedBox(bathTowelMesh, 0.42, 0.26, 0.12, 0.05, clayMat(0xfdf1d6, 0.86), 0.36, 0.36, -0.22);
  addRoundedBox(bathTowelMesh, 0.38, 0.04, 0.14, 0.018, clayMat(0xf5c0cd, 0.82), 0.36, 0.44, -0.22);
  bathtubGroup.add(bathTowelMesh);
  const earTowelMesh = new THREE.Group();
  earTowelMesh.position.set(0, 1.02, 0.06);
  const earWrap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.048, 12, 22), clayMat(0xc8eadb, 0.84));
  earWrap.rotation.x = Math.PI * 0.5;
  earTowelMesh.add(earWrap);
  const earKnot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), clayMat(0xc8eadb, 0.84));
  earKnot.position.set(0, 0.05, 0.12);
  earTowelMesh.add(earKnot);
  bathtubGroup.add(earTowelMesh);
  bathtubGroup.visible = false;
  houseRoot.add(bathtubGroup);

  // 2f-4. Pastel Macaron Hair Dryer + Warm Wind Ripples + Oak Wooden Comb (Master Bath Mirror)
  const blowdryGroup = new THREE.Group();
  blowdryGroup.position.set(-0.98, 0.04, -3.52);
  const dryerUnit = new THREE.Group();
  dryerUnit.position.set(0.38, 0.52, 0.05);
  dryerUnit.rotation.y = -0.35;
  const dryerBarrel = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 10, 16), clayMat(0xf5a9bc, 0.42));
  dryerBarrel.rotation.z = Math.PI * 0.5;
  dryerBarrel.castShadow = true;
  dryerUnit.add(dryerBarrel);
  const dryerNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.06, 16), clayMat(0xffe0e8, 0.45));
  dryerNozzle.rotation.z = Math.PI * 0.5;
  dryerNozzle.position.set(-0.11, 0, 0);
  dryerUnit.add(dryerNozzle);
  const dryerHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.11, 8, 12), clayMat(0xf5a9bc, 0.42));
  dryerHandle.position.set(0.03, -0.10, 0);
  dryerHandle.rotation.z = 0.24;
  dryerUnit.add(dryerHandle);
  blowdryGroup.add(dryerUnit);
  // 3 gentle warm-air ripple rings floating from dryer nozzle toward bunny's ears
  const windRingMat = new THREE.MeshStandardMaterial({
    color: 0xffefc8,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.32,
    roughness: 0.25,
    transparent: true,
    opacity: 0.62,
  });
  const windRings: THREE.Mesh[] = [];
  const windRingGroup = new THREE.Group();
  windRingGroup.position.set(0.18, 0.52, 0.05);
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05 + i * 0.022, 0.009, 8, 18), windRingMat);
    ring.rotation.y = Math.PI * 0.5;
    windRingGroup.add(ring);
    windRings.push(ring);
  }
  blowdryGroup.add(windRingGroup);
  // Sculpted Oak Wooden Comb (Stage 1 fluffy combing!)
  const combUnit = new THREE.Group();
  combUnit.position.set(0.32, 0.54, 0.08);
  addRoundedBox(combUnit, 0.20, 0.045, 0.022, 0.012, woodLightMat, 0, 0.04, 0);
  for (let i = -3; i <= 3; i += 1) {
    addRoundedBox(combUnit, 0.012, 0.055, 0.014, 0.004, woodMidMat, i * 0.026, -0.005, 0);
  }
  blowdryGroup.add(combUnit);
  blowdryGroup.visible = false;
  houseRoot.add(blowdryGroup);

  // 2f-5. Bedside Lotion Cream Jar on Low Stool (Master Bed)
  const lotionGroup = new THREE.Group();
  lotionGroup.position.set(2.85, 0.04, -2.35);
  addRoundedBox(lotionGroup, 0.28, 0.04, 0.28, 0.02, woodLightMat, -0.46, 0.20, 0.14);
  for (const [lx, lz] of [
    [-0.55, 0.05],
    [-0.37, 0.05],
    [-0.55, 0.23],
    [-0.37, 0.23],
  ] as const) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.19, 10), woodMidMat);
    leg.position.set(lx, 0.095, lz);
    lotionGroup.add(leg);
  }
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.075, 0.10, 20), clayMat(0xfde2c6, 0.42));
  jarBody.position.set(-0.46, 0.27, 0.14);
  jarBody.castShadow = true;
  lotionGroup.add(jarBody);
  const jarCream = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 10), whiteFabricMat);
  jarCream.scale.set(1.15, 0.45, 1.15);
  jarCream.position.set(-0.46, 0.32, 0.14);
  lotionGroup.add(jarCream);
  const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.026, 20), clayMat(0xf7b2c4, 0.4));
  jarLid.position.set(-0.34, 0.235, 0.24);
  jarLid.rotation.z = 0.25;
  lotionGroup.add(jarLid);
  lotionGroup.visible = false;
  houseRoot.add(lotionGroup);

  // 2f-6. Open Soft-Clay Bedtime Picture Book on Cloud Nest Rim (Master Bed)
  const storybookGroup = new THREE.Group();
  storybookGroup.position.set(2.85, 0.04, -2.35);
  const bookWrap = new THREE.Group();
  bookWrap.position.set(-0.08, 0.18, 0.34);
  bookWrap.rotation.x = 0.36;
  bookWrap.rotation.y = 0.18;
  // Soft mint-blue storybook covers + open cream pages
  const leftCover = addRoundedBox(bookWrap, 0.20, 0.022, 0.24, 0.008, clayMat(0x8bc9e3, 0.62), -0.10, 0, 0);
  leftCover.rotation.z = 0.18;
  const rightCover = addRoundedBox(bookWrap, 0.20, 0.022, 0.24, 0.008, clayMat(0x8bc9e3, 0.62), 0.10, 0, 0);
  rightCover.rotation.z = -0.18;
  const leftPage = addRoundedBox(bookWrap, 0.18, 0.018, 0.22, 0.006, clayMat(0xfff9ea, 0.8), -0.092, 0.016, 0);
  leftPage.rotation.z = 0.18;
  const rightPage = addRoundedBox(bookWrap, 0.18, 0.018, 0.22, 0.006, clayMat(0xfff9ea, 0.8), 0.092, 0.016, 0);
  rightPage.rotation.z = -0.18;
  // Tiny yellow moon emblem on left page
  const bookMoon = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.008, 16), clayMat(0xf7cb58, 0.45));
  bookMoon.position.set(-0.09, 0.032, -0.02);
  bookMoon.rotation.z = 0.18;
  bookWrap.add(bookMoon);
  storybookGroup.add(bookWrap);
  storybookGroup.visible = false;
  houseRoot.add(storybookGroup);

  // 2f-7. Sculpted Soft-Clay Plush Bear + Mini Star Blanket (Master Bed Pretend Play!)
  const pretendBearGroup = new THREE.Group();
  pretendBearGroup.position.set(2.85, 0.04, -2.35);
  const plushBear = new THREE.Group();
  plushBear.position.set(-0.34, 0.12, 0.24);
  const bearFurMat = clayMat(0xdca272, 0.82);
  const bearSnoutMat = clayMat(0xfce7cf, 0.84);
  const bearTorso = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), bearFurMat);
  bearTorso.scale.set(0.95, 1.15, 0.85);
  bearTorso.position.y = 0.10;
  bearTorso.castShadow = true;
  plushBear.add(bearTorso);
  const bearHead = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), bearFurMat);
  bearHead.position.set(0, 0.23, 0.01);
  bearHead.castShadow = true;
  plushBear.add(bearHead);
  for (const ex of [-0.068, 0.068]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), bearFurMat);
    ear.position.set(ex, 0.30, 0);
    plushBear.add(ear);
  }
  const bearSnout = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), bearSnoutMat);
  bearSnout.scale.set(1.15, 0.82, 0.9);
  bearSnout.position.set(0, 0.215, 0.075);
  plushBear.add(bearSnout);
  const bearNose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), clayMat(0x5d3b24, 0.4));
  bearNose.position.set(0, 0.228, 0.105);
  plushBear.add(bearNose);
  pretendBearGroup.add(plushBear);
  // Pastel blue mini star blanket that tucks over the plush bear in Stage 1!
  const bearMiniBlanket = new THREE.Group();
  bearMiniBlanket.position.set(-0.34, 0.14, 0.24);
  addRoundedBox(bearMiniBlanket, 0.26, 0.048, 0.24, 0.022, clayMat(0xb7ddf2, 0.84), 0, 0.03, 0.02);
  const starDot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 5), clayMat(0xffe17c, 0.45));
  starDot.position.set(0, 0.056, 0.02);
  bearMiniBlanket.add(starDot);
  pretendBearGroup.add(bearMiniBlanket);
  pretendBearGroup.visible = false;
  houseRoot.add(pretendBearGroup);

  // =========================================================================
  // 3. OUTDOOR SUNNY STREET + SIDEWALK + ON-TIME YELLOW SCHOOL BUS!
  //    - Street sits cleanly south of the house plinth (Z: 5.14..6.34) so the bus drives
  //      IN forward from off-screen LEFT -> stops at stop sign -> drives straight FORWARD RIGHT!
  //    - Bus is ONLY visible when picking up Doudou after an on-time morning finish!
  // =========================================================================
  const streetGroup = new THREE.Group();
  streetGroup.position.set(-8.15, -0.02, 4.32);
  // Green turf front yard (world X: -11.30..-5.00, world Z: 2.22..5.10 — zero overlap with Courtyard Garden Z: -3.45..2.16 or road base!)
  addRoundedBox(streetGroup, 6.30, 0.36, 2.88, 0.14, clayMat(0xa5d882, 0.82), 0, -0.20, -0.66);
  // Sunny paved sidewalk plaza right outside front door (world X: -11.20..-5.02, world Z: 3.92..5.10)
  addRoundedBox(streetGroup, 6.18, 0.055, 1.18, 0.03, clayMat(0xf0e4d2, 0.84), 0.04, 0.012, 0.19);
  // Continuous solid south street plinth along front yard + entire house (world X: -11.30..+5.18, world Z: 5.10..6.42)
  addRoundedBox(streetGroup, 16.48, 0.36, 1.32, 0.14, clayMat(0xa5d882, 0.82), 5.09, -0.20, 1.44);
  // Clean east-west asphalt road lane completely south of the house plinth (world X: -11.22..+5.10, world Z: 5.16..6.36)
  addRoundedBox(streetGroup, 16.32, 0.06, 1.20, 0.03, clayMat(0xcac2b8, 0.85), 5.09, 0.01, 1.44);
  // Soft cream dashed lane markings along the road
  for (let dx = -2.6; dx <= 12.6; dx += 1.15) {
    addRoundedBox(streetGroup, 0.46, 0.015, 0.07, 0.008, whiteFabricMat, dx, 0.046, 1.44, false, false);
  }

  // Yellow Bus Stop Sign standing on the lush grass edge right behind the sidewalk (world -6.88, 3.88 — unobstructed camera sightline & 0.38m clear of sidewalk lane!)
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 10), woodDarkMat);
  signPole.position.set(1.27, 0.55, -0.44);
  streetGroup.add(signPole);
  const signHead = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), clayMat(0xf8ca44, 0.45));
  signHead.rotation.x = Math.PI * 0.5;
  signHead.position.set(1.27, 1.12, -0.44);
  signHead.castShadow = true;
  streetGroup.add(signHead);

  // Yellow School Bus facing RIGHT (+X), driving forward left-to-right; ONLY visible during on-time bus_cinema!
  const busGroup = new THREE.Group();
  busGroup.position.set(0.60, 0.08, 1.44);
  const busYellow = clayMat(0xf9c83c, 0.42);
  const busOrange = clayMat(0xf09234, 0.48);
  const busWinMat = clayMat(0xc8ecfb, 0.16);
  const busDoorMat = clayMat(0xfff5dc, 0.5);
  const tireMat = clayMat(0x3e3532, 0.78);
  addRoundedBox(busGroup, 2.25, 0.92, 1.06, 0.20, busYellow, 0, 0.62, 0);
  addRoundedBox(busGroup, 2.28, 0.13, 1.08, 0.04, busOrange, 0, 0.43, 0, false, false);
  addRoundedBox(busGroup, 0.60, 0.14, 0.28, 0.06, clayMat(0xf07c92, 0.5), 0, 1.13, 0);
  // Strictly non-overlapping passenger windows (x: -0.76, -0.26, +0.20, +0.92) & boarding door (+0.58)
  for (const [wx, ww] of [
    [-0.76, 0.36],
    [-0.26, 0.40],
    [0.20, 0.32],
    [0.92, 0.28],
  ] as const) {
    addRoundedBox(busGroup, ww, 0.30, 1.08, 0.06, busWinMat, wx, 0.76, 0, false, false);
  }
  // Live waving-in-window portrait plane mounted on the center camera-facing (+Z) passenger window (wx=-0.26 — strictly clear of boarding door!)
  const BUS_WIN_TEX_SIZE = 256;
  const busWindowCanvas = document.createElement('canvas');
  busWindowCanvas.width = BUS_WIN_TEX_SIZE;
  busWindowCanvas.height = BUS_WIN_TEX_SIZE;
  const busWindowCtx = busWindowCanvas.getContext('2d')!;
  const busWindowTex = new THREE.CanvasTexture(busWindowCanvas);
  busWindowTex.colorSpace = THREE.SRGBColorSpace;
  busWindowTex.generateMipmaps = false;
  busWindowTex.minFilter = THREE.LinearFilter;
  busWindowTex.magFilter = THREE.LinearFilter;
  const busWindowBunnyMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.30),
    new THREE.MeshBasicMaterial({
      map: busWindowTex,
      transparent: true,
      side: THREE.FrontSide,
    })
  );
  busWindowBunnyMesh.position.set(-0.26, 0.76, 0.548);
  busWindowBunnyMesh.visible = false;
  busGroup.add(busWindowBunnyMesh);
  // Subtle rounded yellow window sill lip beneath the waving window (x: -0.46..-0.06 — zero overlap with door at +0.42..+0.74!)
  addRoundedBox(busGroup, 0.40, 0.032, 0.035, 0.012, busYellow, -0.26, 0.596, 0.545, false, false);
  // Cute sidewalk-facing (-Z) & camera-visible (+Z) boarding doors positioned cleanly at local x=+0.58 -> world X=-6.97
  addRoundedBox(busGroup, 0.32, 0.56, 0.06, 0.03, busDoorMat, 0.58, 0.58, -0.52, false, false);
  addRoundedBox(busGroup, 0.32, 0.56, 0.06, 0.03, busDoorMat, 0.58, 0.58, 0.52, false, false);
  // Front windshield & glowing headlights on the RIGHT (+X) nose so bus drives forward left-to-right!
  addRoundedBox(busGroup, 0.08, 0.34, 0.84, 0.03, busWinMat, 1.10, 0.76, 0, false, false);
  for (const lz of [-0.30, 0.30]) {
    const hl = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff8c8, emissive: 0xffe478, emissiveIntensity: 0.7 })
    );
    hl.position.set(1.12, 0.42, lz);
    busGroup.add(hl);
  }
  const tireGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20);
  tireGeo.rotateX(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.16, 14);
  hubGeo.rotateX(Math.PI * 0.5);
  const busWheels: THREE.Mesh[] = [];
  for (const [wx, wz] of [
    [-0.64, 0.50],
    [0.64, 0.50],
    [-0.64, -0.50],
    [0.64, -0.50],
  ]) {
    const wh = new THREE.Mesh(tireGeo, tireMat);
    wh.position.set(wx, 0.20, wz);
    wh.castShadow = true;
    busGroup.add(wh);
    const hub = new THREE.Mesh(hubGeo, whiteFabricMat);
    wh.add(hub);
    busWheels.push(wh);
  }
  busGroup.visible = false;
  streetGroup.add(busGroup);
  addPottedClayTree(streetGroup, -2.55, -1.25, 0.92);
  houseRoot.add(streetGroup);

  // =========================================================================
  // 3b. SUNNY SOFT-CLAY COURTYARD GARDEN (Connected outside Front Door!)
  //     Strictly flat open meadow inside white picket fence — ZERO clipping!
  // =========================================================================
  const gardenGroup = new THREE.Group();
  // Warm oak diorama base & lush textured meadow lawn (X: -11.35..-5.20, Z: -3.45..+2.16)
  addRoundedBox(gardenGroup, 6.18, 0.40, 5.62, 0.14, plinthBaseMat, -8.28, -0.22, -0.64, true, true);
  addRoundedBox(gardenGroup, 6.26, 0.13, 5.70, 0.06, plinthTrimMat, -8.28, -0.055, -0.64, true, true);
  const gardenLawnMat = new THREE.MeshStandardMaterial({ map: gardenGrassTex, roughness: 0.86 });
  const gardenLawn = new THREE.Mesh(new THREE.BoxGeometry(6.02, 0.05, 5.46), gardenLawnMat);
  gardenLawn.position.set(-8.28, 0.005, -0.64);
  gardenLawn.receiveShadow = true;
  gardenGroup.add(gardenLawn);

  // Warm cream clay stepping-stone path curving cleanly clear of folded front door -> Garden Arch Gate -> Lawn edge
  const stoneMat = clayMat(0xf5e8d4, 0.78);
  const steppingStones: Array<[number, number, number]> = [
    [-5.52, 3.92, 0.24],
    [-5.82, 3.38, 0.23],
    [-5.96, 2.74, 0.23],
    [-5.98, 2.04, 0.26],
    [-6.26, 1.56, 0.21],
  ];
  for (const [sx, sz, sr] of steppingStones) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.06, 0.032, 18), stoneMat);
    st.position.set(sx, 0.032, sz);
    st.receiveShadow = true;
    houseRoot.add(st);
  }

  // White rounded clay picket fence surrounding the entire garden (leaving open gate at X: -6.58..-5.42, Z: +2.02)
  const addFenceSpan = (x0: number, z0: number, x1: number, z1: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const spanLen = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const fg = new THREE.Group();
    fg.position.set((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5);
    fg.rotation.y = angle;
    addRoundedBox(fg, 0.045, 0.05, spanLen, 0.015, whiteFabricMat, 0, 0.16, 0, true, true);
    addRoundedBox(fg, 0.045, 0.05, spanLen, 0.015, whiteFabricMat, 0, 0.36, 0, true, true);
    const count = Math.max(2, Math.round(spanLen / 0.32));
    for (let i = 0; i <= count; i += 1) {
      const u = i / count - 0.5;
      addRoundedBox(fg, 0.055, 0.50, 0.11, 0.024, whiteFabricMat, 0, 0.26, u * (spanLen - 0.12), true, true);
    }
    gardenGroup.add(fg);
  };
  addFenceSpan(-11.08, -3.20, -5.42, -3.20); // North
  addFenceSpan(-11.08, -3.20, -11.08, 2.02); // West
  addFenceSpan(-5.42, -3.20, -5.42, 2.02);   // East (beside house wall)
  addFenceSpan(-11.08, 2.02, -6.58, 2.02);   // South-west (leaves wide open arch gate!)

  // Charming Wooden Garden Arch Gate at (-6.00, 2.02)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-5.98, 0, 2.02);
  addRoundedBox(gateGroup, 0.12, 1.08, 0.12, 0.03, woodMidMat, -0.56, 0.54, 0, true, true);
  addRoundedBox(gateGroup, 0.12, 1.08, 0.12, 0.03, woodMidMat, 0.56, 0.54, 0, true, true);
  addRoundedBox(gateGroup, 1.32, 0.11, 0.14, 0.04, woodMidMat, 0, 1.08, 0, true, true);
  addRoundedBox(gateGroup, 1.08, 0.06, 0.10, 0.025, woodLightMat, 0, 1.18, 0, true, true);
  // Tiny pastel blossom accent atop the wooden arch
  const archLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), clayMat(0x88cf76, 0.55));
  archLeaf.scale.set(1.5, 0.7, 0.9);
  archLeaf.position.set(-0.32, 1.22, 0.02);
  gateGroup.add(archLeaf);
  const archBloom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), clayMat(0xf99eb2, 0.5));
  archBloom.position.set(-0.24, 1.26, 0.07);
  gateGroup.add(archBloom);
  gardenGroup.add(gateGroup);

  // Cozy wooden garden bench + cute mint watering can tucked safely north of GARDEN_PLAY_BOUNDS
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-8.65, 0, -2.84);
  addRoundedBox(benchGroup, 1.28, 0.08, 0.36, 0.03, woodLightMat, 0, 0.32, 0, true, true);
  addRoundedBox(benchGroup, 1.28, 0.30, 0.07, 0.03, woodLightMat, 0, 0.56, -0.15, true, true);
  for (const bx of [-0.52, 0.52]) {
    addRoundedBox(benchGroup, 0.08, 0.32, 0.32, 0.025, woodMidMat, bx, 0.16, 0, true, true);
  }
  gardenGroup.add(benchGroup);

  const canGroup = new THREE.Group();
  canGroup.position.set(-7.58, 0, -2.76);
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.22, 16), clayMat(0x88d4c8, 0.45));
  canBody.position.y = 0.13;
  canBody.castShadow = true;
  canGroup.add(canBody);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.18, 10), clayMat(0x88d4c8, 0.45));
  canSpout.position.set(0.13, 0.18, 0);
  canSpout.rotation.z = -0.82;
  canGroup.add(canSpout);
  gardenGroup.add(canGroup);

  // Corner plump soft-clay trees & flower clusters strictly outside playable meadow bounds
  addPottedClayTree(gardenGroup, -10.68, -2.82, 1.22);
  addPottedClayTree(gardenGroup, -10.68, 1.62, 1.05);
  addPottedClayTree(gardenGroup, -5.82, -2.80, 1.12);

  const addFlowerCluster = (fx: number, fz: number, colorHex: number) => {
    const fl = new THREE.Group();
    fl.position.set(fx, 0.03, fz);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), clayMat(0x7ec56d, 0.62));
    bush.scale.set(1.25, 0.68, 1.05);
    bush.position.y = 0.10;
    bush.castShadow = true;
    fl.add(bush);
    const petalMat = clayMat(colorHex, 0.48);
    const centerMat = clayMat(0xffe16e, 0.45);
    for (const [ox, oy, oz] of [
      [-0.12, 0.22, 0.06],
      [0.08, 0.26, -0.04],
      [0.14, 0.19, 0.10],
    ]) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), petalMat);
      bloom.position.set(ox, oy, oz);
      fl.add(bloom);
      const dotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), centerMat);
      dotMesh.position.set(ox, oy + 0.045, oz);
      fl.add(dotMesh);
    }
    gardenGroup.add(fl);
  };
  addFlowerCluster(-9.85, -2.92, 0xf89bb2);
  addFlowerCluster(-6.78, -2.92, 0xffd56e);
  addFlowerCluster(-10.78, -1.20, 0xc3a8f5);
  addFlowerCluster(-10.78, 0.42, 0xffb382);
  addFlowerCluster(-6.88, 1.78, 0xf89bb2);
  addFlowerCluster(-9.45, 1.78, 0xffde74);
  addFlowerCluster(-5.68, 0.35, 0x9ad8f5);
  houseRoot.add(gardenGroup);

  // =========================================================================
  // 3c. TRUE 3D SOFT-CLAY YARN BALL + GROUND TAIL RIBBON (Inside Garden!)
  // =========================================================================
  const yarnGroup = new THREE.Group();
  const yarnBallMeshGroup = new THREE.Group();
  const yarnCore = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 18), clayMat(0xf4849c, 0.72));
  yarnCore.castShadow = true;
  yarnCore.receiveShadow = true;
  yarnBallMeshGroup.add(yarnCore);
  const bandMatA = clayMat(0xfba6b8, 0.68);
  const bandMatB = clayMat(0xdc627e, 0.72);
  for (const [rx, ry, rz, mat] of [
    [0.45, 0.2, 0.1, bandMatA],
    [-0.55, 0.85, 0.4, bandMatB],
    [1.15, -0.4, 0.8, bandMatA],
    [0.15, 1.55, -0.6, bandMatB],
  ] as const) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.024, 8, 24), mat);
    band.rotation.set(rx, ry, rz);
    yarnBallMeshGroup.add(band);
  }
  yarnBallMeshGroup.position.y = 0.19;
  yarnGroup.add(yarnBallMeshGroup);

  const yarnShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.48),
    new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  yarnShadow.rotation.x = -Math.PI * 0.5;
  yarnShadow.position.y = 0.052;
  yarnGroup.add(yarnShadow);
  yarnGroup.visible = false;
  houseRoot.add(yarnGroup);

  // Soft trailing pink yarn cord beads lying smoothly on the grass
  const YARN_TAIL_COUNT = 8;
  const yarnTailGroup = new THREE.Group();
  const yarnTailNodes: THREE.Mesh[] = [];
  const yarnTailMat = clayMat(0xec6d88, 0.68);
  for (let i = 0; i < YARN_TAIL_COUNT; i += 1) {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.024 - i * 0.0014, 10, 8), yarnTailMat);
    yarnTailGroup.add(bead);
    yarnTailNodes.push(bead);
  }
  yarnTailGroup.visible = false;
  houseRoot.add(yarnTailGroup);

  // =========================================================================
  // 4. LIVE 3D DEPTH-TESTED BILLBOARD FOR THE ORIGINAL FINE DOUDOU BUNNY!
  //    (360° Free-Orbit Yaw Lockstep + Dynamic Elevation + Real 3D Depth Occlusion!)
  // =========================================================================
  const TEX_SIZE = 512;
  const BUNNY_TEX_X = TEX_SIZE * 0.5;
  const BUNNY_TEX_Y = TEX_SIZE * 0.71; // Feet anchor inside power-of-two 512x512 sprite texture
  const BUNNY_TEX_SCALE = 3.15 * (TEX_SIZE / 640);
  const PLANE_WORLD_SIZE = 2.02; // World meters spanned by the sprite plane
  const FEET_LIFT_Y = (BUNNY_TEX_Y / TEX_SIZE - 0.5) * PLANE_WORLD_SIZE;

  const bunnyCanvas = document.createElement('canvas');
  bunnyCanvas.width = TEX_SIZE;
  bunnyCanvas.height = TEX_SIZE;
  const bunnyCtx = bunnyCanvas.getContext('2d')!;

  const bunnyTex = new THREE.CanvasTexture(bunnyCanvas);
  bunnyTex.colorSpace = THREE.SRGBColorSpace;
  bunnyTex.generateMipmaps = false;
  bunnyTex.minFilter = THREE.LinearFilter;
  bunnyTex.magFilter = THREE.LinearFilter;

  const bunnyPlaneMat = new THREE.MeshBasicMaterial({
    map: bunnyTex,
    transparent: true,
    alphaTest: 0.03,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const bunnyAnchorGroup = new THREE.Group();
  const bunnyPlane = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_WORLD_SIZE, PLANE_WORLD_SIZE), bunnyPlaneMat);
  bunnyPlane.position.set(0, FEET_LIFT_Y, 0.08);
  bunnyAnchorGroup.add(bunnyPlane);
  houseRoot.add(bunnyAnchorGroup);

  // Soft floor contact shadow disc directly beneath Doudou Bunny's feet (polygonOffset prevents rug Z-fighting!)
  const bunnyFloorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  bunnyFloorShadow.rotation.x = -Math.PI * 0.5;
  bunnyFloorShadow.position.set(1.55, 0.068, 3.05);
  houseRoot.add(bunnyFloorShadow);

  // True 3D expanding golden floor halo ring right around Guaiguai Bunny when starlight arrives!
  const reactionHaloMat = new THREE.MeshBasicMaterial({
    map: reactionHaloTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const reactionHaloMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.48), reactionHaloMat);
  reactionHaloMesh.rotation.x = -Math.PI * 0.5;
  reactionHaloMesh.position.set(1.55, 0.072, 3.05);
  reactionHaloMesh.visible = false;
  houseRoot.add(reactionHaloMesh);

  let reactionGlowAge = 10;
  let reactionGlowDur = 0.8;
  let reactionGlowTier: StarlightTier = 'light';

  const triggerReactionGlow = (tier: StarlightTier) => {
    reactionGlowTier = tier;
    reactionGlowAge = 0;
    reactionGlowDur = tier === 'complete' ? 0.92 : tier === 'wake' ? 0.78 : 0.58;
  };

  // =========================================================================
  // 4b. SECOND LIVE 3D DEPTH-TESTED BILLBOARD FOR VISITING GARDEN GUEST FRIEND!
  // =========================================================================
  const guestCanvas = document.createElement('canvas');
  guestCanvas.width = TEX_SIZE;
  guestCanvas.height = TEX_SIZE;
  const guestCtx = guestCanvas.getContext('2d')!;

  const guestTex = new THREE.CanvasTexture(guestCanvas);
  guestTex.colorSpace = THREE.SRGBColorSpace;
  guestTex.generateMipmaps = false;
  guestTex.minFilter = THREE.LinearFilter;
  guestTex.magFilter = THREE.LinearFilter;

  const guestPlaneMat = new THREE.MeshBasicMaterial({
    map: guestTex,
    transparent: true,
    alphaTest: 0.03,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const guestAnchorGroup = new THREE.Group();
  const guestPlane = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_WORLD_SIZE, PLANE_WORLD_SIZE), guestPlaneMat);
  guestPlane.position.set(0, FEET_LIFT_Y, 0.08);
  guestAnchorGroup.add(guestPlane);
  guestAnchorGroup.visible = false;
  houseRoot.add(guestAnchorGroup);

  const guestFloorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  guestFloorShadow.rotation.x = -Math.PI * 0.5;
  guestFloorShadow.position.set(GARDEN_GUEST_START[0], 0.056, GARDEN_GUEST_START[1]);
  guestFloorShadow.visible = false;
  houseRoot.add(guestFloorShadow);

  // =========================================================================
  // 5. FREE 360° ORBIT & PINCH / WHEEL ZOOM CONTROLS (NO VIEW LOCK!)
  // =========================================================================
  let orbitEnabled = true;
  let orbitOffsetAz = 0;
  let orbitOffsetPol = 0;
  let orbitZoomMul = 1.0;

  const activePointers = new Map<number, { x: number; y: number }>();
  let prevPinchDist: number | null = null;
  let lastTapTime = 0;
  let lastUserOrbitInputMs = -10_000;

  const onPointerDown = (e: PointerEvent) => {
    if (!orbitEnabled) return;
    lastUserOrbitInputMs = performance.now();
    onInteractionWake?.();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (activePointers.size === 1) {
      const now = lastUserOrbitInputMs;
      if (now - lastTapTime < 280) {
        // Double-tap resets orbit smoothly!
        orbitOffsetAz = 0;
        orbitOffsetPol = 0;
        orbitZoomMul = 1.0;
        lastTapTime = 0;
      } else {
        lastTapTime = now;
      }
      prevPinchDist = null;
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      prevPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!orbitEnabled || !activePointers.has(e.pointerId)) return;
    lastUserOrbitInputMs = performance.now();
    onInteractionWake?.();
    const prev = activePointers.get(e.pointerId)!;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      // Full unconstrained 360° horizontal orbit + generous vertical tilt!
      orbitOffsetAz -= dx * 0.0062;
      orbitOffsetPol = clamp(orbitOffsetPol - dy * 0.0046, -0.52, 0.36);
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (prevPinchDist != null && dist > 10) {
        const ratio = prevPinchDist / dist;
        orbitZoomMul = clamp(orbitZoomMul * ratio, 0.55, 1.65);
      }
      prevPinchDist = dist;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) prevPinchDist = null;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (!orbitEnabled) return;
    e.preventDefault();
    lastUserOrbitInputMs = performance.now();
    onInteractionWake?.();
    orbitZoomMul = clamp(orbitZoomMul * (1 + e.deltaY * 0.0008), 0.55, 1.65);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // =========================================================================
  // 6. CAMERA, RESIZE & PER-FRAME RENDERER
  // =========================================================================
  let fullW = window.innerWidth;
  let fullH = window.innerHeight;
  let visW = fullW;
  let visH = fullH;

  let navInitialized = false;
  let activeRoomId: ClayHomeRoomId = 'overview';
  const curTarget = new THREE.Vector3(...CLAY_ROOM_SPECS.overview.target);
  const goalTarget = new THREE.Vector3(...CLAY_ROOM_SPECS.overview.target);
  const dynamicTarget = new THREE.Vector3(...CLAY_ROOM_SPECS.overview.target);
  let curDist = CLAY_ROOM_SPECS.overview.camSpherical[0];
  let goalDist = curDist;
  let curAz = CLAY_ROOM_SPECS.overview.camSpherical[1];
  let goalAz = curAz;
  let curPol = CLAY_ROOM_SPECS.overview.camSpherical[2];
  let goalPol = curPol;

  const curBunnyPos = new THREE.Vector3(...CLAY_ROOM_SPECS.overview.bunnyPos);
  const goalBunnyPos = new THREE.Vector3(...CLAY_ROOM_SPECS.overview.bunnyPos);
  let curBunnyWorldYaw = CLAY_ROOM_SPECS.overview.bunnyWorldYaw;
  let curNightMix = 0;
  let animClock = 0;
  let lastOutfitApplied: OutfitVariantId | null = null;
  let frontDoorAngle = 0;

  // Waypoint-based hopping travel state (zero teleporting, zero wall-clipping!)
  let travelWaypoints: Array<[number, number]> = [];
  let travelSegIndex = 0;
  let travelSegOffset = 0;
  let travelTotalDist = 0;
  let travelDistDone = 0;
  let travelSpeed = 4.0;
  let isTraveling = false;
  let travelStyle: 'run' | 'walk' = 'run';
  let travelGoalX = CLAY_ROOM_SPECS.overview.bunnyPos[0];
  let travelGoalZ = CLAY_ROOM_SPECS.overview.bunnyPos[2];

  const advanceNavigation = (navParams: {
    dt: number;
    roomId: ClayHomeRoomId;
    isSleepInMasterBed: boolean;
    holdPosition: boolean;
    stayInCurrentRoom?: boolean;
  }): ClayNavStepResult => {
    const { dt, roomId, isSleepInMasterBed, holdPosition, stayInCurrentRoom = false } = navParams;
    const roomSpec = CLAY_ROOM_SPECS[roomId];
    const destSpec = isSleepInMasterBed ? CLAY_ROOM_SPECS.master_bed_wake : roomSpec;
    const destX = destSpec.bunnyPos[0];
    const destZ = destSpec.bunnyPos[2];
    const destYaw = destSpec.bunnyWorldYaw;

    // First frame boot: snap cleanly directly to the initial room (no bogus startup hop!)
    if (!navInitialized) {
      navInitialized = true;
      activeRoomId = roomId;
      goalTarget.set(...roomSpec.target);
      curTarget.copy(goalTarget);
      goalDist = roomSpec.camSpherical[0];
      curDist = goalDist;
      goalAz = roomSpec.camSpherical[1];
      curAz = goalAz;
      goalPol = roomSpec.camSpherical[2];
      curPol = goalPol;
      curBunnyPos.set(destX, destSpec.bunnyPos[1], destZ);
      goalBunnyPos.copy(curBunnyPos);
      curBunnyWorldYaw = destYaw;
      travelGoalX = destX;
      travelGoalZ = destZ;
      isTraveling = false;
      travelTotalDist = 0;
      travelDistDone = 0;
      return {
        isTraveling: false,
        travelStyle: 'run',
        travelProgress: 1,
        totalDistance: 0,
        justArrived: false,
        roomId,
      };
    }

    const leavingSchoolDeparture = activeRoomId === 'outdoor_bus' && roomId !== 'outdoor_bus';
    if (roomId !== activeRoomId) {
      activeRoomId = roomId;
      goalTarget.set(...roomSpec.target);
      goalDist = roomSpec.camSpherical[0];
      goalAz = roomSpec.camSpherical[1];
      goalPol = roomSpec.camSpherical[2];
      orbitOffsetAz = 0;
      orbitOffsetPol = 0;
      orbitZoomMul = 1.0;

      // After departing to kindergarten (by bus or on foot), silently reset Doudou inside the home
      // so she never awkwardly pops back out beside the empty bus stop and runs backwards through the door!
      if (leavingSchoolDeparture) {
        curBunnyPos.set(destX, destSpec.bunnyPos[1], destZ);
        curBunnyWorldYaw = destYaw;
        travelGoalX = destX;
        travelGoalZ = destZ;
        travelWaypoints = [];
        travelTotalDist = 0;
        travelDistDone = 0;
        isTraveling = false;
      }
    }

    // When returning to the morning task board to pick the next task, zoom out to full-house overview
    // while keeping Doudou Bunny waiting naturally right where she just finished (no silly sprint to living room!).
    if (stayInCurrentRoom) {
      isTraveling = false;
      travelWaypoints = [];
      travelTotalDist = 0;
      travelDistDone = 0;
      travelGoalX = curBunnyPos.x;
      travelGoalZ = curBunnyPos.z;
      const boardTurnRate = 1 - Math.exp(-dt * 8.5);
      curBunnyWorldYaw = wrap(curBunnyWorldYaw + wrap(0.18 - curBunnyWorldYaw) * boardTurnRate);
      return {
        isTraveling: false,
        travelStyle,
        travelProgress: 1,
        totalDistance: 0,
        justArrived: false,
        roomId: activeRoomId,
      };
    }

    if (holdPosition) {
      return {
        isTraveling: false,
        travelStyle,
        travelProgress: isTraveling && travelTotalDist > 1e-4 ? clamp(travelDistDone / travelTotalDist, 0, 1) : 1,
        totalDistance: travelTotalDist,
        justArrived: false,
        roomId: activeRoomId,
      };
    }

    // Replan doorway-respecting hopping path whenever destination changes!
    const destChanged = Math.hypot(destX - travelGoalX, destZ - travelGoalZ) > 0.08;
    if (destChanged) {
      travelGoalX = destX;
      travelGoalZ = destZ;
      goalBunnyPos.set(destX, destSpec.bunnyPos[1], destZ);

      const pts = planClayHomePath([curBunnyPos.x, curBunnyPos.z], [destX, destZ]);
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i += 1) {
        totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      }

      if (totalLen > 0.14 && pts.length >= 2) {
        travelWaypoints = pts;
        travelSegIndex = 0;
        travelSegOffset = 0;
        travelTotalDist = totalLen;
        travelDistDone = 0;
        travelStyle = totalLen >= 1.35 ? 'run' : 'walk';
        // Crisp, joyful hopping cadence: ~0.55s intra-room, ~1.0–1.5s adjacent room, ~2.1–3.0s street homecoming!
        const targetDuration = clamp(totalLen / 4.0, 0.50, 3.0);
        travelSpeed = totalLen / targetDuration;
        isTraveling = true;
      } else {
        curBunnyPos.set(destX, destSpec.bunnyPos[1], destZ);
        travelWaypoints = [];
        travelTotalDist = 0;
        travelDistDone = 0;
        isTraveling = false;
      }
    }

    let justArrived = false;
    if (isTraveling && travelWaypoints.length >= 2) {
      let stepRemaining = travelSpeed * dt;
      let segHeading = curBunnyWorldYaw;

      while (stepRemaining > 0 && travelSegIndex < travelWaypoints.length - 1) {
        const pA = travelWaypoints[travelSegIndex];
        const pB = travelWaypoints[travelSegIndex + 1];
        const dx = pB[0] - pA[0];
        const dz = pB[1] - pA[1];
        const segLen = Math.hypot(dx, dz);
        if (segLen < 1e-4) {
          travelSegIndex += 1;
          travelSegOffset = 0;
          continue;
        }
        segHeading = Math.atan2(dx, dz);
        const leftOnSeg = segLen - travelSegOffset;
        if (stepRemaining >= leftOnSeg) {
          stepRemaining -= leftOnSeg;
          travelDistDone += leftOnSeg;
          travelSegIndex += 1;
          travelSegOffset = 0;
          curBunnyPos.set(pB[0], 0.04, pB[1]);
        } else {
          travelSegOffset += stepRemaining;
          travelDistDone += stepRemaining;
          const u = travelSegOffset / segLen;
          curBunnyPos.set(lerp(pA[0], pB[0], u), 0.04, lerp(pA[1], pB[1], u));
          stepRemaining = 0;
        }
      }

      const turnRate = 1 - Math.exp(-dt * 18);
      curBunnyWorldYaw = wrap(curBunnyWorldYaw + wrap(segHeading - curBunnyWorldYaw) * turnRate);

      if (travelSegIndex >= travelWaypoints.length - 1) {
        curBunnyPos.set(destX, destSpec.bunnyPos[1], destZ);
        isTraveling = false;
        justArrived = true;
      }
    } else {
      const restTurnRate = 1 - Math.exp(-dt * 9.5);
      curBunnyWorldYaw = wrap(curBunnyWorldYaw + wrap(destYaw - curBunnyWorldYaw) * restTurnRate);
    }

    const progress =
      isTraveling && travelTotalDist > 1e-4 ? clamp(travelDistDone / travelTotalDist, 0, 1) : 1;

    return {
      isTraveling,
      travelStyle,
      travelProgress: progress,
      totalDistance: travelTotalDist,
      justArrived,
      roomId: activeRoomId,
    };
  };

  const resize = (fw: number, fh: number, vw: number, vh: number) => {
    fullW = Math.max(1, Math.round(fw));
    fullH = Math.max(1, Math.round(fh));
    visW = Math.max(200, Math.round(vw));
    visH = Math.max(180, Math.round(vh));
    renderer.setSize(fullW, fullH, false);
    camera.aspect = fullW / fullH;
    // Shift camera principal point directly to the center of the visible stage region
    // (left half on landscape iPad, top half on portrait phone!)
    const shiftX = (fullW - visW) * 0.5;
    const shiftY = (fullH - visH) * 0.5;
    camera.setViewOffset(fullW, fullH, shiftX, shiftY, fullW, fullH);
    camera.updateProjectionMatrix();
  };

  const dayBg = new THREE.Color(pal.bgDay);
  const nightBg = new THREE.Color(pal.bgNight);
  const dayHemiSky = new THREE.Color(0xfffdf8);
  const nightHemiSky = new THREE.Color(0x556db3);
  const dayHemiGnd = new THREE.Color(0xe8caa6);
  const nightHemiGnd = new THREE.Color(0x1b2138);
  const daySunCol = new THREE.Color(0xfff3de);
  const nightSunCol = new THREE.Color(0x9ab4f0);
  const dayBunnyTint = new THREE.Color(0xffffff);
  const nightBunnyTint = new THREE.Color(0xdcc2aa);
  const viewDir = new THREE.Vector3();
  const projVec = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const gardenGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.04);
  const rayHitVec = new THREE.Vector3();
  const guestWorldVec = new THREE.Vector3();
  const yarnWorldVec = new THREE.Vector3();

  const projectScreenToGardenGround = (clientX: number, clientY: number): { x: number; z: number } | null => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    ndcVec.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndcVec, camera);
    const hit = raycaster.ray.intersectPlane(gardenGroundPlane, rayHitVec);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  };

  const syncBunnyWorldPos = (x: number, z: number, yaw?: number) => {
    curBunnyPos.set(x, 0.04, z);
    goalBunnyPos.set(x, 0.04, z);
    travelGoalX = x;
    travelGoalZ = z;
    travelWaypoints = [];
    travelTotalDist = 0;
    travelDistDone = 0;
    isTraveling = false;
    if (typeof yaw === 'number' && Number.isFinite(yaw)) {
      curBunnyWorldYaw = yaw;
    }
  };

  let diningChairLift = 0;
  let lastShadowSig = '';
  let lastShadowYarnX = NaN;
  let lastShadowYarnZ = NaN;
  let lastPropShadowClock = -10;

  const renderFrame = (params: ClayHomeFrameParams) => {
    const {
      dt,
      roomId,
      propKind,
      stageIndex = 0,
      eatStage,
      foodKind,
      dinnerVariantId = 'pumpkin_riceball',
      isNightDim,
      isSleepInMasterBed,
      hideInSceneBunny,
      bunnyVisible,
      bunnyWorldOverride,
      bunnyWorldYawOverride,
      cameraTargetOverride,
      hopLiftY = 0,
      pose,
      coatId,
      outfitId,
      wearsVest,
      wearsHat,
      heldFood,
      busProgress = 0,
      guest = null,
      yarnBall = null,
    } = params;

    animClock += dt;

    // Ensure navigation has initialized if caller didn't invoke advanceNavigation yet
    if (!navInitialized) {
      advanceNavigation({ dt, roomId, isSleepInMasterBed, holdPosition: false });
    } else if (roomId !== activeRoomId) {
      activeRoomId = roomId;
      const roomSpec = CLAY_ROOM_SPECS[roomId];
      goalTarget.set(...roomSpec.target);
      goalDist = roomSpec.camSpherical[0];
      goalAz = roomSpec.camSpherical[1];
      goalPol = roomSpec.camSpherical[2];
      orbitOffsetAz = 0;
      orbitOffsetPol = 0;
      orbitZoomMul = 1.0;
    }

    const spec = CLAY_ROOM_SPECS[activeRoomId];
    // Sync outfit-coordinated 3D clay props whenever daily outfit changes
    if (outfitId !== lastOutfitApplied) {
      lastOutfitApplied = outfitId;
      const op = OUTFIT_PALETTES[outfitId] ?? OUTFIT_PALETTES.sunny_cardigan;
      foldedVestMat.color.setHex(hexNum(op.body));
      foldedVestRibMat.color.setHex(hexNum(op.rib));
      shoePropMat.color.setHex(hexNum(op.shoeUpper));
      shoeStrapMat.color.setHex(hexNum(op.shoeStrap));
      backpackBodyMat.color.setHex(hexNum(op.bpBody));
      backpackFlapMat.color.setHex(hexNum(op.bpFlap));
      canteenMat.color.setHex(hexNum(op.canteen));
      waitingCapMat.color.setHex(hexNum(op.capMid));
      waitingCapVisorMat.color.setHex(hexNum(op.capVisor));
    }

    // 2. Smooth Chase-and-Zoom Camera Choreography!
    // During long cross-room corridor hops, glide along above Doudou so the child watches every
    // joyful bound through the doorways, then zoom snugly into the destination room on arrival!
    const travelProgress =
      isTraveling && travelTotalDist > 1e-4 ? clamp(travelDistDone / travelTotalDist, 0, 1) : 1;
    const isLongTransit = isTraveling && travelTotalDist >= 1.35;

    let effGoalDist = goalDist;
    let effGoalPol = goalPol;
    if (cameraTargetOverride) {
      dynamicTarget.set(cameraTargetOverride[0], cameraTargetOverride[1], cameraTargetOverride[2]);
    } else if (isLongTransit) {
      const u = clamp((travelProgress - 0.62) / 0.38, 0, 1);
      const arrivalBlend = u * u * (3 - 2 * u);
      dynamicTarget.set(
        lerp(curBunnyPos.x, goalTarget.x, arrivalBlend),
        lerp(0.42, goalTarget.y, arrivalBlend),
        lerp(curBunnyPos.z, goalTarget.z, arrivalBlend)
      );
      const remainingDist = travelTotalDist * (1 - travelProgress);
      const chaseDist = Math.max(goalDist, clamp(10.8 + remainingDist * 0.72, 10.8, 16.5));
      effGoalDist = lerp(chaseDist, goalDist, arrivalBlend);
      effGoalPol = lerp(Math.min(goalPol, 0.96), goalPol, arrivalBlend);
    } else {
      dynamicTarget.copy(goalTarget);
    }

    const rate = 1 - Math.exp(-dt * 5.8);
    curTarget.lerp(dynamicTarget, rate);
    const visAspect = visW / Math.max(1, visH);
    const aspectScale = visAspect < 1.15 ? 1.15 / Math.max(0.62, visAspect) : 1.0;
    const heightScale = fullH / Math.max(240, visH);
    const fitBoost =
      effGoalDist > 12
        ? Math.max(aspectScale, heightScale * 0.92)
        : Math.min(1.45, Math.max(aspectScale, heightScale * 0.85));
    const desiredDist = effGoalDist * fitBoost * orbitZoomMul;
    const desiredAz = goalAz + orbitOffsetAz;
    const desiredPol = clamp(effGoalPol + orbitOffsetPol, 0.38, 1.32);
    curDist = lerp(curDist, desiredDist, rate);
    curAz = lerp(curAz, desiredAz, rate);
    curPol = lerp(curPol, desiredPol, rate);

    const sinP = Math.sin(curPol);
    camera.position.set(
      curTarget.x + curDist * sinP * Math.sin(curAz),
      curTarget.y + curDist * Math.cos(curPol),
      curTarget.z + curDist * sinP * Math.cos(curAz)
    );
    camera.lookAt(curTarget);
    camera.updateMatrixWorld();

    // 3. Smooth Day / Night lighting
    const nightGoal = isNightDim ? 1 : 0;
    curNightMix = lerp(curNightMix, nightGoal, 1 - Math.exp(-dt * 6.5));
    bgCol.copy(dayBg).lerp(nightBg, curNightMix);
    scene.background = bgCol;

    hemiLight.color.copy(dayHemiSky).lerp(nightHemiSky, curNightMix);
    hemiLight.groundColor.copy(dayHemiGnd).lerp(nightHemiGnd, curNightMix);
    hemiLight.intensity = lerp(1.42, 0.62, curNightMix);
    sunLight.color.copy(daySunCol).lerp(nightSunCol, curNightMix);
    sunLight.intensity = lerp(1.38, 0.28, curNightMix);
    fillLight.intensity = lerp(0.42, 0.14, curNightMix);

    nightLampLight.intensity = curNightMix * 4.6;
    nightShadeMat.emissiveIntensity = lerp(0.22, 1.68, curNightMix);
    diningLamp.bulbMat.emissiveIntensity =
      propKind === 'dinner_table' ? 1.25 : lerp(0.48, 0.04, curNightMix);
    livingLamp.bulbMat.emissiveIntensity = lerp(0.48, 0.04, curNightMix);

    const targetSky = curNightMix > 0.5 ? nightSkyTex : daySkyTex;
    if (windowSkyMat.map !== targetSky) {
      windowSkyMat.map = targetSky;
      windowSkyMat.emissiveMap = targetSky;
      windowSkyMat.needsUpdate = true;
    }

    let shadowDirty = false;

    // 4. Clean Dynamic Foreground Cutaway (walls slide neatly away; furniture/lamps never squash!)
    const normalizedDist = curDist / Math.max(1, fitBoost);
    const zoomFactor = clamp((13.6 - normalizedDist) / 3.8, 0, 1);
    const frontFacing = Math.cos(curAz) > 0.15;
    const allowCutaway = !(isLongTransit && travelProgress < 0.72);
    const cutZ = frontFacing && allowCutaway ? spec.cutPlaneZ : null;
    let cutawayTransitioning = false;
    for (const item of cutawayItems) {
      const prevVis = item.obj.visible;
      const prevScaleY = item.obj.scale.y;
      const shouldCut = cutZ != null && zoomFactor > 0.42 && (item.zMin + item.zMax) * 0.5 > cutZ;
      if (item.isWall) {
        const targetScale = shouldCut ? 0 : item.baseScaleY;
        item.obj.scale.y = lerp(item.obj.scale.y, targetScale, 1 - Math.exp(-dt * 24));
        item.obj.visible = item.obj.scale.y > 0.35;
        if (Math.abs(item.obj.scale.y - targetScale) > 1.5e-3) {
          cutawayTransitioning = true;
        }
      } else {
        item.obj.scale.y = item.baseScaleY;
        item.obj.visible = !shouldCut;
      }
      if (item.obj.visible !== prevVis || Math.abs(item.obj.scale.y - prevScaleY) > 0.004) {
        shadowDirty = true;
      }
    }

    // Smoothly fold wooden front door outward flush against the outer kitchen wall (-2.92 rad)
    // whenever Doudou is passing through the doorway (to bus, walking to school, or to courtyard garden)!
    const wantFrontDoorOpen =
      (propKind === 'bus_cinema' && busProgress < 0.52) ||
      (propKind === 'walk_to_school' && busProgress < 0.32) ||
      (isTraveling && curBunnyPos.x < -3.6 && curBunnyPos.x > -6.4 && curBunnyPos.z > 2.2);
    const targetDoorAngle = wantFrontDoorOpen ? -2.92 : 0;
    const prevDoorAngle = frontDoorAngle;
    frontDoorAngle = lerp(frontDoorAngle, targetDoorAngle, 1 - Math.exp(-dt * 9.5));
    frontDoorPivot.rotation.y = frontDoorAngle;
    if (Math.abs(frontDoorAngle - prevDoorAngle) > 0.004) {
      shadowDirty = true;
    }

    // School bus ONLY drives in to pick up Doudou after completing shoes ON TIME (never idles outside!)
    busGroup.visible = propKind === 'bus_cinema';

    // 5. Contextual 3D Clay Props Visibility & Animations
    donutBed.visible =
      propKind === 'wakeup_bed' ||
      propKind === 'bed_lotion' ||
      propKind === 'bed_story' ||
      propKind === 'bed_pretend' ||
      isSleepInMasterBed;
    dressBasket.visible = propKind === 'dress_basket';
    foldedVestMesh.visible = propKind === 'dress_basket' && !wearsVest;
    washStand.visible =
      propKind === 'wash_stand' ||
      propKind === 'toilet_wash' ||
      propKind === 'dinner_handwash' ||
      propKind === 'dinner_rinse';
    rinseCupMesh.visible = propKind === 'wash_stand' || propKind === 'dinner_rinse';
    cupToothbrush.visible = propKind === 'wash_stand';
    bubbleGroup.visible =
      !isTraveling &&
      (propKind === 'wash_stand' ||
        propKind === 'toilet_wash' ||
        propKind === 'dinner_handwash' ||
        propKind === 'dinner_rinse' ||
        propKind === 'bed_bath' ||
        propKind === 'bed_bath_hair');
    toddlerPotty.visible = propKind === 'toilet_potty';
    entryProps.visible = propKind === 'shoes_entry';
    waitingCapMesh.visible = propKind === 'shoes_entry' && !wearsHat;

    // 5b. Handcrafted Bedtime 3D Soft-Clay Props Visibility & Subtle Slow-Loop Animations
    footbathGroup.visible = propKind === 'bed_footbath';
    if (footbathGroup.visible) {
      footbathSteamGroup.visible = stageIndex === 0;
      footbathDryGroup.visible = stageIndex >= 1;
      if (footbathSteamGroup.visible) {
        footbathSteamPuffs.forEach((sp, idx) => {
          const ph = (animClock * 0.36 + idx * 0.25) % 1;
          sp.position.set(
            Math.sin(animClock * 1.4 + idx * 1.7) * 0.04,
            ph * 0.28,
            Math.cos(animClock * 1.2 + idx) * 0.03
          );
          sp.scale.setScalar(Math.max(0.01, Math.sin(ph * Math.PI) * (0.75 + idx * 0.1)));
        });
      }
    }

    washBumGroup.visible = propKind === 'bed_wash_bum';
    if (washBumGroup.visible) {
      wbBubbles.visible = stageIndex === 0;
      wbTowelMesh.visible = stageIndex >= 1;
    }

    const isTubBath = propKind === 'bed_bath' || propKind === 'bed_bath_hair';
    bathtubGroup.visible = isTubBath;
    if (isTubBath) {
      const isHairWash = propKind === 'bed_bath_hair';
      const isDryingStage = isHairWash ? stageIndex >= 2 : stageIndex >= 1;
      bathFoamGroup.visible = !isDryingStage;
      rubberDuck.visible = true;
      rubberDuck.position.y = 0.42 + Math.sin(animClock * 2.1) * 0.016;
      rubberDuck.rotation.y = Math.sin(animClock * 0.8) * 0.28;
      showerMistGroup.visible = isHairWash ? stageIndex === 1 : stageIndex === 0;
      if (showerMistGroup.visible) {
        showerMistDrops.forEach((drop, idx) => {
          const ph = (animClock * 1.25 + idx * 0.1) % 1;
          const ringAngle = (idx / showerMistDrops.length) * Math.PI * 2;
          const spread = 0.06 + ph * 0.16;
          drop.position.set(
            Math.cos(ringAngle) * spread + 0.12 * ph,
            0.34 - ph * 0.86,
            Math.sin(ringAngle) * spread + 0.16 * ph
          );
        });
      }
      shampooCapGroup.visible = !isTraveling && isHairWash && stageIndex === 0;
      if (shampooCapGroup.visible) {
        shampooCapGroup.position.y = 1.00 + Math.sin(animClock * 2.4) * 0.015;
      }
      earTowelMesh.visible = !isTraveling && isHairWash && stageIndex >= 2;
      bathTowelMesh.visible = isDryingStage;
    }

    blowdryGroup.visible = propKind === 'bed_blowdry';
    if (blowdryGroup.visible) {
      const isDryPhase = stageIndex === 0;
      dryerUnit.visible = isDryPhase;
      windRingGroup.visible = !isTraveling && isDryPhase;
      combUnit.visible = !isDryPhase;
      if (isDryPhase) {
        dryerUnit.rotation.z = Math.sin(animClock * 2.6) * 0.08;
        windRings.forEach((ring, idx) => {
          const ph = (animClock * 0.9 + idx * 0.33) % 1;
          ring.position.set(-ph * 0.28, Math.sin(animClock * 3 + idx) * 0.025, 0);
          ring.scale.setScalar(0.65 + ph * 0.65);
        });
      } else {
        combUnit.position.y = 0.54 + Math.sin(animClock * 2.2) * 0.04;
        combUnit.rotation.z = Math.sin(animClock * 2.2) * 0.18;
      }
    }

    lotionGroup.visible = propKind === 'bed_lotion';
    storybookGroup.visible = propKind === 'bed_story';
    if (storybookGroup.visible) {
      storybookGroup.position.y = 0.04 + Math.sin(animClock * 0.9) * 0.005;
    }

    pretendBearGroup.visible = propKind === 'bed_pretend';
    if (pretendBearGroup.visible) {
      const isTuckingBear = stageIndex >= 1;
      if (isTuckingBear) {
        plushBear.position.set(-0.34, 0.14, 0.24);
        plushBear.rotation.set(-Math.PI * 0.48, 0.15, 0);
        bearMiniBlanket.visible = true;
      } else {
        plushBear.position.set(-0.34, 0.12 + Math.abs(Math.sin(animClock * 1.4)) * 0.015, 0.24);
        plushBear.rotation.set(0, 0.35 + Math.sin(animClock * 1.4) * 0.16, Math.sin(animClock * 1.4) * 0.12);
        bearMiniBlanket.visible = false;
      }
    }

    // Dining food adapts cleanly to 3 daily breakfast sets OR 3 daily home-cooked dinner sets + 3 eating stages!
    const isDinnerDining = propKind === 'dinner_table';
    breakfastTableGroup.visible = !isDinnerDining;
    bfFoodGroup.visible = !isDinnerDining && (propKind !== 'breakfast_table' || eatStage < 2);
    bfSetCarrot.visible = foodKind === 'carrot';
    bfSetApple.visible = foodKind === 'apple';
    bfSetLeaf.visible = foodKind === 'leaf';
    bfFoodGroup.scale.setScalar(propKind === 'breakfast_table' && eatStage === 1 ? 0.68 : 1.0);

    dinnerTableGroup.visible = isDinnerDining;
    dnSetPumpkin.visible = isDinnerDining && dinnerVariantId === 'pumpkin_riceball';
    dnSetTomatoEgg.visible = isDinnerDining && dinnerVariantId === 'tomato_egg';
    dnSetStew.visible = isDinnerDining && dinnerVariantId === 'stew_pot';
    const dinnerFoodVisible = isDinnerDining && eatStage < 2;
    const dinnerFoodScale = eatStage === 1 ? 0.62 : 1.0;
    dnPumpkinFood.visible = dinnerFoodVisible;
    dnPumpkinFood.scale.setScalar(dinnerFoodScale);
    dnTomatoEggFood.visible = dinnerFoodVisible;
    dnTomatoEggFood.scale.setScalar(dinnerFoodScale);
    dnStewFood.visible = dinnerFoodVisible;
    dnStewFood.scale.setScalar(dinnerFoodScale);

    // Subtle rising clay steam puffs above hot dinner bowl during stages 0 & 1
    dinnerSteamGroup.visible = isDinnerDining && eatStage < 2;
    if (dinnerSteamGroup.visible) {
      dinnerSteamPuffs.forEach((sp, idx) => {
        const ph = (animClock * 0.42 + idx * 0.33) % 1;
        sp.position.set(
          Math.sin(animClock * 1.6 + idx * 1.9) * 0.025,
          ph * 0.22,
          Math.cos(animClock * 1.4 + idx) * 0.02
        );
        sp.scale.setScalar(Math.max(0.01, Math.sin(ph * Math.PI) * (0.7 + idx * 0.15)));
      });
    }

    // Outdoor 3D Yellow School Bus animation:
    // Drives smoothly IN from off-screen LEFT -> stops at stop sign -> Doudou climbs aboard & waves goodbye
    // from the sunny passenger window -> bus accelerates smoothly FORWARD RIGHT off-screen!
    let showBunnyInBusWindow = false;
    if (propKind === 'bus_cinema') {
      const u = clamp(busProgress, 0, 1);
      let bx = 0.60; // world X = -8.15 + 0.60 = -7.55 (right at stop sign!)
      let wheelSpin = 0;
      if (u < 0.26) {
        const k = 1 - Math.pow(1 - u / 0.26, 3);
        bx = lerp(-6.6, 0.60, k); // world X: -14.75 -> -7.55
        wheelSpin = 7.2;
      } else if (u > 0.72) {
        const k = Math.pow((u - 0.72) / 0.28, 1.85);
        bx = lerp(0.60, 12.2, k); // world X: -7.55 -> +4.05 (stays cleanly on paved road plinth!)
        wheelSpin = 8.6;
      }
      const busFadeScale = u > 0.94 ? clamp(1 - (u - 0.94) / 0.06, 0.01, 1) : 1;
      busGroup.visible = u < 0.995;
      busGroup.scale.setScalar(busFadeScale);
      busGroup.position.set(bx, 0.08 + Math.sin(animClock * 9.0) * 0.014, 1.44);
      if (wheelSpin > 0) {
        for (const w of busWheels) w.rotation.z -= dt * wheelSpin;
      }
      showBunnyInBusWindow = !isTraveling && u >= 0.48 && u < 0.995;
    } else {
      busGroup.scale.setScalar(1);
    }

    busWindowBunnyMesh.visible = showBunnyInBusWindow;
    if (showBunnyInBusWindow) {
      const S = BUS_WIN_TEX_SIZE;
      busWindowCtx.clearRect(0, 0, S, S);
      busWindowCtx.save();
      const pad = 10;
      const r = 26;
      busWindowCtx.beginPath();
      busWindowCtx.roundRect(pad, pad, S - pad * 2, S - pad * 2, r);
      busWindowCtx.clip();

      // Warm sunlit school bus cabin backdrop + cozy rear seat silhouette
      const cabinGrad = busWindowCtx.createLinearGradient(0, pad, 0, S - pad);
      cabinGrad.addColorStop(0, '#fff7df');
      cabinGrad.addColorStop(1, '#f5d9ac');
      busWindowCtx.fillStyle = cabinGrad;
      busWindowCtx.fillRect(0, 0, S, S);

      busWindowCtx.fillStyle = '#e5a96b';
      busWindowCtx.beginPath();
      busWindowCtx.roundRect(36, 152, 184, 110, 28);
      busWindowCtx.fill();

      // Draw live original Doudou Bunny wearing today's coat/vest/hat, waving goodbye through the bus window!
      const savedWinYaw = pose.root.yaw;
      pose.root.yaw = 0.08;
      withProjectionElev(14 * DEG, () => {
        drawBunny(busWindowCtx, pose, {
          x: S * 0.5,
          y: S * 1.07,
          scale: 2.38,
          coatId,
          outfitId,
          wearsVest: true,
          wearsHat: true,
          outline: false,
          shadow: false,
          fx: true,
        });
      });
      pose.root.yaw = savedWinYaw;

      // Subtle glass reflection sheen & crisp yellow window frame border
      busWindowCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      busWindowCtx.beginPath();
      busWindowCtx.moveTo(24, pad);
      busWindowCtx.lineTo(86, pad);
      busWindowCtx.lineTo(28, S - pad);
      busWindowCtx.lineTo(-10, S - pad);
      busWindowCtx.closePath();
      busWindowCtx.fill();
      busWindowCtx.restore();

      busWindowCtx.strokeStyle = '#e69b2e';
      busWindowCtx.lineWidth = 10;
      busWindowCtx.beginPath();
      busWindowCtx.roundRect(pad, pad, S - pad * 2, S - pad * 2, r);
      busWindowCtx.stroke();
      busWindowTex.needsUpdate = true;
    }

    // 6. Position Doudou Bunny 3D Billboard (driven cleanly by advanceNavigation + optional override!)
    let bunnyHiddenInsideBus = false;
    let overrideRawPoseYaw = false;
    if (bunnyWorldOverride) {
      curBunnyPos.set(...bunnyWorldOverride);
      if (typeof bunnyWorldYawOverride === 'number' && Number.isFinite(bunnyWorldYawOverride)) {
        curBunnyWorldYaw = bunnyWorldYawOverride;
      }
    } else if (propKind === 'bus_cinema' && !isTraveling) {
      overrideRawPoseYaw = true;
      const u = clamp(busProgress, 0, 1);
      if (u < 0.26) {
        // Waiting happily on the sunlit sidewalk facing the arriving yellow school bus!
        curBunnyPos.set(-5.62, 0.04, 4.36);
        curBunnyWorldYaw = -1.35;
      } else if (u < 0.40) {
        // Hop briskly west along the sunlit sidewalk (100% visible over bus roof!) to bus boarding door X=-6.97
        const walkK = clamp((u - 0.26) / 0.14, 0, 1);
        curBunnyPos.set(lerp(-5.62, -6.97, walkK), 0.04, 4.36);
        curBunnyWorldYaw = -1.57;
      } else if (u < 0.48) {
        // Turn south toward the bus side door and step neatly aboard!
        const stepK = clamp((u - 0.40) / 0.08, 0, 1);
        curBunnyPos.set(-6.97, 0.04 + stepK * 0.16, lerp(4.36, 5.18, stepK));
        curBunnyWorldYaw = 0.0;
      } else {
        // Inside the yellow school bus waving goodbye from the center passenger window!
        bunnyHiddenInsideBus = true;
      }
    } else if (propKind === 'walk_to_school' && !isTraveling) {
      overrideRawPoseYaw = true;
      const u = clamp(busProgress, 0, 1);
      if (u < 0.22) {
        // Arrived on sidewalk, looks past empty bus stop sign & gives a brave cheerful wave!
        curBunnyPos.set(-5.62, 0.04, 4.36);
        curBunnyWorldYaw = lerp(-1.35, -0.35, Math.sin((u / 0.22) * Math.PI));
      } else if (u < 0.94) {
        // Bravely walks on foot west along the sunny sidewalk in front of the empty bus stop sign!
        const walkK = clamp((u - 0.22) / 0.72, 0, 1);
        curBunnyPos.set(lerp(-5.62, -11.45, walkK), 0.04, 4.36);
        curBunnyWorldYaw = -1.57;
      } else {
        bunnyHiddenInsideBus = true;
      }
    }

    // Slight adorable figurine scale boost in full-house overview / corridor chase so kid spots Doudou in 0.1s!
    const overviewBoost = clamp((normalizedDist - 7.2) / 11.5, 0, 1);
    const worldBunnyMul = lerp(0.98, 1.32, overviewBoost);

    const inCushionOrPotty =
      !isTraveling &&
      (propKind === 'wakeup_bed' ||
        propKind === 'toilet_potty' ||
        propKind === 'bed_footbath' ||
        propKind === 'bed_bath' ||
        propKind === 'bed_bath_hair' ||
        propKind === 'bed_story' ||
        propKind === 'bed_pretend' ||
        isSleepInMasterBed);
    const inTubLift =
      !isTraveling && (propKind === 'bed_bath' || propKind === 'bed_bath_hair') ? 0.12 : 0;
    const isSeatedAtDiningChair =
      !isTraveling && (propKind === 'breakfast_table' || propKind === 'dinner_table');
    diningChairLift = lerp(
      diningChairLift,
      isSeatedAtDiningChair ? 0.25 : 0,
      1 - Math.exp(-dt * 9.5)
    );
    bunnyAnchorGroup.position.set(
      curBunnyPos.x,
      curBunnyPos.y +
        (inCushionOrPotty ? 0.065 : 0) +
        inTubLift +
        diningChairLift +
        (isTraveling ? hopLiftY : 0),
      curBunnyPos.z
    );
    bunnyAnchorGroup.quaternion.copy(camera.quaternion);
    bunnyAnchorGroup.scale.setScalar(worldBunnyMul);
    bunnyPlane.position.set(
      0,
      FEET_LIFT_Y,
      inCushionOrPotty ? 0.24 : diningChairLift > 0.08 ? 0.16 : 0.09
    );

    bunnyFloorShadow.position.set(curBunnyPos.x, 0.068 + diningChairLift * 0.94, curBunnyPos.z);
    bunnyFloorShadow.scale.setScalar(
      worldBunnyMul * (pose.shadow?.scale ?? 1) * (diningChairLift > 0.08 ? 0.78 : 1.0)
    );

    const showSprite = bunnyVisible && !hideInSceneBunny && !bunnyHiddenInsideBus;

    // Update true 3D Warm Celebration PointLight + 3D Floor Halo Ring around Guaiguai Bunny!
    if (reactionGlowAge < reactionGlowDur) {
      reactionGlowAge += dt;
      const ru = clamp(reactionGlowAge / reactionGlowDur, 0, 1);
      const attack = clamp(ru / 0.18, 0, 1);
      const decay = 1 - Math.pow(clamp((ru - 0.18) / 0.82, 0, 1), 1.65);
      const env = attack * decay;
      const peakLight =
        reactionGlowTier === 'complete' ? 3.4 : reactionGlowTier === 'wake' ? 2.5 : 1.5;
      reactionPointLight.intensity = env * peakLight;
      reactionPointLight.color.setHex(
        reactionGlowTier === 'complete' ? 0xffd378 : reactionGlowTier === 'wake' ? 0xffcb72 : 0xffe4a8
      );
      reactionPointLight.position.set(
        curBunnyPos.x,
        curBunnyPos.y + 0.92 + diningChairLift,
        curBunnyPos.z + 0.22
      );

      const haloExpand = 1 - Math.pow(1 - ru, 2.3);
      const maxScale =
        reactionGlowTier === 'complete' ? 1.68 : reactionGlowTier === 'wake' ? 1.42 : 1.12;
      reactionHaloMesh.visible = showSprite && env > 0.015;
      reactionHaloMesh.position.set(curBunnyPos.x, 0.072 + diningChairLift * 0.92, curBunnyPos.z);
      reactionHaloMesh.scale.setScalar(lerp(0.46, maxScale, haloExpand) * worldBunnyMul);
      reactionHaloMesh.rotation.z = ru * 0.65;
      reactionHaloMat.opacity =
        env * (reactionGlowTier === 'complete' ? 0.88 : reactionGlowTier === 'wake' ? 0.72 : 0.54);
    } else {
      reactionPointLight.intensity = 0;
      reactionHaloMesh.visible = false;
    }

    // Floating soap bubbles rise around Doudou Bunny during wash / toilet_wash
    if (bubbleGroup.visible) {
      bubbleGroup.position.set(curBunnyPos.x + 0.24, curBunnyPos.y + 0.42, curBunnyPos.z + 0.14);
      bubbleMeshes.forEach((bm, idx) => {
        const ph = (animClock * 0.55 + idx * 0.16) % 1;
        bm.position.set(
          Math.sin(animClock * 2.2 + idx * 1.4) * 0.24,
          ph * 0.65,
          Math.cos(animClock * 1.8 + idx) * 0.16
        );
        bm.scale.setScalar(Math.max(0.01, Math.sin(ph * Math.PI)));
      });
    }

    // 7. Compute Exact Camera Azimuth & Elevation Relative to Doudou Bunny!
    viewDir.subVectors(camera.position, curBunnyPos);
    const camAzToBunny = Math.atan2(viewDir.x, viewDir.z);
    const horizDist = Math.hypot(viewDir.x, viewDir.z);
    const camElevToBunny = clamp(Math.atan2(viewDir.y, Math.max(0.05, horizDist)), 14 * DEG, 54 * DEG);

    bunnyAnchorGroup.visible = showSprite;
    bunnyFloorShadow.visible = showSprite;

    if (showSprite) {
      // Warm candlelit tint in night mode so original Doudou Bunny blends seamlessly under Master Bed lamp
      bunnyPlaneMat.color.copy(dayBunnyTint).lerp(nightBunnyTint, curNightMix);

      // Draw ORIGINAL volumetric fine Doudou Bunny onto the 640×640 live billboard texture!
      bunnyCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      const savedYaw = pose.root.yaw;
      pose.root.yaw = (overrideRawPoseYaw ? 0 : savedYaw) + curBunnyWorldYaw - camAzToBunny;
      withProjectionElev(camElevToBunny, () => {
        drawBunny(bunnyCtx, pose, {
          x: BUNNY_TEX_X,
          y: BUNNY_TEX_Y,
          scale: BUNNY_TEX_SCALE,
          coatId,
          outfitId,
          wearsVest,
          wearsHat,
          heldFood,
          outline: false,
          shadow: false, // Floor contact shadow is handled cleanly in true 3D on the room floor!
          fx: true,
        });
      });
      pose.root.yaw = savedYaw;
      bunnyTex.needsUpdate = true;
    }

    // 7b. Render Visiting Garden Guest Animal 3D Billboard & 3D Soft-Clay Yarn Ball!
    let guestScreenX: number | null = null;
    let guestScreenY: number | null = null;
    if (guest && guest.visible) {
      guestWorldVec.set(guest.worldPos[0], guest.worldPos[1], guest.worldPos[2]);
      guestAnchorGroup.position.set(
        guestWorldVec.x,
        guestWorldVec.y + (guest.hopLiftY ?? 0),
        guestWorldVec.z
      );
      guestAnchorGroup.quaternion.copy(camera.quaternion);
      guestAnchorGroup.scale.setScalar(worldBunnyMul);
      guestAnchorGroup.visible = true;

      guestFloorShadow.position.set(guestWorldVec.x, 0.056, guestWorldVec.z);
      guestFloorShadow.scale.setScalar(worldBunnyMul * (guest.pose.shadow?.scale ?? 1));
      guestFloorShadow.visible = true;

      viewDir.subVectors(camera.position, guestWorldVec);
      const camAzToGuest = Math.atan2(viewDir.x, viewDir.z);
      const guestHoriz = Math.hypot(viewDir.x, viewDir.z);
      const camElevToGuest = clamp(Math.atan2(viewDir.y, Math.max(0.05, guestHoriz)), 14 * DEG, 54 * DEG);

      guestPlaneMat.color.copy(dayBunnyTint).lerp(nightBunnyTint, curNightMix);
      guestCtx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
      const savedGuestYaw = guest.pose.root.yaw;
      guest.pose.root.yaw = savedGuestYaw + guest.worldYaw - camAzToGuest;
      withProjectionElev(camElevToGuest, () => {
        drawGuestAnimal(guestCtx, guest.pose, {
          x: BUNNY_TEX_X,
          y: BUNNY_TEX_Y,
          scale: BUNNY_TEX_SCALE,
          guestId: guest.guestId,
          shadow: false,
          fx: true,
        });
      });
      guest.pose.root.yaw = savedGuestYaw;
      guestTex.needsUpdate = true;

      projVec.set(guestWorldVec.x, guestWorldVec.y + 0.42, guestWorldVec.z).project(camera);
      guestScreenX = (projVec.x * 0.5 + 0.5) * fullW;
      guestScreenY = (-projVec.y * 0.5 + 0.5) * fullH;
    } else {
      guestAnchorGroup.visible = false;
      guestFloorShadow.visible = false;
    }

    let yarnScreenX: number | null = null;
    let yarnScreenY: number | null = null;
    if (yarnBall && yarnBall.visible) {
      yarnGroup.visible = true;
      yarnGroup.position.set(yarnBall.x, 0, yarnBall.z);
      yarnBallMeshGroup.rotation.set(yarnBall.rotX, 0, yarnBall.rotZ);

      yarnTailGroup.visible = yarnBall.tail.length > 0;
      for (let i = 0; i < YARN_TAIL_COUNT; i += 1) {
        const pt = yarnBall.tail[Math.min(i, Math.max(0, yarnBall.tail.length - 1))];
        if (pt) {
          yarnTailNodes[i].visible = true;
          yarnTailNodes[i].position.set(pt.x, 0.055, pt.z);
        } else {
          yarnTailNodes[i].visible = false;
        }
      }

      yarnWorldVec.set(yarnBall.x, 0.18, yarnBall.z);
      projVec.copy(yarnWorldVec).project(camera);
      yarnScreenX = (projVec.x * 0.5 + 0.5) * fullW;
      yarnScreenY = (-projVec.y * 0.5 + 0.5) * fullH;
      if (
        !Number.isFinite(lastShadowYarnX) ||
        Math.hypot(yarnBall.x - lastShadowYarnX, yarnBall.z - lastShadowYarnZ) > 0.008
      ) {
        shadowDirty = true;
        lastShadowYarnX = yarnBall.x;
        lastShadowYarnZ = yarnBall.z;
      }
    } else {
      yarnGroup.visible = false;
      yarnTailGroup.visible = false;
    }

    const shadowSig = `${propKind}:${stageIndex}:${eatStage}:${foodKind}:${dinnerVariantId}:${outfitId}:${
      wearsVest ? 1 : 0
    }:${wearsHat ? 1 : 0}:${isSleepInMasterBed ? 1 : 0}:${isTraveling ? 1 : 0}:${
      busGroup.visible ? 1 : 0
    }:${yarnGroup.visible ? 1 : 0}`;
    if (shadowSig !== lastShadowSig) {
      lastShadowSig = shadowSig;
      shadowDirty = true;
    }

    if (busGroup.visible) {
      shadowDirty = true;
    } else if (
      (isTubBath || blowdryGroup.visible || pretendBearGroup.visible) &&
      animClock - lastPropShadowClock >= 0.125
    ) {
      shadowDirty = true;
      lastPropShadowClock = animClock;
    }

    if (shadowDirty) {
      renderer.shadowMap.needsUpdate = true;
    }

    // 8. Render crisp 3D Soft-Clay Home + Courtyard Garden + Original Fine Doudou Bunny & Guest Friend!
    renderer.render(scene, camera);

    // 9. Project Guaiguai Bunny's exact 3D anchor coordinate & apparent scale for starlight homing & garden taps!
    projVec.copy(bunnyAnchorGroup.position).project(camera);
    const bunnyScreenX = (projVec.x * 0.5 + 0.5) * fullW;
    const bunnyScreenY = (-projVec.y * 0.5 + 0.5) * fullH;

    // Exact screen pixel scale matching the rendered billboard height
    const distToCam = Math.max(1.5, camera.position.distanceTo(curBunnyPos));
    const worldHeightAtBunny = 2 * distToCam * Math.tan((camera.fov * DEG) * 0.5);
    const pxPerWorldMeter = fullH / worldHeightAtBunny;
    const planeScreenPx = PLANE_WORLD_SIZE * worldBunnyMul * pxPerWorldMeter;
    const bunnyScreenScale = clamp((planeScreenPx / TEX_SIZE) * BUNNY_TEX_SCALE, 0.85, 2.5);

    const targetChairLift = isSeatedAtDiningChair ? 0.25 : 0;
    const isSceneActive =
      isTraveling ||
      activePointers.size > 0 ||
      performance.now() - lastUserOrbitInputMs < 360 ||
      reactionGlowAge < reactionGlowDur ||
      curTarget.distanceToSquared(dynamicTarget) > 2e-5 ||
      Math.abs(curDist - desiredDist) > 1.5e-3 ||
      Math.abs(curAz - desiredAz) > 1.2e-3 ||
      Math.abs(curPol - desiredPol) > 1.2e-3 ||
      Math.abs(curNightMix - nightGoal) > 1.5e-3 ||
      Math.abs(frontDoorAngle - targetDoorAngle) > 1.5e-3 ||
      Math.abs(diningChairLift - targetChairLift) > 1.5e-3 ||
      cutawayTransitioning;

    return {
      bunnyScreenX,
      bunnyScreenY,
      bunnyScreenScale,
      guestScreenX,
      guestScreenY,
      yarnScreenX,
      yarnScreenY,
      camAz: camAzToBunny,
      camElev: camElevToBunny,
      isSceneActive,
    };
  };

  return {
    resize,
    setOrbitEnabled(enabled: boolean) {
      orbitEnabled = enabled;
      if (!enabled) {
        activePointers.clear();
        prevPinchDist = null;
      }
    },
    resetOrbit() {
      orbitOffsetAz = 0;
      orbitOffsetPol = 0;
      orbitZoomMul = 1.0;
      onInteractionWake?.();
    },
    projectScreenToGardenGround,
    syncBunnyWorldPos,
    triggerReactionGlow,
    advanceNavigation,
    renderFrame,
    destroy() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      bunnyTex.dispose();
      busWindowTex.dispose();
      guestTex.dispose();
      gardenGrassTex.dispose();
      woodFloorTex.dispose();
      bathTileTex.dispose();
      pubBathTileTex.dispose();
      kitchenTileTex.dispose();
      entryTileTex.dispose();
      balconyTileTex.dispose();
      rugTex.dispose();
      daySkyTex.dispose();
      nightSkyTex.dispose();
      moonArtTex.dispose();
      clockTex.dispose();
      shadowDiscTex.dispose();
      reactionHaloTex.dispose();
      renderer.dispose();
    },
  };
}
