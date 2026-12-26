import type {
  ActiveRunningEvent,
  DailySessionState,
  EventDefinition,
  FlowDefinition,
  PausedEventProgress,
  ScheduleOverrideConfig,
  ScreenPhase,
  VoiceCue,
} from './types';
import { getDeadlineEndMs, isSchoolDay, parseClockOnDate } from './holidayCalendar';
import { computeEffectiveEventDurationMs, isFlowItemEnabled } from './timeEngine';

export type Transition = {
  state: DailySessionState;
  cues: VoiceCue[];
  ledgerDelta?: { completionStar: boolean; onTimeStar: boolean };
};

const eventCue = (eventId: string, slot: 'start' | 'mid' | 'lastMin' | 'done'): VoiceCue => ({
  kind: 'event_prompt',
  eventId,
  slot,
  prependNickname: true,
});

const systemCue = (
  cueKey:
    | 'board_idle_ask'
    | 'deadline_10m'
    | 'deadline_5m'
    | 'tight_schedule_cheer'
    | 'overtime_gentle'
    | 'toilet_8m_check'
    | 'depart_ontime'
    | 'depart_late'
    | 'resume_chime',
  prependNickname = true
): VoiceCue => ({ kind: 'system_cue', cueKey, prependNickname });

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
    overtimePromptCount: active.overtimePromptCount,
  };
}

function startEvent(
  state: DailySessionState,
  eventId: string,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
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
  // When resuming an interrupted task (e.g. back from toilet), play only a soft chime instead of repeating full opening speech
  const cues: VoiceCue[] = paused
    ? [systemCue('resume_chime', false)]
    : [eventCue(eventId, 'start')];
  if (active.wasCompressed && !paused) {
    cues.push(systemCue('tight_schedule_cheer'));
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

export function createInitialDailySession(dateKey: string, isRehearsal = false): DailySessionState {
  let hash = 0;
  for (const character of dateKey) hash = (hash * 31 + character.charCodeAt(0)) | 0;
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
  if (state.status === 'running_event' && state.activeEvent && state.activeEvent.eventId !== eventId) {
    const active = state.activeEvent;
    const progress = snapshotPausedProgress(active, nowMs);
    const activeDef = eventsMap[active.eventId];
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
  return startEvent(next, eventId, flow, eventsMap, nowMs);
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
  const durationMs = isLast ? 3000 : def.id === 'toilet' ? 3000 : 2000;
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
  const cues: VoiceCue[] = [eventCue(eventId, 'done')];
  if (isLast) {
    const isBeforeDeadline =
      nowMs <= getDeadlineEndMs(state.dateKey, flow.deadlineClock) &&
      state.parentSkippedRequiredIds.length === 0;
    const earnedCompletion = !state.isRehearsal;
    const earnedOnTime = !state.isRehearsal && isBeforeDeadline;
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
    cues.push(systemCue(isBeforeDeadline ? 'depart_ontime' : 'depart_late'));
    return {
      state: real,
      cues,
      ledgerDelta: { completionStar: earnedCompletion, onTimeStar: earnedOnTime },
    };
  }
  return { state: next, cues };
}

export function tickSession(
  state: DailySessionState,
  flow: FlowDefinition,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): Transition {
  let next = { ...state };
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
  if (next.status === 'board' && next.boardEnteredAtMs !== null && next.boardIdlePromptCount < 2) {
    const due =
      next.boardIdlePromptCount === 0
        ? next.boardEnteredAtMs + 20_000
        : (next.lastBoardIdlePromptAtMs ?? next.boardEnteredAtMs) + 30_000;
    if (nowMs >= due) {
      next = {
        ...next,
        boardIdlePromptCount: next.boardIdlePromptCount + 1,
        lastBoardIdlePromptAtMs: nowMs,
      };
      cues.push(systemCue('board_idle_ask'));
    }
  }
  const active = next.activeEvent;
  const def = active ? eventsMap[active.eventId] : undefined;
  if (next.status === 'running_event' && active && def && !active.isPausedByParent) {
    const elapsed = active.priorElapsedMs + nowMs - active.startedAtMs;
    const total = active.effectiveDurationMs + active.addedManualMs;
    const remainingEvent = total - elapsed;
    if (def.audioMode === 'gentle_no_rush') {
      if (elapsed >= 480_000 && !active.firedLastMin) {
        next = { ...next, activeEvent: { ...active, firedLastMin: true } };
        if (!flow.liteReminderMode) cues.push(systemCue('toilet_8m_check'));
      }
    } else if (def.audioMode === 'companion') {
      let updated = { ...active };
      if (!updated.firedStageMid && def.prompts.midKey && elapsed >= total / 2) {
        updated = { ...updated, firedStageMid: true };
        if (!flow.liteReminderMode) cues.push(eventCue(def.id, 'mid'));
      }
      if (!updated.firedLastMin && def.prompts.lastMinKey && total >= 180_000 && remainingEvent <= 60_000) {
        updated = { ...updated, firedLastMin: true };
        if (!flow.liteReminderMode) cues.push(eventCue(def.id, 'lastMin'));
      }
      if (
        elapsed >= total &&
        updated.overtimePromptCount < 2 &&
        (updated.lastOvertimePromptAtMs === null || nowMs - updated.lastOvertimePromptAtMs >= 120_000)
      ) {
        updated = {
          ...updated,
          overtimePromptCount: updated.overtimePromptCount + 1,
          lastOvertimePromptAtMs: nowMs,
        };
        cues.push(systemCue('overtime_gentle'));
      }
      next = { ...next, activeEvent: updated };
    }
  }
  return { state: next, cues };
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
