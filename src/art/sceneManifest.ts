import type { SceneId } from '../core/types';

export type SpecialSceneMode =
  | 'wake_ready'
  | 'board_waiting'
  | 'bus_depart_ontime'
  | 'home_rest_late'
  | 'daytime_school_dormant'
  | 'afternoon_story'
  | 'night_sleep';

/**
 * Authoritative registry of all 19 Style-1 Plush Dollhouse Diorama photographs in /public/scenes/.
 * Guard-tested in visualGuard.test.ts to guarantee every single file exists and is non-empty on disk.
 */
export const ALL_REQUIRED_SCENE_FILES = [
  'wakeup_0.webp',
  'wakeup_1.webp',
  'wakeup_done.webp',
  'dress_0.webp',
  'dress_1.webp',
  'dress_2.webp',
  'wash_0.webp',
  'wash_1.webp',
  'toilet_0.webp',
  'toilet_done.webp',
  'breakfast_0.webp',
  'breakfast_1.webp',
  'breakfast_2.webp',
  'shoes_0.webp',
  'shoes_1.webp',
  'bus_ontime.webp',
  'daytime_dormant.webp',
  'afternoon_story.webp',
  'night_sleep.webp',
] as const;

export type SceneFileName = (typeof ALL_REQUIRED_SCENE_FILES)[number];

/**
 * Scenes upgraded to gentle background-locked stop-motion animated WebP loops.
 * Guard-tested in visualGuard.test.ts to prevent accidental overwrite with static frames or bloated lossless files.
 */
export const ANIMATED_SCENE_FILES: readonly SceneFileName[] = [
  'wash_0.webp',
  'wash_1.webp',
  'breakfast_0.webp',
  'breakfast_1.webp',
] as const;

export function resolvePlushSceneFileName(params: {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
}): SceneFileName {
  const {
    sceneId = 'bed_wakeup',
    stageIndex = 0,
    isCelebrating = false,
    isLateDeparture = false,
    specialMode,
  } = params;

  if (specialMode) {
    switch (specialMode) {
      case 'wake_ready':
        return 'wakeup_0.webp';
      case 'board_waiting':
        return 'wakeup_done.webp';
      case 'bus_depart_ontime':
        return 'bus_ontime.webp';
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

    case 'wardrobe_dress':
      if (isCelebrating) return 'dress_2.webp';
      if (stageIndex === 0) return 'dress_0.webp';
      if (stageIndex === 1) return 'dress_1.webp';
      return 'dress_2.webp';

    case 'sink_wash':
      if (isCelebrating) return 'wash_1.webp';
      return stageIndex === 0 ? 'wash_0.webp' : 'wash_1.webp';

    case 'toilet_sit':
      return isCelebrating ? 'toilet_done.webp' : 'toilet_0.webp';

    case 'table_breakfast':
      if (isCelebrating) return 'breakfast_2.webp';
      if (stageIndex === 0) return 'breakfast_0.webp';
      if (stageIndex === 1) return 'breakfast_1.webp';
      return 'breakfast_2.webp';

    case 'door_shoes':
      if (isCelebrating) {
        return isLateDeparture ? 'afternoon_story.webp' : 'bus_ontime.webp';
      }
      return stageIndex === 0 ? 'shoes_0.webp' : 'shoes_1.webp';
  }
}

export function resolvePlushSceneImage(params: {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
}): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}scenes/${resolvePlushSceneFileName(params)}`;
}
