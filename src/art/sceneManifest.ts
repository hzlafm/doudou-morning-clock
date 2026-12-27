import type { BreakfastVariantId, OutfitVariantId, SceneId } from '../core/types';

export type SpecialSceneMode =
  | 'wake_ready'
  | 'board_waiting'
  | 'bus_depart_ontime'
  | 'home_rest_late'
  | 'daytime_school_dormant'
  | 'afternoon_story'
  | 'night_sleep';

/**
 * Authoritative registry of all 37 Style-1 Plush Dollhouse Diorama scenes in /public/scenes/:
 * - Base 19 scenes (15 gentle stop-motion animated loops + 4 calm static dormant/reading scenes)
 * - +12 daily outfit variant animated scenes (mint_cardigan & sky_cardigan across dress/shoes/bus)
 * - +6 daily breakfast variant animated scenes (milk_toast & milk_buns across 3 stages)
 * Guard-tested in visualGuard.test.ts to guarantee every single file exists and is valid on disk.
 */
export const ALL_REQUIRED_SCENE_FILES = [
  'wakeup_0.webp',
  'wakeup_1.webp',
  'wakeup_done.webp',
  'dress_0.webp',
  'dress_1.webp',
  'dress_2.webp',
  'dress_0_mint.webp',
  'dress_1_mint.webp',
  'dress_2_mint.webp',
  'dress_0_sky.webp',
  'dress_1_sky.webp',
  'dress_2_sky.webp',
  'wash_0.webp',
  'wash_1.webp',
  'toilet_0.webp',
  'toilet_done.webp',
  'breakfast_0.webp',
  'breakfast_1.webp',
  'breakfast_2.webp',
  'breakfast_toast_0.webp',
  'breakfast_toast_1.webp',
  'breakfast_toast_2.webp',
  'breakfast_milkbuns_0.webp',
  'breakfast_milkbuns_1.webp',
  'breakfast_milkbuns_2.webp',
  'shoes_0.webp',
  'shoes_1.webp',
  'shoes_0_mint.webp',
  'shoes_1_mint.webp',
  'shoes_0_sky.webp',
  'shoes_1_sky.webp',
  'bus_ontime.webp',
  'bus_ontime_mint.webp',
  'bus_ontime_sky.webp',
  'daytime_dormant.webp',
  'afternoon_story.webp',
  'night_sleep.webp',
] as const;

export type SceneFileName = (typeof ALL_REQUIRED_SCENE_FILES)[number];

/**
 * Calm reading & dormant scenes intentionally kept static to protect eye rest and prevent screen staring.
 */
export const STATIC_CALM_SCENE_FILES: readonly SceneFileName[] = [
  'toilet_0.webp',
  'daytime_dormant.webp',
  'afternoon_story.webp',
  'night_sleep.webp',
] as const;

/**
 * All 33 active task & celebration scenes upgraded to gentle background-locked stop-motion animated WebP loops.
 * Guard-tested in visualGuard.test.ts to prevent accidental overwrite with static frames or bloated lossless files.
 */
export const ANIMATED_SCENE_FILES: readonly SceneFileName[] = ALL_REQUIRED_SCENE_FILES.filter(
  (f) => !(STATIC_CALM_SCENE_FILES as readonly string[]).includes(f)
);

function resolveOutfitBusFile(outfitId: OutfitVariantId): SceneFileName {
  if (outfitId === 'mint_cardigan') return 'bus_ontime_mint.webp';
  if (outfitId === 'sky_cardigan') return 'bus_ontime_sky.webp';
  return 'bus_ontime.webp';
}

function resolveOutfitDressFile(outfitId: OutfitVariantId, stage: 0 | 1 | 2): SceneFileName {
  if (outfitId === 'mint_cardigan') {
    return stage === 0 ? 'dress_0_mint.webp' : stage === 1 ? 'dress_1_mint.webp' : 'dress_2_mint.webp';
  }
  if (outfitId === 'sky_cardigan') {
    return stage === 0 ? 'dress_0_sky.webp' : stage === 1 ? 'dress_1_sky.webp' : 'dress_2_sky.webp';
  }
  return stage === 0 ? 'dress_0.webp' : stage === 1 ? 'dress_1.webp' : 'dress_2.webp';
}

function resolveOutfitShoesFile(outfitId: OutfitVariantId, stage: 0 | 1): SceneFileName {
  if (outfitId === 'mint_cardigan') {
    return stage === 0 ? 'shoes_0_mint.webp' : 'shoes_1_mint.webp';
  }
  if (outfitId === 'sky_cardigan') {
    return stage === 0 ? 'shoes_0_sky.webp' : 'shoes_1_sky.webp';
  }
  return stage === 0 ? 'shoes_0.webp' : 'shoes_1.webp';
}

function resolveBreakfastFile(breakfastId: BreakfastVariantId, stage: 0 | 1 | 2): SceneFileName {
  if (breakfastId === 'milk_toast') {
    return stage === 0
      ? 'breakfast_toast_0.webp'
      : stage === 1
      ? 'breakfast_toast_1.webp'
      : 'breakfast_toast_2.webp';
  }
  if (breakfastId === 'milk_buns') {
    return stage === 0
      ? 'breakfast_milkbuns_0.webp'
      : stage === 1
      ? 'breakfast_milkbuns_1.webp'
      : 'breakfast_milkbuns_2.webp';
  }
  return stage === 0 ? 'breakfast_0.webp' : stage === 1 ? 'breakfast_1.webp' : 'breakfast_2.webp';
}

export function resolvePlushSceneFileName(params: {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
}): SceneFileName {
  const {
    sceneId = 'bed_wakeup',
    stageIndex = 0,
    isCelebrating = false,
    isLateDeparture = false,
    specialMode,
    outfitId = 'sunny_cardigan',
    breakfastId = 'porridge_buns',
  } = params;

  if (specialMode) {
    switch (specialMode) {
      case 'wake_ready':
        return 'wakeup_0.webp';
      case 'board_waiting':
        return 'wakeup_done.webp';
      case 'bus_depart_ontime':
        return resolveOutfitBusFile(outfitId);
      case 'home_rest_late':
        return 'afternoon_story.webp';
      case 'daytime_school_dormant':
        return 'daytime_dormant.webp';
      case 'afternoon_story':
        return 'afternoon_story.webp';
      case 'night_sleep':
        return 'night_sleep.webp';
    }
  }

  switch (sceneId) {
    case 'bed_wakeup':
      if (isCelebrating) return 'wakeup_done.webp';
      return stageIndex === 0 ? 'wakeup_0.webp' : 'wakeup_1.webp';

    case 'wardrobe_dress': {
      const st: 0 | 1 | 2 = isCelebrating ? 2 : stageIndex === 0 ? 0 : stageIndex === 1 ? 1 : 2;
      return resolveOutfitDressFile(outfitId, st);
    }

    case 'sink_wash':
      if (isCelebrating) return 'wash_1.webp';
      return stageIndex === 0 ? 'wash_0.webp' : 'wash_1.webp';

    case 'toilet_sit':
      return isCelebrating ? 'toilet_done.webp' : 'toilet_0.webp';

    case 'table_breakfast': {
      const st: 0 | 1 | 2 = isCelebrating ? 2 : stageIndex === 0 ? 0 : stageIndex === 1 ? 1 : 2;
      return resolveBreakfastFile(breakfastId, st);
    }

    case 'door_shoes':
      if (isCelebrating) {
        return isLateDeparture ? 'afternoon_story.webp' : resolveOutfitBusFile(outfitId);
      }
      return resolveOutfitShoesFile(outfitId, stageIndex === 0 ? 0 : 1);
  }
}

export function resolvePlushSceneImage(params: {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
}): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}scenes/${resolvePlushSceneFileName(params)}`;
}
