import type { BreakfastVariantId, OutfitVariantId, VoicePackId } from '../core/types';

/**
 * Voice packs recorded from the full 184-line Guaiguai Bunny script (乖乖兔语音脚本.md).
 * Legacy packs (xiaoxiao / xiaoyi / yunxia / yunxi) keep their 48 prepackaged clips and
 * cleanly fall back to legacy keys (or stay silent for extra idle/yarn chatter).
 */
export const FULL_SCRIPT_VOICE_PACK_IDS = new Set<VoicePackId>(['longpaopao', 'zhiying']);

export function isFullScriptVoicePack(voicePackId: VoicePackId): boolean {
  return FULL_SCRIPT_VOICE_PACK_IDS.has(voicePackId);
}

export interface VoicePoolSpec {
  /** Exact MP3 keys available in full 184-line voice packs (longpaopao, zhiying). */
  keys: readonly string[];
  /** Legacy MP3 key in the 48-clip packs (xiaoxiao, xiaoyi, yunxia, yunxi), or null to skip. */
  legacyKey: string | null;
}

export const VOICE_POOLS = {
  // 1. Sound test & wakeup
  sys_sound_test: {
    keys: ['sys_sound_test_1', 'sys_sound_test_2'],
    legacyKey: 'sys_sound_test',
  },
  wakeup_start: {
    keys: ['wakeup_start_1', 'wakeup_start_2', 'wakeup_start_3', 'wakeup_start_4'],
    legacyKey: 'wakeup_start',
  },
  wakeup_idle: {
    keys: ['wakeup_idle_1', 'wakeup_idle_2', 'wakeup_idle_3', 'wakeup_idle_4'],
    legacyKey: null,
  },
  wakeup_done: {
    keys: ['wakeup_done_1', 'wakeup_done_2', 'wakeup_done_3', 'wakeup_done_4'],
    legacyKey: 'wakeup_done',
  },

  // 2. Board waiting & quick actions
  board_mutter: {
    keys: [
      'board_mutter_1',
      'board_mutter_2',
      'board_mutter_3',
      'board_mutter_4',
      'board_mutter_5',
      'board_mutter_6',
    ],
    legacyKey: null,
  },
  board_ask: {
    keys: ['board_ask_1', 'board_ask_2', 'board_ask_3'],
    legacyKey: 'sys_board_idle_ask',
  },
  board_wait: {
    keys: ['board_wait_1', 'board_wait_2', 'board_wait_3'],
    legacyKey: 'sys_board_idle_ask',
  },
  board_quick_done: {
    keys: [
      'board_quick_done_1',
      'board_quick_done_2',
      'board_quick_done_3',
      'board_quick_done_4',
      'board_quick_done_5',
      'board_quick_done_6',
    ],
    legacyKey: null,
  },
  action_switch_board: {
    keys: ['action_switch_board_1', 'action_switch_board_2'],
    legacyKey: null,
  },
  action_switch_toilet: {
    keys: ['action_switch_toilet_1', 'action_switch_toilet_2'],
    legacyKey: 'toilet_start',
  },
  action_resume: {
    keys: ['action_resume_1', 'action_resume_2', 'action_resume_3'],
    legacyKey: null,
  },
  action_undo: {
    keys: ['action_undo_1', 'action_undo_2'],
    legacyKey: null,
  },

  // 3. Dress
  dress_start_sunny: {
    keys: ['dress_start_sunny_1', 'dress_start_sunny_2'],
    legacyKey: 'dress_start',
  },
  dress_start_mint: {
    keys: ['dress_start_mint_1', 'dress_start_mint_2'],
    legacyKey: 'dress_start',
  },
  dress_start_sky: {
    keys: ['dress_start_sky_1', 'dress_start_sky_2'],
    legacyKey: 'dress_start',
  },
  dress_mutter: {
    keys: [
      'dress_mutter_1',
      'dress_mutter_2',
      'dress_mutter_3',
      'dress_mutter_4',
      'dress_mutter_5',
      'dress_mutter_6',
    ],
    legacyKey: null,
  },
  dress_mid: {
    keys: ['dress_mid_1', 'dress_mid_2', 'dress_mid_3'],
    legacyKey: 'dress_mid',
  },
  dress_last: {
    keys: ['dress_last_1', 'dress_last_2'],
    legacyKey: 'dress_last',
  },
  dress_done: {
    keys: ['dress_done_1', 'dress_done_2', 'dress_done_3', 'dress_done_4'],
    legacyKey: 'dress_done',
  },

  // 4. Wash
  wash_start: {
    keys: ['wash_start_1', 'wash_start_2', 'wash_start_3'],
    legacyKey: 'wash_start',
  },
  wash_mutter: {
    keys: ['wash_mutter_1', 'wash_mutter_2', 'wash_mutter_3', 'wash_mutter_4'],
    legacyKey: null,
  },
  wash_mid: {
    keys: ['wash_mid_1', 'wash_mid_2', 'wash_mid_3'],
    legacyKey: 'wash_mid',
  },
  wash_last: {
    keys: ['wash_last_1', 'wash_last_2'],
    legacyKey: 'wash_last',
  },
  wash_done: {
    keys: ['wash_done_1', 'wash_done_2', 'wash_done_3', 'wash_done_4'],
    legacyKey: 'wash_done',
  },

  // 5. Toilet
  toilet_start: {
    keys: ['toilet_start_1', 'toilet_start_2', 'toilet_start_3'],
    legacyKey: 'toilet_start',
  },
  toilet_mutter: {
    keys: ['toilet_mutter_1', 'toilet_mutter_2', 'toilet_mutter_3', 'toilet_mutter_4'],
    legacyKey: null,
  },
  toilet_8m: {
    keys: ['toilet_8m_1', 'toilet_8m_2'],
    legacyKey: 'sys_toilet_8m_check',
  },
  toilet_done: {
    keys: ['toilet_done_1', 'toilet_done_2', 'toilet_done_3'],
    legacyKey: 'toilet_done',
  },

  // 6. Breakfast
  breakfast_start_carrot: {
    keys: ['breakfast_start_carrot_1', 'breakfast_start_carrot_2'],
    legacyKey: 'breakfast_start',
  },
  breakfast_start_apple: {
    keys: ['breakfast_start_apple_1', 'breakfast_start_apple_2'],
    legacyKey: 'breakfast_start',
  },
  breakfast_start_leaf: {
    keys: ['breakfast_start_leaf_1', 'breakfast_start_leaf_2'],
    legacyKey: 'breakfast_start',
  },
  breakfast_mutter_early: {
    keys: [
      'breakfast_mutter_early_1',
      'breakfast_mutter_early_2',
      'breakfast_mutter_early_3',
      'breakfast_mutter_early_4',
    ],
    legacyKey: null,
  },
  breakfast_mid: {
    keys: ['breakfast_mid_1', 'breakfast_mid_2', 'breakfast_mid_3'],
    legacyKey: 'breakfast_mid',
  },
  breakfast_mutter_late: {
    keys: [
      'breakfast_mutter_late_1',
      'breakfast_mutter_late_2',
      'breakfast_mutter_late_3',
      'breakfast_mutter_late_4',
    ],
    legacyKey: null,
  },
  breakfast_last: {
    keys: ['breakfast_last_1', 'breakfast_last_2'],
    legacyKey: 'breakfast_last',
  },
  breakfast_done: {
    keys: ['breakfast_done_1', 'breakfast_done_2', 'breakfast_done_3', 'breakfast_done_4'],
    legacyKey: 'breakfast_done',
  },

  // 7. Shoes
  shoes_start: {
    keys: ['shoes_start_1', 'shoes_start_2', 'shoes_start_3'],
    legacyKey: 'shoes_start',
  },
  shoes_mutter_early: {
    keys: ['shoes_mutter_early_1', 'shoes_mutter_early_2'],
    legacyKey: null,
  },
  shoes_mutter_hat: {
    keys: ['shoes_mutter_hat_1', 'shoes_mutter_hat_2'],
    legacyKey: null,
  },
  shoes_last: {
    keys: ['shoes_last_1', 'shoes_last_2'],
    legacyKey: 'shoes_last',
  },

  // 8. Custom events fallback companion voice
  custom_start: {
    keys: ['custom_start_1', 'custom_start_2'],
    legacyKey: null,
  },
  custom_done: {
    keys: ['custom_done_1', 'custom_done_2'],
    legacyKey: null,
  },

  // 9. Global timing & departure
  sys_deadline_10m: {
    keys: ['sys_deadline_10m_1', 'sys_deadline_10m_2'],
    legacyKey: 'sys_deadline_10m',
  },
  sys_deadline_5m: {
    keys: ['sys_deadline_5m_1', 'sys_deadline_5m_2'],
    legacyKey: 'sys_deadline_5m',
  },
  sys_tight_cheer: {
    keys: ['sys_tight_cheer_1', 'sys_tight_cheer_2'],
    legacyKey: 'sys_tight_schedule_cheer',
  },
  sys_overtime_first: {
    keys: ['sys_overtime_first_1', 'sys_overtime_first_2'],
    legacyKey: 'sys_overtime_gentle',
  },
  sys_overtime_second: {
    keys: ['sys_overtime_second_1', 'sys_overtime_second_2'],
    legacyKey: 'sys_overtime_gentle',
  },
  sys_depart_ontime: {
    keys: [
      'sys_depart_ontime_1',
      'sys_depart_ontime_2',
      'sys_depart_ontime_3',
      'sys_depart_ontime_4',
    ],
    legacyKey: 'sys_depart_ontime',
  },
  sys_depart_late: {
    keys: ['sys_depart_late_1', 'sys_depart_late_2'],
    legacyKey: 'sys_depart_late',
  },

  // 10. Afternoon 2-minute yarn ball interaction
  yarn_start: {
    keys: ['yarn_start_1', 'yarn_start_2', 'yarn_start_3'],
    legacyKey: null,
  },
  yarn_bat: {
    keys: ['yarn_bat_1', 'yarn_bat_2', 'yarn_bat_3', 'yarn_bat_4', 'yarn_bat_5', 'yarn_bat_6'],
    legacyKey: null,
  },
  yarn_pet: {
    keys: ['yarn_pet_1', 'yarn_pet_2', 'yarn_pet_3', 'yarn_pet_4'],
    legacyKey: null,
  },
  yarn_roll: {
    keys: ['yarn_roll_1', 'yarn_roll_2'],
    legacyKey: null,
  },
  yarn_dizzy: {
    keys: ['yarn_dizzy_1', 'yarn_dizzy_2'],
    legacyKey: null,
  },
  yarn_end: {
    keys: ['yarn_end_1', 'yarn_end_2', 'yarn_end_3'],
    legacyKey: null,
  },

  // 11. Story end farewell (after 2nd listen)
  story_end: {
    keys: ['story_end_1', 'story_end_2'],
    legacyKey: null,
  },
} as const satisfies Record<string, VoicePoolSpec>;

export type VoicePoolId = keyof typeof VOICE_POOLS;

export const FULL_SCRIPT_SHORT_AUDIO_KEYS: readonly string[] = Object.values(VOICE_POOLS).flatMap(
  (spec) => spec.keys
);

export function resolveDressStartPool(outfitId?: OutfitVariantId): VoicePoolId {
  switch (outfitId) {
    case 'mint_cardigan':
      return 'dress_start_mint';
    case 'sky_cardigan':
      return 'dress_start_sky';
    default:
      return 'dress_start_sunny';
  }
}

export function resolveBreakfastStartPool(breakfastId?: BreakfastVariantId): VoicePoolId {
  switch (breakfastId) {
    case 'milk_toast':
      return 'breakfast_start_apple';
    case 'milk_buns':
      return 'breakfast_start_leaf';
    default:
      return 'breakfast_start_carrot';
  }
}

/**
 * Anti-repeat lottery picker: remembers the last picked key for each pool
 * so consecutive triggers never repeat the same line twice in a row.
 */
class AntiRepeatVoicePicker {
  private lastPickedByPool = new Map<string, string>();

  pick(poolId: VoicePoolId, voicePackId: VoicePackId): string | null {
    const spec = VOICE_POOLS[poolId];
    if (!isFullScriptVoicePack(voicePackId)) {
      return spec.legacyKey;
    }
    const keys: readonly string[] = spec.keys;
    if (keys.length === 0) return null;
    if (keys.length === 1) return keys[0];
    const last = this.lastPickedByPool.get(poolId);
    const candidates = last ? keys.filter((k) => k !== last) : keys;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? keys[0];
    this.lastPickedByPool.set(poolId, chosen);
    return chosen;
  }

  reset(): void {
    this.lastPickedByPool.clear();
  }
}

export const voicePoolPicker = new AntiRepeatVoicePicker();
