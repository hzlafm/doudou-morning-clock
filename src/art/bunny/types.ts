import type {
  BreakfastVariantId,
  BunnyCoatId,
  DinnerVariantId,
  GardenGuestId,
  OutfitVariantId,
  SceneId,
} from '../../core/types';

export type SpecialSceneMode =
  | 'wake_ready'
  | 'board_waiting'
  | 'bus_depart_ontime'
  | 'home_rest_late'
  | 'daytime_school_dormant'
  | 'afternoon_story'
  | 'night_sleep';

export type BaseClipId =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'loading'
  | 'lieDown'
  | 'sleep'
  | 'wake'
  | 'pawLeft'
  | 'pawRight'
  | 'pawBoth'
  | 'spinFall'
  | 'purr360'
  | 'stretch'
  | 'meow'
  | 'roll';

export type MorningActionId =
  | 'wakeup_0'
  | 'wakeup_1'
  | 'dress_0'
  | 'dress_1'
  | 'dress_2'
  | 'wash_0'
  | 'wash_1'
  | 'toilet_0'
  | 'toilet_1'
  | 'breakfast_0'
  | 'breakfast_1'
  | 'breakfast_2'
  | 'shoes_0'
  | 'shoes_1'
  | 'shoes_2';

export type BunnyFoodKind = 'carrot' | 'apple' | 'leaf';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Proj2 {
  x: number;
  y: number;
  depth: number;
}

export interface Pose {
  root: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; pivotY: number; squash: number };
  pelvis: { x: number; y: number; z: number; roll: number };
  chest: { x: number; y: number; z: number; roll: number };
  head: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  earL: { pitch: number; splay: number };
  earR: { pitch: number; splay: number };
  legFL: { x: number; y: number; z: number; curl: number };
  legFR: { x: number; y: number; z: number; curl: number };
  legBL: { x: number; y: number; z: number; curl: number };
  legBR: { x: number; y: number; z: number; curl: number };
  tail: { lift: number; side: number; wave: number; phase: number; ground: number };
  eyes: { open: number; lookX: number; lookY: number; happy: number; dizzy: number; phase: number };
  mouth: { open: number };
  spinner: { alpha: number; phase: number };
  shadow: { alpha: number; scale: number };
  fx: {
    zzz: number;
    hearts: number;
    stars: number;
    impactL: number;
    impactR: number;
    purr: number;
    meow: number;
    loud: number;
    bubbles?: number;
    sparkles?: number;
    phase: number;
  };
  _earTip?: number;
  _noseTwitch?: number;
}

export interface HeldFoodSpec {
  kind: BunnyFoodKind;
  bite: number;
  nibble: number;
  crumbs: number;
  crumbPhase?: number;
}

export interface CoordinatedOutfitPalette {
  id: OutfitVariantId;
  label: string;
  body: string;
  rib: string;
  collar: string;
  btn: string;
  rim: string;
  capHi: string;
  capMid: string;
  capLo: string;
  capVisor: string;
  capRim: string;
  shoeUpper: string;
  shoeRim: string;
  shoeSole: string;
  shoeStrap: string;
  bpBody: string;
  bpFlap: string;
  bpPocket: string;
  bpRim: string;
  canteen: string;
  canteenRim: string;
  canteenCap: string;
}

export type StarlightTier = 'light' | 'wake' | 'complete';

export interface PatCommand {
  id: number;
  /** Client viewport X/Y of the clicked button center */
  clientX: number;
  clientY: number;
  /** Semantic feedback tier: light (switch/nudge), wake (start morning/dinner), complete (task check-off!) */
  kind: 'left' | 'right' | 'both';
  tier?: StarlightTier;
}

export interface DoudouBunnySceneProps {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
  isNightDim?: boolean;
  coatId?: BunnyCoatId;
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
  dinnerVariantId?: DinnerVariantId;
  /** Whether dress task is already finished/skipped (controls physical vest continuity) */
  isDressed?: boolean;
  /** Whether current task is paused by parent (triggers calm loading pose) */
  isPaused?: boolean;
  /** Whether child has paused >10s on board waiting (triggers gentle loading pose) */
  isBoardIdle?: boolean;
  /** Increments when a 1-min or 5/10-min reminder fires (brief meow stomp, never on toilet) */
  alertPulseId?: number;
  /** Button-patting command triggered whenever child taps an option/button */
  patCommand?: PatCommand | null;
  /** Afternoon on-time 2-minute reward playground mode (runs outside to 3D garden with guest friend!) */
  rewardPlayActive?: boolean;
  /** Today's visiting forest kindergarten friend in the garden */
  guestId?: GardenGuestId;
  /** Called once Doudou Bunny hops out the front door and arrives on the garden lawn */
  onGardenArrived?: () => void;
  /** Called when bunny finishes farewell & returns to living room rug to rest */
  onRewardPlayEnd?: () => void;
  /** Called during 2-minute afternoon yarn reward when bunny bats yarn, gets petted, rolls, or gets dizzy */
  onRewardInteraction?: (kind: 'bat' | 'pet' | 'roll' | 'dizzy') => void;
  /** Called when child taps or interacts with the visiting guest animal in the garden */
  onGuestInteraction?: (guestId: GardenGuestId) => void;
}
