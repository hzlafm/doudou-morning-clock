import type { BreakfastVariantId, SceneId } from '../../core/types';
import type { PropSceneKind } from './stageProps';
import type { BaseClipId, BunnyFoodKind, MorningActionId, SpecialSceneMode } from './types';

export interface ResolvedBunnyStagePlan {
  /** Either one of the 6 morning exclusive action beats OR one of the 16 base clips */
  mode: 'morning_action' | 'base_clip';
  morningActionId?: MorningActionId;
  baseClipId?: BaseClipId;
  propKind: PropSceneKind;
  eatStage: 0 | 1 | 2;
  /** Desired steady-state vest when settled on home rug (physical continuity never teleports during pat!) */
  targetVest: boolean;
  /** Desired steady-state coordinated outing cap when settled on home rug */
  targetHat: boolean;
  /** Default yaw for base_clip mode */
  baseYaw: number;
  /** Allow gentle foot-stomp reminder pulse (strictly false on toilet & dormant!) */
  allowAlertThump: boolean;
  /** True while Doudou Bunny is away at kindergarten (left by bus or on foot) so home stays quietly empty */
  hideBunnyInHome?: boolean;
}

export function resolveBreakfastFoodKind(breakfastId: BreakfastVariantId = 'porridge_buns'): BunnyFoodKind {
  if (breakfastId === 'milk_toast') return 'apple';
  if (breakfastId === 'milk_buns') return 'leaf';
  return 'carrot';
}

/**
 * Decides whether the daytime dormant home stays peacefully empty (away at kindergarten)
 * or shows Guaiguai Bunny resting at home (e.g. after returning home to play in the garden,
 * listen to today's story, finish dinner, or aborting the morning session).
 */
export function resolveDaytimeDormantSceneMode(params: {
  isDinnerRehearsalActive: boolean;
  wasAbortedByParent: boolean;
  dinnerCompletedToday: boolean;
  isPlayingCurrentStory: boolean;
  hasReturnedHomeFromSchool: boolean;
}): SpecialSceneMode {
  if (
    params.isDinnerRehearsalActive ||
    params.wasAbortedByParent ||
    params.dinnerCompletedToday ||
    params.isPlayingCurrentStory ||
    params.hasReturnedHomeFromSchool
  ) {
    return 'home_rest_late';
  }
  return 'daytime_school_dormant';
}

export function resolveBunnyStagePlan(params: {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
  isDressed?: boolean;
  isPaused?: boolean;
  isBoardIdle?: boolean;
}): ResolvedBunnyStagePlan {
  const {
    sceneId = 'bed_wakeup',
    stageIndex = 0,
    isCelebrating = false,
    isLateDeparture = false,
    specialMode,
    isDressed = false,
    isPaused = false,
    isBoardIdle = false,
  } = params;

  if (specialMode) {
    switch (specialMode) {
      case 'wake_ready':
        return {
          mode: 'base_clip',
          baseClipId: 'sleep',
          propKind: 'wakeup_bed',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.42,
          allowAlertThump: false,
        };
      case 'board_waiting':
        return {
          mode: 'base_clip',
          baseClipId: isBoardIdle ? 'loading' : 'sit',
          propKind: 'none',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: 0.22,
          allowAlertThump: true,
        };
      case 'bus_depart_ontime':
        return {
          mode: 'morning_action',
          morningActionId: 'shoes_2',
          propKind: 'bus_cinema',
          eatStage: 0,
          targetVest: true,
          targetHat: true,
          baseYaw: 0,
          allowAlertThump: false,
        };
      case 'afternoon_story':
        return {
          mode: 'base_clip',
          baseClipId: 'sit',
          propKind: 'none',
          eatStage: 0,
          targetVest: true,
          targetHat: false,
          baseYaw: 0.16,
          allowAlertThump: false,
        };
      case 'daytime_school_dormant':
        return {
          mode: 'base_clip',
          baseClipId: 'idle',
          propKind: 'none',
          eatStage: 0,
          targetVest: true,
          targetHat: false,
          baseYaw: 0.14,
          allowAlertThump: false,
          hideBunnyInHome: true,
        };
      case 'home_rest_late':
        return {
          mode: 'base_clip',
          baseClipId: 'sit',
          propKind: 'none',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: 0.12,
          allowAlertThump: false,
        };
      case 'night_sleep':
        return {
          mode: 'base_clip',
          baseClipId: 'sleep',
          propKind: 'wakeup_bed',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.42,
          allowAlertThump: false,
        };
    }
  }

  // Parent paused active task -> calm loading thinking pose (never stresses the child!)
  if (isPaused && !isCelebrating) {
    return {
      mode: 'base_clip',
      baseClipId: 'loading',
      propKind: sceneId === 'toilet_sit' ? 'toilet_potty' : 'none',
      eatStage: 0,
      targetVest: sceneId === 'bed_wakeup' ? false : isDressed || sceneId !== 'wardrobe_dress',
      targetHat: sceneId === 'door_shoes' && stageIndex >= 1,
      baseYaw: 0.12,
      allowAlertThump: false,
    };
  }

  switch (sceneId) {
    case 'bed_wakeup':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'wakeup_bed',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.25,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wakeup_0' : 'wakeup_1',
        propKind: 'wakeup_bed',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.45,
        allowAlertThump: true,
      };

    case 'wardrobe_dress':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'dress_basket',
          eatStage: 0,
          targetVest: true,
          targetHat: false,
          baseYaw: -0.2,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'dress_0' : stageIndex === 1 ? 'dress_1' : 'dress_2',
        propKind: 'dress_basket',
        eatStage: 0,
        targetVest: stageIndex >= 1,
        targetHat: false,
        baseYaw: -0.45,
        allowAlertThump: true,
      };

    case 'sink_wash':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'wash_stand',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: -0.2,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'wash_stand',
        eatStage: 0,
        targetVest: isDressed,
        targetHat: false,
        baseYaw: -0.25,
        allowAlertThump: true,
      };

    case 'toilet_sit':
      if (isCelebrating) {
        // Upon tapping "上完洗手啦": potty lid closes & bunny washes soapy paws at handwash stand!
        return {
          mode: 'morning_action',
          morningActionId: 'toilet_1',
          propKind: 'toilet_wash',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: 'toilet_0',
        propKind: 'toilet_potty',
        eatStage: 0,
        targetVest: isDressed,
        targetHat: false,
        baseYaw: -0.58,
        allowAlertThump: false, // STRICT: NEVER rush or thump on toilet!
      };

    case 'table_breakfast':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'breakfast_table',
          eatStage: 2,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: -0.2,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId:
          stageIndex === 0 ? 'breakfast_0' : stageIndex === 1 ? 'breakfast_1' : 'breakfast_2',
        propKind: 'breakfast_table',
        eatStage: stageIndex === 0 ? 0 : stageIndex === 1 ? 1 : 2,
        targetVest: isDressed,
        targetHat: false,
        baseYaw: -0.22,
        allowAlertThump: true,
      };

    case 'door_shoes':
      if (isCelebrating) {
        if (isLateDeparture) {
          // Missed the school bus: hops out front door, sees empty bus stop, bravely walks to kindergarten!
          return {
            mode: 'base_clip',
            baseClipId: 'walk',
            propKind: 'walk_to_school',
            eatStage: 0,
            targetVest: true,
            targetHat: true,
            baseYaw: 0,
            allowAlertThump: false,
          };
        }
        // On-time departure grand finale: School bus drives in from left -> picks up bunny -> drives forward!
        return {
          mode: 'morning_action',
          morningActionId: 'shoes_2',
          propKind: 'bus_cinema',
          eatStage: 0,
          targetVest: true,
          targetHat: true,
          baseYaw: 0,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'shoes_0' : 'shoes_1',
        propKind: 'shoes_entry',
        eatStage: 0,
        targetVest: true,
        targetHat: stageIndex >= 1,
        baseYaw: -0.24,
        allowAlertThump: true,
      };

    case 'dinner_handwash':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'dinner_handwash',
          eatStage: 0,
          targetVest: true,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'toilet_1' : 'wash_1',
        propKind: 'dinner_handwash',
        eatStage: 0,
        targetVest: true,
        targetHat: false,
        baseYaw: -0.24,
        allowAlertThump: false,
      };

    case 'table_dinner':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'dinner_table',
          eatStage: 2,
          targetVest: true,
          targetHat: false,
          baseYaw: -0.2,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId:
          stageIndex === 0 ? 'breakfast_0' : stageIndex === 1 ? 'breakfast_1' : 'breakfast_2',
        propKind: 'dinner_table',
        eatStage: stageIndex === 0 ? 0 : stageIndex === 1 ? 1 : 2,
        targetVest: true,
        targetHat: false,
        baseYaw: -0.22,
        allowAlertThump: false,
      };

    case 'dinner_rinse':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'dinner_rinse',
          eatStage: 0,
          targetVest: true,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'dinner_rinse',
        eatStage: 0,
        targetVest: true,
        targetHat: false,
        baseYaw: -0.25,
        allowAlertThump: false,
      };

    case 'bed_brush':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'wash_stand',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'wash_stand',
        eatStage: 0,
        targetVest: isDressed,
        targetHat: false,
        baseYaw: -0.25,
        allowAlertThump: false,
      };

    case 'bed_footbath':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_footbath',
          eatStage: 0,
          targetVest: isDressed,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: stageIndex === 0 ? 'base_clip' : 'morning_action',
        ...(stageIndex === 0 ? { baseClipId: 'sit' as const } : { morningActionId: 'wash_1' as const }),
        propKind: 'bed_footbath',
        eatStage: 0,
        targetVest: isDressed,
        targetHat: false,
        baseYaw: -0.22,
        allowAlertThump: false,
      };

    case 'bed_wash_bum':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_wash_bum',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.2,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'bed_wash_bum',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.28,
        allowAlertThump: false,
      };

    case 'bed_bath':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_bath',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.18,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'bed_bath',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.18,
        allowAlertThump: false,
      };

    case 'bed_bath_hair':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_bath_hair',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.18,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : stageIndex === 1 ? 'toilet_1' : 'wash_1',
        propKind: 'bed_bath_hair',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.18,
        allowAlertThump: false,
      };

    case 'bed_blowdry':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_blowdry',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.22,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_1' : 'dress_2',
        propKind: 'bed_blowdry',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.24,
        allowAlertThump: false,
      };

    case 'bed_lotion':
      if (isCelebrating) {
        return {
          mode: 'base_clip',
          baseClipId: 'purr360',
          propKind: 'bed_lotion',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.24,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'morning_action',
        morningActionId: stageIndex === 0 ? 'wash_0' : 'wash_1',
        propKind: 'bed_lotion',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.28,
        allowAlertThump: false,
      };

    case 'bed_story':
      if (isCelebrating || stageIndex >= 2) {
        return {
          mode: 'base_clip',
          baseClipId: 'sleep',
          propKind: 'wakeup_bed',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.42,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'base_clip',
        baseClipId: 'sit',
        propKind: 'bed_story',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.28,
        allowAlertThump: false,
      };

    case 'bed_pretend':
      if (isCelebrating || stageIndex >= 2) {
        return {
          mode: 'base_clip',
          baseClipId: 'sleep',
          propKind: 'wakeup_bed',
          eatStage: 0,
          targetVest: false,
          targetHat: false,
          baseYaw: -0.42,
          allowAlertThump: false,
        };
      }
      return {
        mode: 'base_clip',
        baseClipId: 'sit',
        propKind: 'bed_pretend',
        eatStage: 0,
        targetVest: false,
        targetHat: false,
        baseYaw: -0.28,
        allowAlertThump: false,
      };
  }
}
