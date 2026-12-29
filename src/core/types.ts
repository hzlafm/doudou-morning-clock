export type EventRole = 'required' | 'on_demand';

export type EventAudioMode = 'companion' | 'gentle_no_rush' | 'silent';

export type SceneId =
  | 'bed_wakeup'
  | 'wardrobe_dress'
  | 'sink_wash'
  | 'toilet_sit'
  | 'table_breakfast'
  | 'door_shoes';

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
  | 'waterdrop_toilet'
  | 'porridge_breakfast'
  | 'backpack_shoes'
  | 'sparkle_custom';

export type PromptSlot = 'start' | 'mid' | 'lastMin' | 'done';

export type BuiltInMusicId = 'kindergarten_wakeup';

export interface BuiltInMusicTrack {
  id: BuiltInMusicId;
  title: string;
  fileName: string;
}

export type EventMusicConfig =
  | { kind: 'none' }
  | { kind: 'builtin'; trackId: BuiltInMusicId }
  | { kind: 'custom'; blobId: string; fileName: string };

export interface EventPrompts {
  startKey?: string;
  midKey?: string;
  lastMinKey?: string;
  doneKey?: string;
  startText: string;
  midText?: string;
  lastMinText?: string;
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
  referencePhotoDataUrl?: string;
  customAudioIds?: Partial<Record<PromptSlot, string>>;
  music?: EventMusicConfig;
  isBuiltIn: boolean;
}

export type FlowPosition = 'fixed_first' | 'flexible_middle' | 'fixed_last';

export interface FlowItem {
  eventId: string;
  position: FlowPosition;
  order: number;
  enabled?: boolean;
}

export interface FlowDefinition {
  id: string;
  title: string;
  startClock: string;
  deadlineClock: string;
  morningWindowStartClock: string;
  morningWindowEndClock: string;
  storyWindowStartClock: string;
  storyWindowEndClock: string;
  liteReminderMode: boolean;
  items: FlowItem[];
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
  lastRedeemedAt: string | null;
}

export type VoicePackId =
  | 'longpaopao'
  | 'zhiying'
  | 'xiaoxiao'
  | 'xiaoyi'
  | 'yunxia'
  | 'yunxi';

export interface VoicePackOption {
  id: VoicePackId;
  label: string;
  description: string;
}

export interface ChildProfile {
  childNickname: string;
  bunnyName: string;
  bunnyCoatId: BunnyCoatId;
  hasCompletedOnboarding: boolean;
  hasConfirmedSoundTest: boolean;
  nicknameAudioId: string | null;
  voicePackId: VoicePackId;
}

export interface StarLedger {
  totalEarnedStars: number;
  availableStars: number;
  completedDaysCount: number;
  onTimeDaysCount: number;
  history: Array<{
    dateKey: string;
    completionStar: boolean;
    onTimeStar: boolean;
    departedClock: string;
  }>;
}

export type ScreenPhase =
  | 'morning_wake_ready'
  | 'morning_active'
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
  | 'overtime_gentle'
  | 'toilet_8m_check'
  | 'depart_ontime'
  | 'depart_late'
  | 'resume_chime'
  | 'yarn_start'
  | 'yarn_bat'
  | 'yarn_pet'
  | 'yarn_roll'
  | 'yarn_dizzy'
  | 'yarn_end'
  | 'story_end';

export type VoiceCue =
  | {
      kind: 'event_prompt';
      eventId: string;
      slot: PromptSlot;
      prependNickname: boolean;
      mode?: 'from_circle' | 'quick_swipe';
    }
  | {
      kind: 'system_cue';
      cueKey: SystemVoiceCueKey;
      prependNickname: boolean;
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
