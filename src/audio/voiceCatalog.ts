import type { BreakfastVariantId, OutfitVariantId } from '../core/types';

/**
 * Complete 317-line Guaiguai Bunny voice catalog (乖乖兔语音脚本.md):
 * 297 interactive morning/dinner/bedtime/afternoon short lines + 20 adventure stories.
 * Every voice pack (longpaopao, longjielidou, zhiying, zhiqi) provides all 317 MP3 clips.
 */
export const VOICE_POOLS = {
  // 1. Sound test & wakeup
  sys_sound_test: ['sys_sound_test_1', 'sys_sound_test_2'],
  wakeup_start: ['wakeup_start_1', 'wakeup_start_2', 'wakeup_start_3', 'wakeup_start_4'],
  wakeup_idle: ['wakeup_idle_1', 'wakeup_idle_2', 'wakeup_idle_3', 'wakeup_idle_4'],
  wakeup_done: ['wakeup_done_1', 'wakeup_done_2', 'wakeup_done_3', 'wakeup_done_4'],

  // 2. Board waiting & quick actions
  board_mutter: [
    'board_mutter_1',
    'board_mutter_2',
    'board_mutter_3',
    'board_mutter_4',
    'board_mutter_5',
    'board_mutter_6',
  ],
  board_ask: ['board_ask_1', 'board_ask_2', 'board_ask_3'],
  board_wait: ['board_wait_1', 'board_wait_2', 'board_wait_3'],
  board_quick_done: [
    'board_quick_done_1',
    'board_quick_done_2',
    'board_quick_done_3',
    'board_quick_done_4',
    'board_quick_done_5',
    'board_quick_done_6',
  ],
  action_switch_board: ['action_switch_board_1', 'action_switch_board_2'],
  action_switch_toilet: ['action_switch_toilet_1', 'action_switch_toilet_2'],
  action_resume: ['action_resume_1', 'action_resume_2', 'action_resume_3'],
  action_undo: ['action_undo_1', 'action_undo_2'],

  // 3. Dress
  dress_start_sunny: ['dress_start_sunny_1', 'dress_start_sunny_2'],
  dress_start_mint: ['dress_start_mint_1', 'dress_start_mint_2'],
  dress_start_sky: ['dress_start_sky_1', 'dress_start_sky_2'],
  dress_mutter: [
    'dress_mutter_1',
    'dress_mutter_2',
    'dress_mutter_3',
    'dress_mutter_4',
    'dress_mutter_5',
    'dress_mutter_6',
  ],
  dress_mid: ['dress_mid_1', 'dress_mid_2', 'dress_mid_3'],
  dress_last: ['dress_last_1', 'dress_last_2'],
  dress_done: ['dress_done_1', 'dress_done_2', 'dress_done_3', 'dress_done_4'],

  // 4. Wash
  wash_start: ['wash_start_1', 'wash_start_2', 'wash_start_3'],
  wash_mutter: ['wash_mutter_1', 'wash_mutter_2', 'wash_mutter_3', 'wash_mutter_4'],
  wash_mid: ['wash_mid_1', 'wash_mid_2', 'wash_mid_3'],
  wash_last: ['wash_last_1', 'wash_last_2'],
  wash_done: ['wash_done_1', 'wash_done_2', 'wash_done_3', 'wash_done_4'],

  // 5. Toilet
  toilet_start: ['toilet_start_1', 'toilet_start_2', 'toilet_start_3'],
  toilet_mutter: ['toilet_mutter_1', 'toilet_mutter_2', 'toilet_mutter_3', 'toilet_mutter_4'],
  toilet_8m: ['toilet_8m_1', 'toilet_8m_2'],
  toilet_done: ['toilet_done_1', 'toilet_done_2', 'toilet_done_3'],

  // 6. Breakfast
  breakfast_start_carrot: ['breakfast_start_carrot_1', 'breakfast_start_carrot_2'],
  breakfast_start_apple: ['breakfast_start_apple_1', 'breakfast_start_apple_2'],
  breakfast_start_leaf: ['breakfast_start_leaf_1', 'breakfast_start_leaf_2'],
  breakfast_mutter_early: [
    'breakfast_mutter_early_1',
    'breakfast_mutter_early_2',
    'breakfast_mutter_early_3',
    'breakfast_mutter_early_4',
  ],
  breakfast_mid: ['breakfast_mid_1', 'breakfast_mid_2', 'breakfast_mid_3'],
  breakfast_mutter_late: [
    'breakfast_mutter_late_1',
    'breakfast_mutter_late_2',
    'breakfast_mutter_late_3',
    'breakfast_mutter_late_4',
  ],
  breakfast_last: ['breakfast_last_1', 'breakfast_last_2'],
  breakfast_done: ['breakfast_done_1', 'breakfast_done_2', 'breakfast_done_3', 'breakfast_done_4'],

  // 7. Shoes
  shoes_start: ['shoes_start_1', 'shoes_start_2', 'shoes_start_3'],
  shoes_mutter_early: ['shoes_mutter_early_1', 'shoes_mutter_early_2'],
  shoes_mutter_hat: ['shoes_mutter_hat_1', 'shoes_mutter_hat_2'],
  shoes_last: ['shoes_last_1', 'shoes_last_2'],

  // 8. Custom events fallback companion voice
  custom_start: ['custom_start_1', 'custom_start_2'],
  custom_done: ['custom_done_1', 'custom_done_2'],

  // 9. Global timing & departure
  sys_deadline_10m: ['sys_deadline_10m_1', 'sys_deadline_10m_2'],
  sys_deadline_5m: ['sys_deadline_5m_1', 'sys_deadline_5m_2'],
  sys_tight_cheer: ['sys_tight_cheer_1', 'sys_tight_cheer_2'],
  sys_overtime_first: ['sys_overtime_first_1', 'sys_overtime_first_2'],
  sys_overtime_second: ['sys_overtime_second_1', 'sys_overtime_second_2'],
  sys_depart_ontime: [
    'sys_depart_ontime_1',
    'sys_depart_ontime_2',
    'sys_depart_ontime_3',
    'sys_depart_ontime_4',
  ],
  sys_depart_late: ['sys_depart_late_1', 'sys_depart_late_2'],

  // 10. Afternoon 2-minute yarn ball interaction
  yarn_start: ['yarn_start_1', 'yarn_start_2', 'yarn_start_3'],
  yarn_bat: ['yarn_bat_1', 'yarn_bat_2', 'yarn_bat_3', 'yarn_bat_4', 'yarn_bat_5', 'yarn_bat_6'],
  yarn_pet: ['yarn_pet_1', 'yarn_pet_2', 'yarn_pet_3', 'yarn_pet_4'],
  yarn_roll: ['yarn_roll_1', 'yarn_roll_2'],
  yarn_dizzy: ['yarn_dizzy_1', 'yarn_dizzy_2'],
  yarn_end: ['yarn_end_1', 'yarn_end_2', 'yarn_end_3'],

  // 11. Story end farewell (after 2nd listen)
  story_end: ['story_end_1', 'story_end_2'],

  // 12. Manual meal focus nudge (shared by breakfast & dinner, 8 anti-repeat lines)
  meal_focus_nudge: [
    'meal_focus_nudge_1',
    'meal_focus_nudge_2',
    'meal_focus_nudge_3',
    'meal_focus_nudge_4',
    'meal_focus_nudge_5',
    'meal_focus_nudge_6',
    'meal_focus_nudge_7',
    'meal_focus_nudge_8',
  ],

  // 13. Dinner 3-step flow (wash hands -> eat dinner -> rinse mouth + star reward)
  dinner_wash_start: ['dinner_wash_start_1', 'dinner_wash_start_2', 'dinner_wash_start_3'],
  dinner_wash_mid: ['dinner_wash_mid_1', 'dinner_wash_mid_2'],
  dinner_wash_done: ['dinner_wash_done_1', 'dinner_wash_done_2', 'dinner_wash_done_3'],
  dinner_eat_start: ['dinner_eat_start_1', 'dinner_eat_start_2', 'dinner_eat_start_3'],
  dinner_eat_mutter_early: [
    'dinner_eat_mutter_early_1',
    'dinner_eat_mutter_early_2',
    'dinner_eat_mutter_early_3',
  ],
  dinner_eat_mid: ['dinner_eat_mid_1', 'dinner_eat_mid_2', 'dinner_eat_mid_3'],
  dinner_eat_mutter_late: [
    'dinner_eat_mutter_late_1',
    'dinner_eat_mutter_late_2',
    'dinner_eat_mutter_late_3',
  ],
  dinner_eat_last: ['dinner_eat_last_1', 'dinner_eat_last_2'],
  dinner_eat_done: [
    'dinner_eat_done_1',
    'dinner_eat_done_2',
    'dinner_eat_done_3',
    'dinner_eat_done_4',
  ],
  dinner_rinse_start: ['dinner_rinse_start_1', 'dinner_rinse_start_2', 'dinner_rinse_start_3'],
  dinner_rinse_mid: ['dinner_rinse_mid_1', 'dinner_rinse_mid_2'],
  dinner_complete_star: [
    'dinner_complete_star_1',
    'dinner_complete_star_2',
    'dinner_complete_star_3',
    'dinner_complete_star_4',
  ],
  dinner_board_ask: ['dinner_board_ask_1', 'dinner_board_ask_2'],

  // 14. Bedtime wash-up & sleep flow (88 new lines)
  bed_mode_nobath: ['bed_mode_nobath_1', 'bed_mode_nobath_2'],
  bed_mode_bath: ['bed_mode_bath_1', 'bed_mode_bath_2'],
  bed_mode_washhair: ['bed_mode_washhair_1', 'bed_mode_washhair_2'],
  bed_board_ask: ['bed_board_ask_1', 'bed_board_ask_2'],
  bed_quick_done: ['bed_quick_done_1', 'bed_quick_done_2', 'bed_quick_done_3'],
  bed_all_washed: ['bed_all_washed_1', 'bed_all_washed_2', 'bed_all_washed_3'],

  bed_brush_start: ['bed_brush_start_1', 'bed_brush_start_2', 'bed_brush_start_3'],
  bed_brush_mutter: ['bed_brush_mutter_1', 'bed_brush_mutter_2'],
  bed_brush_mid: ['bed_brush_mid_1', 'bed_brush_mid_2'],
  bed_brush_done: ['bed_brush_done_1', 'bed_brush_done_2'],

  bed_footbath_start: ['bed_footbath_start_1', 'bed_footbath_start_2'],
  bed_footbath_mutter: ['bed_footbath_mutter_1', 'bed_footbath_mutter_2'],
  bed_footbath_mid: ['bed_footbath_mid_1', 'bed_footbath_mid_2'],
  bed_footbath_last: ['bed_footbath_last_1', 'bed_footbath_last_2'],
  bed_footbath_done: ['bed_footbath_done_1', 'bed_footbath_done_2'],

  bed_wash_bum_start: ['bed_wash_bum_start_1', 'bed_wash_bum_start_2'],
  bed_wash_bum_mid: ['bed_wash_bum_mid_1', 'bed_wash_bum_mid_2'],
  bed_wash_bum_done: ['bed_wash_bum_done_1', 'bed_wash_bum_done_2'],

  bed_bath_start: ['bed_bath_start_1', 'bed_bath_start_2'],
  bed_bath_mutter: ['bed_bath_mutter_1', 'bed_bath_mutter_2'],
  bed_bath_mid: ['bed_bath_mid_1', 'bed_bath_mid_2'],
  bed_bath_last: ['bed_bath_last_1', 'bed_bath_last_2'],
  bed_bath_done: ['bed_bath_done_1', 'bed_bath_done_2'],

  bed_bath_hair_start: ['bed_bath_hair_start_1', 'bed_bath_hair_start_2'],
  bed_bath_hair_mutter: ['bed_bath_hair_mutter_1', 'bed_bath_hair_mutter_2'],
  bed_bath_hair_mid: ['bed_bath_hair_mid_1', 'bed_bath_hair_mid_2'],
  bed_bath_hair_last: ['bed_bath_hair_last_1', 'bed_bath_hair_last_2'],
  bed_bath_hair_done: ['bed_bath_hair_done_1', 'bed_bath_hair_done_2'],

  bed_blowdry_start: ['bed_blowdry_start_1', 'bed_blowdry_start_2'],
  bed_blowdry_mid: ['bed_blowdry_mid_1', 'bed_blowdry_mid_2'],
  bed_blowdry_done: ['bed_blowdry_done_1', 'bed_blowdry_done_2'],

  bed_lotion_start: ['bed_lotion_start_1', 'bed_lotion_start_2'],
  bed_lotion_mid: ['bed_lotion_mid_1', 'bed_lotion_mid_2'],
  bed_lotion_done: ['bed_lotion_done_1', 'bed_lotion_done_2'],

  bed_story_start: ['bed_story_start_1', 'bed_story_start_2'],
  bed_story_start_short: ['bed_story_start_short_1', 'bed_story_start_short_2'],
  bed_pretend_start: ['bed_pretend_start_1', 'bed_pretend_start_2'],
  bed_pretend_start_short: ['bed_pretend_start_short_1', 'bed_pretend_start_short_2'],
  bed_pretend_mid: ['bed_pretend_mid_1', 'bed_pretend_mid_2'],
  bed_pretend_last2m: ['bed_pretend_last2m_1', 'bed_pretend_last2m_2'],

  bed_goodnight_star: ['bed_goodnight_star_1', 'bed_goodnight_star_2', 'bed_goodnight_star_3'],
  bed_goodnight_auto: ['bed_goodnight_auto_1', 'bed_goodnight_auto_2'],
} as const satisfies Record<string, readonly string[]>;

export type VoicePoolId = keyof typeof VOICE_POOLS;

export const FULL_SCRIPT_SHORT_AUDIO_KEYS: readonly string[] = Object.values(VOICE_POOLS).flat();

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

  pick(poolId: VoicePoolId): string {
    const keys: readonly string[] = VOICE_POOLS[poolId];
    if (keys.length <= 1) return keys[0];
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
