import type {
  ActiveRunningEvent,
  BreakfastVariantId,
  DailySessionState,
  EventDefinition,
  FlowDefinition,
  GardenGuestId,
  GardenGuestOption,
  OutfitVariantId,
  PausedEventProgress,
  ScheduleOverrideConfig,
  ScreenPhase,
  SystemVoiceCueKey,
  VoiceCue,
} from './types';
import { BREAKFAST_VARIANTS, GARDEN_GUESTS, OUTFIT_VARIANTS } from './defaults';
import { getDeadlineEndMs, isSchoolDay, parseClockOnDate } from './holidayCalendar';
import { computeEffectiveEventDurationMs, isFlowItemEnabled } from './timeEngine';

export type Transition = {
  state: DailySessionState;
  cues: VoiceCue[];
  ledgerDelta?: { completionStar: boolean; onTimeStar: boolean; starsGained: number };
};

/**
 * 早起流程每天封顶 1 颗星（无论准时还是超时完成都只记 1 颗；
 * 准时出发额外解锁校车接送、下午 30 秒探险故事与门外小花园小伙伴）。
 */
export function computeMorningEarnedStars(delta?: {
  completionStar?: boolean;
  onTimeStar?: boolean;
}): number {
  return delta?.completionStar ? 1 : 0;
}

const eventCue = (
  eventId: string,
  slot: 'start' | 'mid' | 'lastMin' | 'done',
  options?: { mode?: 'from_circle' | 'quick_swipe' }
): VoiceCue => ({
  kind: 'event_prompt',
  eventId,
  slot,
  ...(options?.mode ? { mode: options.mode } : {}),
});

const systemCue = (cueKey: SystemVoiceCueKey): VoiceCue => ({
  kind: 'system_cue',
  cueKey,
});

function cuePriority(cue: VoiceCue): number {
  if (cue.kind === 'system_cue') {
    switch (cue.cueKey) {
      case 'depart_ontime':
      case 'depart_late':
        return 100;
      case 'deadline_5m':
        return 92;
      case 'deadline_10m':
        return 90;
      case 'overtime_first':
      case 'overtime_second':
      case 'toilet_8m_check':
        return 80;
      case 'tight_schedule_cheer':
        return 70;
      case 'board_idle_ask':
      case 'board_wait':
        return 60;
      case 'board_mutter':
      case 'wakeup_idle':
      case 'dress_mutter':
      case 'wash_mutter':
      case 'toilet_mutter':
      case 'breakfast_mutter_early':
      case 'breakfast_mutter_late':
      case 'shoes_mutter_early':
      case 'shoes_mutter_hat':
        return 40;
      default:
        return 50;
    }
  }
  return cue.slot === 'done' ? 85 : cue.slot === 'lastMin' ? 75 : cue.slot === 'mid' ? 65 : 70;
}

/** Rule 3: Never speak multiple lines back-to-back on the exact same tick. */
function keepHighestPriorityCue(cues: VoiceCue[]): VoiceCue[] {
  if (cues.length <= 1) return cues;
  let best = cues[0];
  let bestPrio = cuePriority(best);
  for (let i = 1; i < cues.length; i += 1) {
    const p = cuePriority(cues[i]);
    if (p > bestPrio) {
      best = cues[i];
      bestPrio = p;
    }
  }
  return [best];
}

const required = (event: EventDefinition | undefined) => event?.role === 'required';

function board(state: DailySessionState, nowMs: number): DailySessionState {
  return {
    ...state,
    status: 'board',
    activeEvent: null,
    boardEnteredAtMs: nowMs,
    boardIdlePromptCount: 0,
    lastBoardIdlePromptAtMs: null,
    celebratingEventId: null,
    celebratingEndsAtMs: null,
  };
}

function snapshotPausedProgress(active: ActiveRunningEvent, nowMs: number): PausedEventProgress {
  const elapsed =
    active.priorElapsedMs +
    (active.isPausedByParent && active.pausedAtMs !== null ? active.pausedAtMs : nowMs) -
    active.startedAtMs;
  return {
    eventId: active.eventId,
    effectiveDurationMs: active.effectiveDurationMs,
    wasCompressed: active.wasCompressed,
    addedManualMs: active.addedManualMs,
    accumulatedElapsedMs: Math.max(0, elapsed),
    firedStageMid: active.firedStageMid,
    firedLastMin: active.firedLastMin,
    firedEarlyMutter: Boolean(active.firedEarlyMutter),
    firedLateMutter: Boolean(active.firedLateMutter),
    overtimePromptCount: active.overtimePromptCount,
  };
}

function startEvent(
  state: DailySessionState,
  eventId: string,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number,
  options?: { switchedFromTaskToToilet?: boolean }
): Transition {
  const def = eventsMap[eventId];
  if (!def) return { state, cues: [] };
  const paused = state.pausedProgressMap[eventId];
  let active: ActiveRunningEvent;
  const map = { ...state.pausedProgressMap };
  if (paused) {
    delete map[eventId];
    active = {
      eventId,
      startedAtMs: nowMs,
      priorElapsedMs: paused.accumulatedElapsedMs,
      effectiveDurationMs: paused.effectiveDurationMs,
      wasCompressed: paused.wasCompressed,
      addedManualMs: paused.addedManualMs ?? 0,
      isPausedByParent: false,
      pausedAtMs: null,
      firedStageMid: paused.firedStageMid,
      firedLastMin: paused.firedLastMin,
      firedEarlyMutter: Boolean(paused.firedEarlyMutter),
      firedLateMutter: Boolean(paused.firedLateMutter),
      overtimePromptCount: paused.overtimePromptCount,
      lastOvertimePromptAtMs: null,
    };
  } else {
    const duration = computeEffectiveEventDurationMs({
      targetEventId: eventId,
      nowMs,
      dateKey: state.dateKey,
      flow,
      eventsMap,
      completedRequiredIds: state.completedRequiredIds,
      parentSkippedRequiredIds: state.parentSkippedRequiredIds,
    });
    active = {
      eventId,
      startedAtMs: nowMs,
      priorElapsedMs: 0,
      effectiveDurationMs: duration.durationMs,
      wasCompressed: duration.wasCompressed,
      addedManualMs: 0,
      isPausedByParent: false,
      pausedAtMs: null,
      firedStageMid: false,
      firedLastMin: false,
      firedEarlyMutter: false,
      firedLateMutter: false,
      overtimePromptCount: 0,
      lastOvertimePromptAtMs: null,
    };
  }
  const next: DailySessionState = {
    ...state,
    status: 'running_event',
    activeEvent: active,
    pausedProgressMap: map,
    boardEnteredAtMs: null,
    boardIdlePromptCount: 0,
    lastBoardIdlePromptAtMs: null,
  };
  // Rule 3: One crisp voice cue per transition:
  // - Resuming paused task -> action_resume (falls back to soft chime on legacy packs)
  // - Switching mid-task directly to toilet -> action_switch_toilet (never double-speaks toilet_start)
  // - New compressed task -> tight_schedule_cheer or opening line without stacking two long clips
  let cues: VoiceCue[];
  if (paused) {
    cues = [systemCue('action_resume')];
  } else if (options?.switchedFromTaskToToilet) {
    cues = [systemCue('action_switch_toilet')];
  } else if (active.wasCompressed) {
    cues = [systemCue('tight_schedule_cheer')];
  } else {
    cues = [eventCue(eventId, 'start')];
  }
  return { state: next, cues };
}

function finishCelebration(
  state: DailySessionState,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  const eventId = state.celebratingEventId;
  const def = eventId ? eventsMap[eventId] : undefined;
  const resumeId = state.interruptedEventId;
  const canResumeInterrupted =
    Boolean(resumeId) &&
    Boolean(resumeId && eventsMap[resumeId]) &&
    flow.items.some((i) => isFlowItemEnabled(i) && i.eventId === resumeId) &&
    !state.completedRequiredIds.includes(resumeId!) &&
    !state.parentSkippedRequiredIds.includes(resumeId!);
  if (def?.role === 'on_demand' && resumeId && canResumeInterrupted) {
    const clean = { ...state, interruptedEventId: null };
    return startEvent(clean, resumeId, flow, eventsMap, nowMs);
  }
  return { state: board({ ...state, interruptedEventId: null }, nowMs), cues: [] };
}

// 9-step balanced Latin-square schedule: covers all 3x3 = 9 (outfit, breakfast) combinations equally
// while guaranteeing ZERO adjacent repeats on consecutive school days (including Friday -> next Monday!).
const LATIN_PAIRS_9: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 1],
  [2, 2],
  [0, 1],
  [1, 2],
  [2, 0],
  [0, 2],
  [1, 0],
  [2, 1],
];

function pairForWeekdaySlot(slot: number): readonly [number, number] {
  const idx = ((slot % 9) + 9) % 9;
  return LATIN_PAIRS_9[idx];
}

function thirdDistinctIndex(a: number, b: number): number {
  for (let candidate = 0; candidate < 3; candidate += 1) {
    if (candidate !== a && candidate !== b) return candidate;
  }
  return (a + 1) % 3;
}

/**
 * Deterministically assigns the daily outfit & breakfast for a dateKey:
 * - Locked for the entire day (refreshing, switching to toilet, or reopening offline never flickers)
 * - Consecutive weekdays AND Friday -> next Monday never repeat either outfit or breakfast
 * - Makeup weekend school days (Saturday / Sunday) also avoid colliding with adjacent Friday / Monday
 */
export function pickDailyVariantsForDate(dateKey: string): {
  outfitId: OutfitVariantId;
  breakfastId: BreakfastVariantId;
} {
  const parts = dateKey.split('-').map(Number);
  const y = parts[0] || 2026;
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  // Reference Monday: 2024-01-01 UTC
  const refMondayDays = Math.floor(Date.UTC(2024, 0, 1) / 86_400_000);
  const targetDays = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const diffDays = targetDays - refMondayDays;
  const weekIdx = Math.floor(diffDays / 7);
  const mon0Day = ((diffDays % 7) + 7) % 7; // 0=Mon .. 4=Fri, 5=Sat, 6=Sun

  let outfitIdx: number;
  let breakfastIdx: number;

  if (mon0Day <= 4) {
    const slot = weekIdx * 5 + mon0Day;
    [outfitIdx, breakfastIdx] = pairForWeekdaySlot(slot);
  } else {
    const friPair = pairForWeekdaySlot(weekIdx * 5 + 4);
    const nextMonPair = pairForWeekdaySlot((weekIdx + 1) * 5);
    const satOutfit = thirdDistinctIndex(friPair[0], nextMonPair[0]);
    const satBreakfast = thirdDistinctIndex(friPair[1], nextMonPair[1]);
    if (mon0Day === 5) {
      outfitIdx = satOutfit;
      breakfastIdx = satBreakfast;
    } else {
      outfitIdx = thirdDistinctIndex(satOutfit, nextMonPair[0]);
      breakfastIdx = thirdDistinctIndex(satBreakfast, nextMonPair[1]);
    }
  }

  return {
    outfitId: OUTFIT_VARIANTS[outfitIdx].id,
    breakfastId: BREAKFAST_VARIANTS[breakfastIdx].id,
  };
}

/**
 * Allows parents in Rehearsal Mode to cycle through all 9 (outfit x breakfast) combinations for preview.
 */
export function cycleRehearsalVariants(state: DailySessionState): DailySessionState {
  if (!state.isRehearsal) return state;
  const curOut = Math.max(
    0,
    OUTFIT_VARIANTS.findIndex((o) => o.id === state.assignedOutfitId)
  );
  const curBrk = Math.max(
    0,
    BREAKFAST_VARIANTS.findIndex((b) => b.id === state.assignedBreakfastId)
  );
  const curPairIdx = LATIN_PAIRS_9.findIndex(([o, b]) => o === curOut && b === curBrk);
  const nextPair = LATIN_PAIRS_9[(curPairIdx + 1 + LATIN_PAIRS_9.length) % LATIN_PAIRS_9.length];
  return {
    ...state,
    assignedOutfitId: OUTFIT_VARIANTS[nextPair[0]].id,
    assignedBreakfastId: BREAKFAST_VARIANTS[nextPair[1]].id,
  };
}

/**
 * Returns the unlocked forest kindergarten garden guest friends based on cumulative on-time departures.
 * - 1st on-time morning unlocks friend #1 (橘斑猫), each additional on-time morning unlocks +1 friend,
 *   up to all 7 friends in 7 on-time mornings. Existing ledgers inherit progress automatically!
 */
export function getUnlockedGardenGuests(onTimeDaysCount: number): GardenGuestOption[] {
  const safeCount = Math.max(0, Math.min(GARDEN_GUESTS.length, Math.floor(onTimeDaysCount || 0)));
  return GARDEN_GUESTS.slice(0, safeCount);
}

/**
 * Deterministically assigns today's visiting garden guest friend:
 * - Always picks from unlocked friends (at least 1 friend when afternoon reward is active)
 * - Whenever a brand-new friend unlocks today, prioritizes that new friend for their debut visit!
 * - Stable across page refreshes on the same dateKey
 */
export function resolveDailyGardenGuest(
  dateKey: string,
  onTimeDaysCount: number,
  isNewlyUnlockedToday = false
): {
  guest: GardenGuestOption;
  isNewFriendToday: boolean;
  unlockedCount: number;
  totalCount: number;
} {
  const totalCount = GARDEN_GUESTS.length;
  const rawUnlocked = Math.max(0, Math.min(totalCount, Math.floor(onTimeDaysCount || 0)));
  const effectiveUnlocked = Math.max(1, rawUnlocked);

  if (isNewlyUnlockedToday && rawUnlocked >= 1 && rawUnlocked <= totalCount) {
    return {
      guest: GARDEN_GUESTS[rawUnlocked - 1],
      isNewFriendToday: true,
      unlockedCount: rawUnlocked,
      totalCount,
    };
  }

  const parts = dateKey.split('-').map(Number);
  const y = parts[0] || 2026;
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  const dayNum = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const idx = ((dayNum % effectiveUnlocked) + effectiveUnlocked) % effectiveUnlocked;
  return {
    guest: GARDEN_GUESTS[idx],
    isNewFriendToday: false,
    unlockedCount: rawUnlocked,
    totalCount,
  };
}

/**
 * Cycles through all 7 garden guest friends cleanly in Rehearsal Mode preview.
 */
export function cycleRehearsalGuest(current: GardenGuestId): GardenGuestId {
  const idx = GARDEN_GUESTS.findIndex((g) => g.id === current);
  const nextIdx = (idx + 1 + GARDEN_GUESTS.length) % GARDEN_GUESTS.length;
  return GARDEN_GUESTS[nextIdx].id;
}

/**
 * Marks real daily afternoon garden play as consumed & locks today's visiting friend (never mutates rehearsal).
 */
export function markRewardPlayCompleted(
  state: DailySessionState,
  guestId: GardenGuestId
): DailySessionState {
  if (state.isRehearsal) return state;
  return {
    ...state,
    rewardPlayCompleted: true,
    assignedGuestId: state.assignedGuestId ?? guestId,
  };
}

export function createInitialDailySession(dateKey: string, isRehearsal = false): DailySessionState {
  let hash = 0;
  for (const character of dateKey) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  const dailyVariants = pickDailyVariantsForDate(dateKey);
  return {
    dateKey,
    isRehearsal,
    status: 'idle',
    openedAtMs: null,
    completedRequiredIds: [],
    parentSkippedRequiredIds: [],
    onDemandRunCount: {},
    activeEvent: null,
    interruptedEventId: null,
    pausedProgressMap: {},
    boardEnteredAtMs: null,
    boardIdlePromptCount: 0,
    lastBoardIdlePromptAtMs: null,
    firedDeadline10Min: false,
    firedDeadline5Min: false,
    celebratingEventId: null,
    celebratingDurationMs: 0,
    celebratingEndsAtMs: null,
    undoSnapshot: null,
    departedAtMs: null,
    wasAbortedByParent: false,
    rehearsalOnTime: false,
    earnedCompletionStar: false,
    earnedOnTimeStar: false,
    storyUnlocked: false,
    storyPlayCount: 0,
    assignedStoryIndex: ((hash % 20) + 20) % 20,
    assignedOutfitId: dailyVariants.outfitId,
    assignedBreakfastId: dailyVariants.breakfastId,
    rewardPlayCompleted: false,
  };
}

export function resolveScreenPhase(
  now: Date,
  session: DailySessionState,
  flow: FlowDefinition,
  schedule: ScheduleOverrideConfig
): ScreenPhase {
  const todayIsSchoolDay = isSchoolDay(session.dateKey, schedule).isSchoolDay;
  if (
    !session.isRehearsal &&
    !todayIsSchoolDay &&
    (session.status !== 'finished' || Boolean(session.wasAbortedByParent))
  ) {
    return 'evening_or_rest_dormant';
  }
  if (
    session.status === 'board' ||
    session.status === 'running_event' ||
    session.status === 'celebrating'
  ) {
    return 'morning_active';
  }
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (session.status === 'finished') {
    // Rehearsal always lands on daytime_dormant result preview even when run at night
    if (session.isRehearsal) {
      return 'daytime_dormant';
    }
    if (
      clock >= flow.storyWindowStartClock &&
      clock <= flow.storyWindowEndClock &&
      session.storyUnlocked &&
      session.storyPlayCount < 2
    ) {
      return 'afternoon_story_ready';
    }
    if (clock < flow.storyWindowEndClock) return 'daytime_dormant';
    return 'evening_or_rest_dormant';
  }
  if (
    session.status === 'idle' &&
    todayIsSchoolDay &&
    clock >= flow.morningWindowStartClock &&
    clock <= flow.morningWindowEndClock
  ) {
    return 'morning_wake_ready';
  }
  return 'evening_or_rest_dormant';
}

export function startMorningSession(
  state: DailySessionState,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  if (state.status !== 'idle') return { state, cues: [] };
  const opened = { ...state, openedAtMs: nowMs };
  const first = flow.items.find((i) => isFlowItemEnabled(i) && i.position === 'fixed_first');
  if (!first) return { state: board(opened, nowMs), cues: [] };
  return startEvent(opened, first.eventId, flow, eventsMap, nowMs);
}

export function returnToBoard(state: DailySessionState, nowMs: number): DailySessionState {
  if (state.status !== 'running_event' || !state.activeEvent) {
    return state;
  }
  const active = state.activeEvent;
  const progress = snapshotPausedProgress(active, nowMs);
  return board(
    {
      ...state,
      interruptedEventId: null,
      pausedProgressMap: { ...state.pausedProgressMap, [active.eventId]: progress },
    },
    nowMs
  );
}

export function selectEventFromBoard(
  state: DailySessionState,
  eventId: string,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  const item = flow.items.find((i) => isFlowItemEnabled(i) && i.eventId === eventId);
  const def = eventsMap[eventId];
  if (!item || !def) return { state, cues: [] };
  if (
    def.role === 'required' &&
    (state.completedRequiredIds.includes(eventId) || state.parentSkippedRequiredIds.includes(eventId))
  ) {
    return { state, cues: [] };
  }
  let next: DailySessionState = { ...state };
  let switchedFromTaskToToilet = false;
  if (state.status === 'running_event' && state.activeEvent && state.activeEvent.eventId !== eventId) {
    const active = state.activeEvent;
    const progress = snapshotPausedProgress(active, nowMs);
    const activeDef = eventsMap[active.eventId];
    switchedFromTaskToToilet = eventId === 'toilet' && activeDef?.role === 'required';
    next = {
      ...next,
      pausedProgressMap: { ...next.pausedProgressMap, [active.eventId]: progress },
      interruptedEventId:
        def.role === 'on_demand' && activeDef?.role === 'required' ? active.eventId : null,
      status: 'board',
      activeEvent: null,
    };
  } else {
    next = {
      ...next,
      interruptedEventId: null,
    };
  }
  if (
    item.position === 'fixed_last' &&
    flow.items.some(
      (i) =>
        isFlowItemEnabled(i) &&
        i.position !== 'fixed_last' &&
        required(eventsMap[i.eventId]) &&
        !next.completedRequiredIds.includes(i.eventId) &&
        !next.parentSkippedRequiredIds.includes(i.eventId)
    )
  ) {
    return { state: next, cues: [] };
  }
  return startEvent(next, eventId, flow, eventsMap, nowMs, { switchedFromTaskToToilet });
}

export function completeEvent(
  state: DailySessionState,
  eventId: string,
  mode: 'from_circle' | 'quick_swipe',
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  const def = eventsMap[eventId];
  if (!def) return { state, cues: [] };
  if (mode === 'from_circle' && (state.status !== 'running_event' || state.activeEvent?.eventId !== eventId)) {
    return { state, cues: [] };
  }
  if (
    flow.items.find((i) => isFlowItemEnabled(i) && i.eventId === eventId)?.position === 'fixed_last' &&
    flow.items.some(
      (i) =>
        isFlowItemEnabled(i) &&
        i.position !== 'fixed_last' &&
        required(eventsMap[i.eventId]) &&
        !state.completedRequiredIds.includes(i.eventId) &&
        !state.parentSkippedRequiredIds.includes(i.eventId)
    )
  ) {
    return { state, cues: [] };
  }
  const snapshot = {
    eventId,
    expiresAtMs: nowMs + 5000,
    previousCompletedRequiredIds: [...state.completedRequiredIds],
    previousParentSkippedRequiredIds: [...state.parentSkippedRequiredIds],
    previousOnDemandRunCount: { ...state.onDemandRunCount },
    previousPausedMap: { ...state.pausedProgressMap },
    previousInterruptedEventId: state.interruptedEventId,
  };
  const completedRequiredIds =
    def.role === 'required' && !state.completedRequiredIds.includes(eventId)
      ? [...state.completedRequiredIds, eventId]
      : state.completedRequiredIds;
  const onDemandRunCount =
    def.role === 'on_demand'
      ? { ...state.onDemandRunCount, [eventId]: (state.onDemandRunCount[eventId] ?? 0) + 1 }
      : state.onDemandRunCount;
  const cleanedPaused = { ...state.pausedProgressMap };
  delete cleanedPaused[eventId];
  const isLast = flow.items.find((i) => isFlowItemEnabled(i) && i.eventId === eventId)?.position === 'fixed_last';
  const isBeforeDeadlineForLast =
    isLast &&
    nowMs <= getDeadlineEndMs(state.dateKey, flow.deadlineClock) &&
    state.parentSkippedRequiredIds.length === 0;
  // On-time departure runs the 7s school bus arrival & boarding cinema;
  // Late departure runs the 6.4s empty bus stop & brave walk-to-school animation!
  const durationMs = isBeforeDeadlineForLast ? 7000 : isLast ? 6400 : def.id === 'toilet' ? 3200 : 2200;
  const next: DailySessionState = {
    ...state,
    completedRequiredIds,
    onDemandRunCount,
    pausedProgressMap: cleanedPaused,
    interruptedEventId: state.interruptedEventId === eventId ? null : state.interruptedEventId,
    activeEvent: null,
    undoSnapshot: snapshot,
    celebratingEventId: eventId,
    celebratingDurationMs: durationMs,
    celebratingEndsAtMs: nowMs + durationMs,
    status: 'celebrating',
  };
  if (isLast) {
    const isBeforeDeadline =
      nowMs <= getDeadlineEndMs(state.dateKey, flow.deadlineClock) &&
      state.parentSkippedRequiredIds.length === 0;
    const earnedCompletion = !state.isRehearsal;
    const earnedOnTime = !state.isRehearsal && isBeforeDeadline;
    const starsGained = computeMorningEarnedStars({
      completionStar: earnedCompletion,
      onTimeStar: earnedOnTime,
    });
    const real: DailySessionState = {
      ...next,
      departedAtMs: nowMs,
      wasAbortedByParent: false,
      rehearsalOnTime: state.isRehearsal && isBeforeDeadline,
      earnedCompletionStar: earnedCompletion,
      earnedOnTimeStar: earnedOnTime,
      // In rehearsal, unlock preview story when departing on time without awarding real stars
      storyUnlocked: isBeforeDeadline,
    };
    // Rule 3: Final departure speaks ONLY the single departure line (never stacks shoes_done + depart)
    return {
      state: real,
      cues: [systemCue(isBeforeDeadline ? 'depart_ontime' : 'depart_late')],
      ledgerDelta: {
        completionStar: earnedCompletion,
        onTimeStar: earnedOnTime,
        starsGained,
      },
    };
  }
  return { state: next, cues: [eventCue(eventId, 'done', { mode })] };
}

export function tickSession(
  state: DailySessionState,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  let next = state;
  const cues: VoiceCue[] = [];
  if (next.status === 'celebrating' && next.celebratingEndsAtMs !== null && nowMs >= next.celebratingEndsAtMs) {
    if (flow.items.find((i) => isFlowItemEnabled(i) && i.eventId === next.celebratingEventId)?.position === 'fixed_last') {
      next = {
        ...next,
        status: 'finished',
        celebratingEventId: null,
        celebratingEndsAtMs: null,
        activeEvent: null,
      };
    } else {
      const finished = finishCelebration(next, flow, eventsMap, nowMs);
      next = finished.state;
      cues.push(...finished.cues);
    }
  }

  const isActiveSession =
    next.status === 'board' || next.status === 'running_event' || next.status === 'celebrating';
  if (!isActiveSession) {
    return { state: next, cues };
  }

  // Self-heal if currently running or celebrating event was deleted or disabled
  next = reconcileSessionWithFlow(next, flow, eventsMap, nowMs);

  const deadline = parseClockOnDate(next.dateKey, flow.deadlineClock);
  const remaining = deadline - nowMs;
  if (!next.firedDeadline10Min && remaining <= 600_000 && remaining > 0) {
    next = { ...next, firedDeadline10Min: true };
    cues.push(systemCue('deadline_10m'));
  }
  if (!next.firedDeadline5Min && remaining <= 300_000 && remaining > 0) {
    next = { ...next, firedDeadline5Min: true };
    if (!flow.liteReminderMode) cues.push(systemCue('deadline_5m'));
  }
  // Board 3-stage gentle rhythm: 25s mutter -> 55s active ask -> 95s calm wait (then quiet)
  if (next.status === 'board' && next.boardEnteredAtMs !== null && next.boardIdlePromptCount < 3) {
    const elapsedOnBoard = nowMs - next.boardEnteredAtMs;
    const thresholds = [25_000, 55_000, 95_000];
    const targetMs = thresholds[next.boardIdlePromptCount];
    if (elapsedOnBoard >= targetMs) {
      const cueKey: SystemVoiceCueKey =
        next.boardIdlePromptCount === 0
          ? 'board_mutter'
          : next.boardIdlePromptCount === 1
          ? 'board_idle_ask'
          : 'board_wait';
      next = {
        ...next,
        boardIdlePromptCount: next.boardIdlePromptCount + 1,
        lastBoardIdlePromptAtMs: nowMs,
      };
      cues.push(systemCue(cueKey));
    }
  }
  const active = next.activeEvent;
  const def = active ? eventsMap[active.eventId] : undefined;
  if (next.status === 'running_event' && active && def && !active.isPausedByParent) {
    const elapsed = active.priorElapsedMs + nowMs - active.startedAtMs;
    const total = active.effectiveDurationMs + active.addedManualMs;
    const remainingEvent = total - elapsed;
    if (def.audioMode === 'gentle_no_rush') {
      let updated = active;
      if (def.id === 'toilet' && !updated.firedEarlyMutter && elapsed >= 90_000 && elapsed < 420_000) {
        updated = { ...updated, firedEarlyMutter: true };
        if (!flow.liteReminderMode) cues.push(systemCue('toilet_mutter'));
      }
      if (elapsed >= 480_000 && !updated.firedLastMin) {
        updated = { ...updated, firedLastMin: true };
        if (!flow.liteReminderMode) cues.push(systemCue('toilet_8m_check'));
      }
      if (updated !== active) {
        next = { ...next, activeEvent: updated };
      }
    } else if (def.audioMode === 'companion') {
      let updated = active;
      // Per-task gentle mid-activity self-talk (Rule 2: max 1 quiet mutter per task, 2 for 11-min breakfast)
      if (!flow.liteReminderMode && elapsed < total) {
        if (def.id === 'wakeup' && !updated.firedEarlyMutter && elapsed >= Math.min(60_000, total / 2)) {
          updated = { ...updated, firedEarlyMutter: true };
          cues.push(systemCue('wakeup_idle'));
        } else if (def.id === 'dress' && !updated.firedEarlyMutter && elapsed >= 90_000 && elapsed < total / 2) {
          updated = { ...updated, firedEarlyMutter: true };
          cues.push(systemCue('dress_mutter'));
        } else if (def.id === 'wash' && !updated.firedEarlyMutter && elapsed >= 60_000 && elapsed < total / 2) {
          updated = { ...updated, firedEarlyMutter: true };
          cues.push(systemCue('wash_mutter'));
        } else if (def.id === 'breakfast') {
          if (!updated.firedEarlyMutter && elapsed >= 180_000 && elapsed < total / 2) {
            updated = { ...updated, firedEarlyMutter: true };
            cues.push(systemCue('breakfast_mutter_early'));
          } else if (
            !updated.firedLateMutter &&
            updated.firedStageMid &&
            elapsed >= 480_000 &&
            remainingEvent > 90_000
          ) {
            updated = { ...updated, firedLateMutter: true };
            cues.push(systemCue('breakfast_mutter_late'));
          }
        } else if (def.id === 'shoes') {
          if (!updated.firedEarlyMutter && elapsed >= 45_000 && elapsed < total / 2) {
            updated = { ...updated, firedEarlyMutter: true };
            cues.push(systemCue('shoes_mutter_early'));
          } else if (!updated.firedLateMutter && elapsed >= total / 2 && remainingEvent > 70_000) {
            updated = { ...updated, firedLateMutter: true };
            cues.push(systemCue('shoes_mutter_hat'));
          }
        }
      }

      if (!updated.firedStageMid && def.prompts.hasMidCue && elapsed >= total / 2) {
        updated = { ...updated, firedStageMid: true };
        if (!flow.liteReminderMode) cues.push(eventCue(def.id, 'mid'));
      }
      // Rule 4: Short-task relief — skip last-1-min wash nudge on default <= 4 min wash, keep for >= 5 min or other tasks
      const allowLastMin =
        Boolean(def.prompts.hasLastMinCue) &&
        total >= 180_000 &&
        !(def.id === 'wash' && total <= 240_000);
      if (!updated.firedLastMin && allowLastMin && remainingEvent <= 60_000) {
        updated = { ...updated, firedLastMin: true };
        if (!flow.liteReminderMode) cues.push(eventCue(def.id, 'lastMin'));
      }
      if (
        elapsed >= total &&
        updated.overtimePromptCount < 2 &&
        (updated.lastOvertimePromptAtMs === null || nowMs - updated.lastOvertimePromptAtMs >= 120_000)
      ) {
        const isFirstOvertime = updated.overtimePromptCount === 0;
        updated = {
          ...updated,
          overtimePromptCount: updated.overtimePromptCount + 1,
          lastOvertimePromptAtMs: nowMs,
        };
        cues.push(systemCue(isFirstOvertime ? 'overtime_first' : 'overtime_second'));
      }
      if (updated !== active) {
        next = { ...next, activeEvent: updated };
      }
    }
  }
  return { state: next, cues: keepHighestPriorityCue(cues) };
}

export function undoLastCompletion(state: DailySessionState, nowMs: number): DailySessionState {
  const snapshot = state.undoSnapshot;
  if (!snapshot || nowMs > snapshot.expiresAtMs) return state;
  return {
    ...state,
    status: 'board',
    boardEnteredAtMs: nowMs,
    boardIdlePromptCount: 0,
    lastBoardIdlePromptAtMs: null,
    completedRequiredIds: snapshot.previousCompletedRequiredIds,
    parentSkippedRequiredIds: snapshot.previousParentSkippedRequiredIds,
    onDemandRunCount: snapshot.previousOnDemandRunCount,
    pausedProgressMap: snapshot.previousPausedMap,
    interruptedEventId: snapshot.previousInterruptedEventId,
    undoSnapshot: null,
    celebratingEventId: null,
    celebratingEndsAtMs: null,
    departedAtMs: null,
    wasAbortedByParent: false,
    rehearsalOnTime: false,
    earnedCompletionStar: false,
    earnedOnTimeStar: false,
    storyUnlocked: false,
  };
}

export function parentAddTwoMinutes(state: DailySessionState, nowMs: number): DailySessionState {
  void nowMs;
  return state.activeEvent
    ? {
        ...state,
        activeEvent: {
          ...state.activeEvent,
          addedManualMs: state.activeEvent.addedManualMs + 120_000,
        },
      }
    : state;
}

export function parentTogglePause(state: DailySessionState, nowMs: number): DailySessionState {
  const active = state.activeEvent;
  if (!active) return state;
  if (active.isPausedByParent) {
    const pauseDuration = Math.max(0, nowMs - (active.pausedAtMs ?? nowMs));
    return {
      ...state,
      activeEvent: {
        ...active,
        startedAtMs: active.startedAtMs + pauseDuration,
        isPausedByParent: false,
        pausedAtMs: null,
      },
    };
  }
  return { ...state, activeEvent: { ...active, isPausedByParent: true, pausedAtMs: nowMs } };
}

export function parentSkipEvent(
  state: DailySessionState,
  eventId: string,
  flow: FlowDefinition,
  nowMs: number
): DailySessionState {
  const item = flow.items.find((i) => isFlowItemEnabled(i) && i.eventId === eventId);
  if (!item) return state;
  if (!state.completedRequiredIds.includes(eventId) && !state.parentSkippedRequiredIds.includes(eventId)) {
    return {
      ...state,
      parentSkippedRequiredIds: [...state.parentSkippedRequiredIds, eventId],
      status: 'board',
      activeEvent: null,
      interruptedEventId: null,
      boardEnteredAtMs: nowMs,
      boardIdlePromptCount: 0,
      lastBoardIdlePromptAtMs: null,
    };
  }
  return state;
}

export function parentRestoreCompletedEvent(
  state: DailySessionState,
  eventId: string,
  nowMs: number = Date.now()
): DailySessionState {
  return {
    ...state,
    completedRequiredIds: state.completedRequiredIds.filter((id) => id !== eventId),
    parentSkippedRequiredIds: state.parentSkippedRequiredIds.filter((id) => id !== eventId),
    status: 'board',
    activeEvent: null,
    interruptedEventId: null,
    boardEnteredAtMs: nowMs,
  };
}

export function reconcileSessionWithFlow(
  state: DailySessionState,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): DailySessionState {
  const enabledEventIds = new Set(
    flow.items
      .filter((i) => isFlowItemEnabled(i) && Boolean(eventsMap[i.eventId]))
      .map((i) => i.eventId)
  );
  const existingEventIds = new Set(Object.keys(eventsMap));

  let changed = false;

  const completedRequiredIds = state.completedRequiredIds.filter((id) => existingEventIds.has(id));
  if (completedRequiredIds.length !== state.completedRequiredIds.length) changed = true;

  const parentSkippedRequiredIds = state.parentSkippedRequiredIds.filter((id) =>
    existingEventIds.has(id)
  );
  if (parentSkippedRequiredIds.length !== state.parentSkippedRequiredIds.length) changed = true;

  const onDemandRunCount: Record<string, number> = {};
  for (const [id, count] of Object.entries(state.onDemandRunCount)) {
    if (existingEventIds.has(id)) {
      onDemandRunCount[id] = count;
    } else {
      changed = true;
    }
  }

  const pausedProgressMap: Record<string, PausedEventProgress> = {};
  for (const [id, progress] of Object.entries(state.pausedProgressMap)) {
    if (enabledEventIds.has(id)) {
      pausedProgressMap[id] = progress;
    } else {
      changed = true;
    }
  }

  const interruptedEventId =
    state.interruptedEventId && enabledEventIds.has(state.interruptedEventId)
      ? state.interruptedEventId
      : null;
  if (interruptedEventId !== state.interruptedEventId) changed = true;

  const undoSnapshot =
    state.undoSnapshot && enabledEventIds.has(state.undoSnapshot.eventId)
      ? state.undoSnapshot
      : null;
  if (undoSnapshot !== state.undoSnapshot) changed = true;

  const cleaned: DailySessionState = changed
    ? {
        ...state,
        completedRequiredIds,
        parentSkippedRequiredIds,
        onDemandRunCount,
        pausedProgressMap,
        interruptedEventId,
        undoSnapshot,
      }
    : state;

  if (
    cleaned.status === 'running_event' &&
    (!cleaned.activeEvent || !enabledEventIds.has(cleaned.activeEvent.eventId))
  ) {
    return board(cleaned, nowMs);
  }
  if (
    cleaned.status === 'celebrating' &&
    (!cleaned.celebratingEventId || !enabledEventIds.has(cleaned.celebratingEventId))
  ) {
    return board(cleaned, nowMs);
  }
  return cleaned;
}

export function reconcileSessionWithSchedule(
  state: DailySessionState,
  schedule: ScheduleOverrideConfig
): DailySessionState {
  if (state.isRehearsal) return state;
  if (isSchoolDay(state.dateKey, schedule).isSchoolDay) return state;
  if (
    state.status === 'board' ||
    state.status === 'running_event' ||
    state.status === 'celebrating' ||
    (state.status === 'finished' && Boolean(state.wasAbortedByParent))
  ) {
    return {
      ...createInitialDailySession(state.dateKey, false),
      assignedStoryIndex: state.assignedStoryIndex,
      assignedOutfitId: state.assignedOutfitId,
      assignedBreakfastId: state.assignedBreakfastId,
    };
  }
  return state;
}

export function parentAbortSession(state: DailySessionState): DailySessionState {
  return {
    ...state,
    status: 'finished',
    activeEvent: null,
    celebratingEventId: null,
    celebratingEndsAtMs: null,
    departedAtMs: null,
    wasAbortedByParent: true,
    rehearsalOnTime: false,
    earnedCompletionStar: false,
    earnedOnTimeStar: false,
    storyUnlocked: false,
  };
}

export function recordStoryPlayed(state: DailySessionState): DailySessionState {
  return { ...state, storyPlayCount: Math.min(2, state.storyPlayCount + 1) };
}
