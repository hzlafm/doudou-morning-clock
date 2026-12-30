export type EventRole = 'required' | 'on_demand';

export type EventAudioMode = 'companion' | 'gentle_no_rush';

export type SceneId =
  | 'bed_wakeup'
  | 'wardrobe_dress'
  | 'sink_wash'
  | 'toilet_sit'
  | 'table_breakfast'
  | 'door_shoes'
  | 'dinner_handwash'
  | 'table_dinner'
  | 'dinner_rinse'
  | 'bed_brush'
  | 'bed_footbath'
  | 'bed_wash_bum'
  | 'bed_bath'
  | 'bed_bath_hair'
  | 'bed_blowdry'
  | 'bed_lotion'
  | 'bed_story'
  | 'bed_pretend';

export type OutfitVariantId = 'sunny_cardigan' | 'mint_cardigan' | 'sky_cardigan';

export type BunnyCoatId = 'sakura' | 'grey' | 'cream' | 'caramel';

export type GardenGuestId =
  | 'orange_cat'
  | 'golden_dog'
  | 'black_cat'
  | 'pug_dog'
  | 'brown_dog'
  | 'dachshund_dog'
  | 'hamster';

export interface GardenGuestOption {
  id: GardenGuestId;
  label: string;
  speciesKind: 'cat' | 'dog' | 'hamster';
  swatchFill: string;
  swatchAccent: string;
  greetingNote: string;
}

export interface BunnyCoatOption {
  id: BunnyCoatId;
  label: string;
  swatchFill: string;
  swatchRim: string;
}

export type BreakfastVariantId = 'porridge_buns' | 'milk_toast' | 'milk_buns';

export type DinnerVariantId = 'pumpkin_riceball' | 'tomato_egg' | 'stew_pot';

export interface DinnerVariantOption {
  id: DinnerVariantId;
  label: string;
}

export interface OutfitVariantOption {
  id: OutfitVariantId;
  label: string;
  dressStageCaptions: [string, string, string];
}

export interface BreakfastVariantOption {
  id: BreakfastVariantId;
  label: string;
  breakfastStageCaptions: [string, string, string];
}

export type EventIconId =
  | 'sun_wake'
  | 'cardigan_dress'
  | 'toothbrush_wash'
  | 'toothbrush_night'
  | 'waterdrop_toilet'
  | 'porridge_breakfast'
  | 'backpack_shoes'
  | 'soap_handwash'
  | 'bowl_dinner'
  | 'cup_rinse'
  | 'footbath_tub'
  | 'bubbles_bum'
  | 'bathtub_duck'
  | 'shampoo_bath'
  | 'hair_dryer'
  | 'lotion_jar'
  | 'storybook_night'
  | 'plush_bear_play'
  | 'moon_sleep';

export type PromptSlot = 'start' | 'mid' | 'lastMin' | 'done';

export interface EventPrompts {
  hasMidCue?: boolean;
  hasLastMinCue?: boolean;
  startText: string;
  doneText: string;
  checklistNote?: string;
}

export interface EventDefinition {
  id: string;
  title: string;
  actionButtonLabel: string;
  iconId: EventIconId;
  sceneId: SceneId;
  role: EventRole;
  audioMode: EventAudioMode;
  plannedMin: number;
  minFloorMin: number;
  stageCount: 2 | 3;
  stageCaptions: string[];
  prompts: EventPrompts;
}

export type FlowPosition = 'fixed_first' | 'flexible_middle' | 'fixed_last';

export interface FlowItem {
  eventId: string;
  position: FlowPosition;
  order: number;
  enabled?: boolean;
}

export interface FlowDefinition {
  startClock: string;
  deadlineClock: string;
  morningWindowStartClock: string;
  morningWindowEndClock: string;
  storyWindowStartClock: string;
  storyWindowEndClock: string;
  wakeupMusicEnabled: boolean;
  liteReminderMode: boolean;
  items: FlowItem[];
}

export type DinnerScheduleMode = 'every_day' | 'school_days_only';

export interface DinnerFlowConfig {
  enabled: boolean;
  scheduleMode: DinnerScheduleMode;
  windowStartClock: string;
  windowEndClock: string;
  washMin: number;
  eatMin: number;
  rinseMin: number;
}

export interface DinnerSessionState {
  dateKey: string;
  isRehearsal: boolean;
  status: SessionStatus;
  openedAtMs: number | null;
  completedRequiredIds: string[];
  parentSkippedRequiredIds: string[];
  onDemandRunCount: Record<string, number>;
  activeEvent: ActiveRunningEvent | null;
  interruptedEventId: string | null;
  pausedProgressMap: Record<string, PausedEventProgress>;
  boardEnteredAtMs: number | null;
  boardIdlePromptCount: number;
  lastBoardIdlePromptAtMs: number | null;
  celebratingEventId: string | null;
  celebratingDurationMs: number;
  celebratingEndsAtMs: number | null;
  undoSnapshot: UndoSnapshot | null;
  completedAtMs: number | null;
  wasAbortedByParent?: boolean;
  earnedDinnerStar: boolean;
  assignedDinnerId?: DinnerVariantId;
}

export type BedtimeModeId = 'no_bath' | 'bath_only' | 'bath_and_hair';

export type BedtimeActivityId = 'bed_story' | 'bed_pretend';

export type BedtimeScheduleMode = 'every_day' | 'school_days_only';

export interface BedtimeModeOption {
  id: BedtimeModeId;
  label: string;
  shortLabel: string;
  summary: string;
  iconId: EventIconId;
  stepIds: readonly string[];
}

export interface BedtimeFlowConfig {
  enabled: boolean;
  scheduleMode: BedtimeScheduleMode;
  windowStartClock: string;
  windowEndClock: string;
  targetSleepClock: string;
  brushMin: number;
  footbathMin: number;
  washBumMin: number;
  bathMin: number;
  bathHairMin: number;
  blowdryMin: number;
  lotionMin: number;
  activityMin: number;
}

export interface BedtimeSessionState {
  dateKey: string;
  isRehearsal: boolean;
  status: SessionStatus;
  modeId: BedtimeModeId | null;
  openedAtMs: number | null;
  completedRequiredIds: string[];
  parentSkippedRequiredIds: string[];
  selectedActivityId: BedtimeActivityId | null;
  onDemandRunCount: Record<string, number>;
  activeEvent: ActiveRunningEvent | null;
  interruptedEventId: string | null;
  pausedProgressMap: Record<string, PausedEventProgress>;
  boardEnteredAtMs: number | null;
  boardIdlePromptCount: number;
  lastBoardIdlePromptAtMs: number | null;
  celebratingEventId: string | null;
  celebratingDurationMs: number;
  celebratingEndsAtMs: number | null;
  awaitingAutoGoodnightSinceMs: number | null;
  completedViaAutoGoodnight?: boolean;
  undoSnapshot: UndoSnapshot | null;
  completedAtMs: number | null;
  wasAbortedByParent?: boolean;
  earnedBedtimeStar: boolean;
}

export interface PausedEventProgress {
  eventId: string;
  effectiveDurationMs: number;
  wasCompressed: boolean;
  addedManualMs: number;
  accumulatedElapsedMs: number;
  firedStageMid: boolean;
  firedLastMin: boolean;
  firedEarlyMutter?: boolean;
  firedLateMutter?: boolean;
  overtimePromptCount: number;
}

export interface ActiveRunningEvent {
  eventId: string;
  startedAtMs: number;
  priorElapsedMs: number;
  effectiveDurationMs: number;
  wasCompressed: boolean;
  addedManualMs: number;
  isPausedByParent: boolean;
  pausedAtMs: number | null;
  firedStageMid: boolean;
  firedLastMin: boolean;
  firedEarlyMutter?: boolean;
  firedLateMutter?: boolean;
  overtimePromptCount: number;
  lastOvertimePromptAtMs: number | null;
}

export interface UndoSnapshot {
  eventId: string;
  expiresAtMs: number;
  previousCompletedRequiredIds: string[];
  previousParentSkippedRequiredIds: string[];
  previousOnDemandRunCount: Record<string, number>;
  previousPausedMap: Record<string, PausedEventProgress>;
  previousInterruptedEventId: string | null;
}

export type SessionStatus =
  | 'idle'
  | 'board'
  | 'running_event'
  | 'celebrating'
  | 'finished';

export interface DailySessionState {
  dateKey: string;
  isRehearsal: boolean;
  status: SessionStatus;
  openedAtMs: number | null;
  completedRequiredIds: string[];
  parentSkippedRequiredIds: string[];
  onDemandRunCount: Record<string, number>;
  activeEvent: ActiveRunningEvent | null;
  interruptedEventId: string | null;
  pausedProgressMap: Record<string, PausedEventProgress>;
  boardEnteredAtMs: number | null;
  boardIdlePromptCount: number;
  lastBoardIdlePromptAtMs: number | null;
  firedDeadline10Min: boolean;
  firedDeadline5Min: boolean;
  celebratingEventId: string | null;
  celebratingDurationMs: number;
  celebratingEndsAtMs: number | null;
  undoSnapshot: UndoSnapshot | null;
  departedAtMs: number | null;
  wasAbortedByParent?: boolean;
  rehearsalOnTime?: boolean;
  earnedCompletionStar: boolean;
  earnedOnTimeStar: boolean;
  storyUnlocked: boolean;
  storyPlayCount: number;
  assignedStoryIndex: number;
  assignedOutfitId: OutfitVariantId;
  assignedBreakfastId: BreakfastVariantId;
  rewardPlayCompleted?: boolean;
  assignedGuestId?: GardenGuestId;
}

export interface ScheduleOverrideConfig {
  respectChinaHolidays: boolean;
  manualRestDates: string[];
  manualSchoolDates: string[];
  vacationRange: { startDate: string; endDate: string } | null;
}

export interface WishItem {
  id: string;
  title: string;
  targetStars: number;
  redeemedCount: number;
}

export type VoicePackId =
  | 'longpaopao'
  | 'longjielidou'
  | 'zhiying'
  | 'zhiqi';

export interface VoicePackOption {
  id: VoicePackId;
  label: string;
  description: string;
}

export interface ChildProfile {
  childNickname: string;
  bunnyCoatId: BunnyCoatId;
  hasCompletedOnboarding: boolean;
  voicePackId: VoicePackId;
}

export type StarHistorySource = 'morning' | 'dinner' | 'bedtime';

export interface StarLedgerHistoryEntry {
  dateKey: string;
  source?: StarHistorySource;
  completionStar: boolean;
  onTimeStar: boolean;
  departedClock: string;
}

export interface StarLedger {
  totalEarnedStars: number;
  availableStars: number;
  completedDaysCount: number;
  onTimeDaysCount: number;
  history: StarLedgerHistoryEntry[];
}

export type ScreenPhase =
  | 'morning_wake_ready'
  | 'morning_active'
  | 'dinner_active'
  | 'bedtime_active'
  | 'daytime_dormant'
  | 'afternoon_story_ready'
  | 'evening_or_rest_dormant';

export type SystemVoiceCueKey =
  | 'board_mutter'
  | 'board_idle_ask'
  | 'board_wait'
  | 'action_switch_board'
  | 'action_switch_toilet'
  | 'action_resume'
  | 'action_undo'
  | 'wakeup_idle'
  | 'dress_mutter'
  | 'wash_mutter'
  | 'toilet_mutter'
  | 'breakfast_mutter_early'
  | 'breakfast_mutter_late'
  | 'shoes_mutter_early'
  | 'shoes_mutter_hat'
  | 'deadline_10m'
  | 'deadline_5m'
  | 'tight_schedule_cheer'
  | 'overtime_first'
  | 'overtime_second'
  | 'toilet_8m_check'
  | 'depart_ontime'
  | 'depart_late'
  | 'yarn_start'
  | 'yarn_bat'
  | 'yarn_pet'
  | 'yarn_roll'
  | 'yarn_dizzy'
  | 'yarn_end'
  | 'story_end'
  | 'meal_focus_nudge'
  | 'dinner_eat_mutter_early'
  | 'dinner_eat_mutter_late'
  | 'dinner_complete_star'
  | 'dinner_board_ask'
  | 'bed_mode_nobath'
  | 'bed_mode_bath'
  | 'bed_mode_washhair'
  | 'bed_board_ask'
  | 'bed_quick_done'
  | 'bed_all_washed'
  | 'bed_brush_mutter'
  | 'bed_footbath_mutter'
  | 'bed_bath_mutter'
  | 'bed_bath_hair_mutter'
  | 'bed_story_start_short'
  | 'bed_pretend_start_short'
  | 'bed_goodnight_star'
  | 'bed_goodnight_auto';

export type VoiceCue =
  | {
      kind: 'event_prompt';
      eventId: string;
      slot: PromptSlot;
      mode?: 'from_circle' | 'quick_swipe';
    }
  | {
      kind: 'system_cue';
      cueKey: SystemVoiceCueKey;
    };

export interface BufferValidationResult {
  windowMinutes: number;
  requiredPlannedMinutes: number;
  requiredMinFloorMinutes: number;
  bufferMinutes: number;
  isValid: boolean;
  hasEnoughBuffer: boolean;
  warningMessage: string | null;
}
