import type {
  ActiveRunningEvent,
  DailySessionState,
  DinnerFlowConfig,
  DinnerSessionState,
  DinnerVariantId,
  EventDefinition,
  PausedEventProgress,
  ScheduleOverrideConfig,
  SystemVoiceCueKey,
  VoiceCue,
} from './types';
import {
  DEFAULT_DINNER_EVENTS,
  DEFAULT_EVENTS,
  DINNER_STEP_IDS,
  DINNER_VARIANTS,
} from './defaults';
import { isSchoolDay } from './holidayCalendar';

export type DinnerTransition = {
  state: DinnerSessionState;
  cues: VoiceCue[];
  dinnerStarDelta?: boolean;
};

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
      case 'dinner_complete_star':
        return 100;
      case 'overtime_first':
      case 'overtime_second':
      case 'toilet_8m_check':
        return 80;
      case 'dinner_board_ask':
        return 60;
      case 'dinner_eat_mutter_early':
      case 'dinner_eat_mutter_late':
      case 'toilet_mutter':
        return 40;
      default:
        return 50;
    }
  }
  return cue.slot === 'done' ? 85 : cue.slot === 'lastMin' ? 75 : cue.slot === 'mid' ? 65 : 70;
}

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

export function buildDinnerEventsMap(
  dinnerFlow: DinnerFlowConfig,
  sharedEvents?: EventDefinition[]
): Record<string, EventDefinition> {
  const toiletBase =
    sharedEvents?.find((e) => e.id === 'toilet') ??
    DEFAULT_EVENTS.find((e) => e.id === 'toilet')!;

  const list: EventDefinition[] = DEFAULT_DINNER_EVENTS.map((base) => {
    const plannedMin =
      base.id === 'dinner_wash'
        ? dinnerFlow.washMin
        : base.id === 'dinner_eat'
        ? dinnerFlow.eatMin
        : dinnerFlow.rinseMin;
    return {
      ...base,
      plannedMin,
      minFloorMin: plannedMin,
    };
  });
  return Object.fromEntries([...list, toiletBase].map((e) => [e.id, e]));
}

export function isDinnerFlowActiveToday(
  dateKey: string,
  dinnerFlow: DinnerFlowConfig,
  schedule: ScheduleOverrideConfig
): boolean {
  if (!dinnerFlow.enabled) return false;
  if (dinnerFlow.scheduleMode === 'school_days_only') {
    return isSchoolDay(dateKey, schedule).isSchoolDay;
  }
  return true;
}

export function isDinnerSessionActive(session: DinnerSessionState): boolean {
  return (
    session.status === 'board' ||
    session.status === 'running_event' ||
    session.status === 'celebrating'
  );
}

export function canStartDinnerNow(params: {
  now: Date;
  morningSession: DailySessionState;
  dinnerSession: DinnerSessionState;
  dinnerFlow: DinnerFlowConfig;
  schedule: ScheduleOverrideConfig;
}): boolean {
  const { now, morningSession, dinnerSession, dinnerFlow, schedule } = params;
  if (morningSession.isRehearsal || dinnerSession.isRehearsal) return false;
  if (!isDinnerFlowActiveToday(dinnerSession.dateKey, dinnerFlow, schedule)) return false;
  if (dinnerSession.status !== 'idle') return false;
  if (
    morningSession.status === 'board' ||
    morningSession.status === 'running_event' ||
    morningSession.status === 'celebrating'
  ) {
    return false;
  }
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return clock >= dinnerFlow.windowStartClock && clock <= dinnerFlow.windowEndClock;
}

export function isDinnerStepUnlocked(
  state: DinnerSessionState,
  eventId: string
): boolean {
  if (eventId === 'toilet' || eventId === 'dinner_wash') return true;
  const isDone = (id: string) =>
    state.completedRequiredIds.includes(id) || state.parentSkippedRequiredIds.includes(id);
  if (eventId === 'dinner_eat') return isDone('dinner_wash');
  if (eventId === 'dinner_rinse') return isDone('dinner_wash') && isDone('dinner_eat');
  return false;
}

export function pickDailyDinnerVariantForDate(dateKey: string): DinnerVariantId {
  const parts = dateKey.split('-').map(Number);
  const y = parts[0] || 2026;
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  const dayNum = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const idx = ((dayNum % DINNER_VARIANTS.length) + DINNER_VARIANTS.length) % DINNER_VARIANTS.length;
  return DINNER_VARIANTS[idx].id;
}

export function cycleRehearsalDinnerVariant(state: DinnerSessionState): DinnerSessionState {
  if (!state.isRehearsal) return state;
  const curIdx = Math.max(
    0,
    DINNER_VARIANTS.findIndex((v) => v.id === state.assignedDinnerId)
  );
  const next = DINNER_VARIANTS[(curIdx + 1) % DINNER_VARIANTS.length];
  return {
    ...state,
    assignedDinnerId: next.id,
  };
}

export function createInitialDinnerSession(
  dateKey: string,
  isRehearsal = false
): DinnerSessionState {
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
    celebratingEventId: null,
    celebratingDurationMs: 0,
    celebratingEndsAtMs: null,
    undoSnapshot: null,
    completedAtMs: null,
    wasAbortedByParent: false,
    earnedDinnerStar: false,
    assignedDinnerId: pickDailyDinnerVariantForDate(dateKey),
  };
}

function toBoard(state: DinnerSessionState, nowMs: number): DinnerSessionState {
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
    wasCompressed: false,
    addedManualMs: active.addedManualMs,
    accumulatedElapsedMs: Math.max(0, elapsed),
    firedStageMid: active.firedStageMid,
    firedLastMin: active.firedLastMin,
    firedEarlyMutter: Boolean(active.firedEarlyMutter),
    firedLateMutter: Boolean(active.firedLateMutter),
    overtimePromptCount: active.overtimePromptCount,
  };
}

function startDinnerEvent(
  state: DinnerSessionState,
  eventId: string,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number,
  options?: { switchedFromTaskToToilet?: boolean }
): DinnerTransition {
  const def = eventsMap[eventId];
  if (!def) return { state, cues: [] };
  const paused = state.pausedProgressMap[eventId];
  const map = { ...state.pausedProgressMap };
  let active: ActiveRunningEvent;
  if (paused) {
    delete map[eventId];
    active = {
      eventId,
      startedAtMs: nowMs,
      priorElapsedMs: paused.accumulatedElapsedMs,
      effectiveDurationMs: paused.effectiveDurationMs,
      wasCompressed: false,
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
    active = {
      eventId,
      startedAtMs: nowMs,
      priorElapsedMs: 0,
      effectiveDurationMs: def.plannedMin * 60_000,
      wasCompressed: false,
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
  const next: DinnerSessionState = {
    ...state,
    status: 'running_event',
    activeEvent: active,
    pausedProgressMap: map,
    boardEnteredAtMs: null,
    boardIdlePromptCount: 0,
    lastBoardIdlePromptAtMs: null,
  };
  let cues: VoiceCue[];
  if (paused) {
    cues = [systemCue('action_resume')];
  } else if (options?.switchedFromTaskToToilet) {
    cues = [systemCue('action_switch_toilet')];
  } else {
    cues = [eventCue(eventId, 'start')];
  }
  return { state: next, cues };
}

export function startDinnerSession(
  state: DinnerSessionState,
  dinnerFlow: DinnerFlowConfig,
  nowMs: number,
  sharedEvents?: EventDefinition[]
): DinnerTransition {
  if (state.status !== 'idle') return { state, cues: [] };
  const eventsMap = buildDinnerEventsMap(dinnerFlow, sharedEvents);
  const opened: DinnerSessionState = { ...state, openedAtMs: nowMs };
  return startDinnerEvent(opened, DINNER_STEP_IDS[0], eventsMap, nowMs);
}

export function returnToDinnerBoard(state: DinnerSessionState, nowMs: number): DinnerSessionState {
  if (state.status !== 'running_event' || !state.activeEvent) return state;
  const active = state.activeEvent;
  const progress = snapshotPausedProgress(active, nowMs);
  return toBoard(
    {
      ...state,
      interruptedEventId: null,
      pausedProgressMap: { ...state.pausedProgressMap, [active.eventId]: progress },
    },
    nowMs
  );
}

export function selectDinnerEvent(
  state: DinnerSessionState,
  eventId: string,
  dinnerFlow: DinnerFlowConfig,
  nowMs: number,
  sharedEvents?: EventDefinition[]
): DinnerTransition {
  const eventsMap = buildDinnerEventsMap(dinnerFlow, sharedEvents);
  const def = eventsMap[eventId];
  if (!def) return { state, cues: [] };
  if (
    def.role === 'required' &&
    (state.completedRequiredIds.includes(eventId) || state.parentSkippedRequiredIds.includes(eventId))
  ) {
    return { state, cues: [] };
  }
  if (!isDinnerStepUnlocked(state, eventId)) {
    return { state, cues: [] };
  }
  let next: DinnerSessionState = { ...state };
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
  return startDinnerEvent(next, eventId, eventsMap, nowMs, { switchedFromTaskToToilet });
}

export function completeDinnerEvent(
  state: DinnerSessionState,
  eventId: string,
  mode: 'from_circle' | 'quick_swipe',
  dinnerFlow: DinnerFlowConfig,
  nowMs: number,
  sharedEvents?: EventDefinition[]
): DinnerTransition {
  const eventsMap = buildDinnerEventsMap(dinnerFlow, sharedEvents);
  const def = eventsMap[eventId];
  if (!def) return { state, cues: [] };
  if (mode === 'from_circle' && (state.status !== 'running_event' || state.activeEvent?.eventId !== eventId)) {
    return { state, cues: [] };
  }
  if (!isDinnerStepUnlocked(state, eventId)) {
    return { state, cues: [] };
  }
  if (
    def.role === 'required' &&
    (state.completedRequiredIds.includes(eventId) || state.parentSkippedRequiredIds.includes(eventId))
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

  const isLast = eventId === 'dinner_rinse';
  const durationMs = isLast ? 3800 : def.id === 'toilet' ? 3200 : 2200;

  const next: DinnerSessionState = {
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
    const earnedStar = !state.isRehearsal && state.parentSkippedRequiredIds.length === 0;
    const real: DinnerSessionState = {
      ...next,
      completedAtMs: nowMs,
      wasAbortedByParent: false,
      earnedDinnerStar: earnedStar,
    };
    return {
      state: real,
      cues: [systemCue('dinner_complete_star')],
      dinnerStarDelta: earnedStar,
    };
  }
  return { state: next, cues: [eventCue(eventId, 'done', { mode })] };
}

function finishDinnerCelebration(
  state: DinnerSessionState,
  eventsMap: Record<string, EventDefinition>,
  nowMs: number
): DinnerTransition {
  const eventId = state.celebratingEventId;
  const def = eventId ? eventsMap[eventId] : undefined;
  const resumeId = state.interruptedEventId;
  const canResumeInterrupted =
    Boolean(resumeId) &&
    Boolean(resumeId && eventsMap[resumeId]) &&
    !state.completedRequiredIds.includes(resumeId!) &&
    !state.parentSkippedRequiredIds.includes(resumeId!);
  if (def?.role === 'on_demand' && resumeId && canResumeInterrupted) {
    const clean = { ...state, interruptedEventId: null };
    return startDinnerEvent(clean, resumeId, eventsMap, nowMs);
  }
  return { state: toBoard({ ...state, interruptedEventId: null }, nowMs), cues: [] };
}

export function tickDinnerSession(
  state: DinnerSessionState,
  dinnerFlow: DinnerFlowConfig,
  nowMs: number,
  sharedEvents?: EventDefinition[]
): DinnerTransition {
  if (!isDinnerSessionActive(state)) {
    return { state, cues: [] };
  }

  const eventsMap = buildDinnerEventsMap(dinnerFlow, sharedEvents);
  let next = state;
  const cues: VoiceCue[] = [];

  if (next.status === 'celebrating' && next.celebratingEndsAtMs !== null && nowMs >= next.celebratingEndsAtMs) {
    if (next.celebratingEventId === 'dinner_rinse') {
      next = {
        ...next,
        status: 'finished',
        celebratingEventId: null,
        celebratingEndsAtMs: null,
        activeEvent: null,
      };
    } else {
      const finished = finishDinnerCelebration(next, eventsMap, nowMs);
      next = finished.state;
      cues.push(...finished.cues);
    }
  }

  if (!isDinnerSessionActive(next)) {
    return { state: next, cues };
  }

  // Dinner board gentle ask: 25s and 65s (max 2 times, never mentions morning school bus!)
  if (next.status === 'board' && next.boardEnteredAtMs !== null && next.boardIdlePromptCount < 2) {
    const elapsedOnBoard = nowMs - next.boardEnteredAtMs;
    const thresholds = [25_000, 65_000];
    if (elapsedOnBoard >= thresholds[next.boardIdlePromptCount]) {
      next = {
        ...next,
        boardIdlePromptCount: next.boardIdlePromptCount + 1,
        lastBoardIdlePromptAtMs: nowMs,
      };
      cues.push(systemCue('dinner_board_ask'));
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
        cues.push(systemCue('toilet_mutter'));
      }
      if (elapsed >= 480_000 && !updated.firedLastMin) {
        updated = { ...updated, firedLastMin: true };
        cues.push(systemCue('toilet_8m_check'));
      }
      if (updated !== active) {
        next = { ...next, activeEvent: updated };
      }
    } else {
      let updated = active;
      if (def.id === 'dinner_eat' && elapsed < total) {
        if (
          !updated.firedEarlyMutter &&
          total >= 480_000 &&
          elapsed >= Math.min(300_000, total * 0.28) &&
          elapsed < total / 2
        ) {
          updated = { ...updated, firedEarlyMutter: true };
          cues.push(systemCue('dinner_eat_mutter_early'));
        } else if (
          !updated.firedLateMutter &&
          updated.firedStageMid &&
          total >= 600_000 &&
          elapsed >= total * 0.75 &&
          remainingEvent > 90_000
        ) {
          updated = { ...updated, firedLateMutter: true };
          cues.push(systemCue('dinner_eat_mutter_late'));
        }
      }

      if (!updated.firedStageMid && def.prompts.hasMidCue && elapsed >= total / 2) {
        updated = { ...updated, firedStageMid: true };
        cues.push(eventCue(def.id, 'mid'));
      }

      const allowLastMin = Boolean(def.prompts.hasLastMinCue) && total >= 180_000;
      if (!updated.firedLastMin && allowLastMin && remainingEvent <= 60_000) {
        updated = { ...updated, firedLastMin: true };
        cues.push(eventCue(def.id, 'lastMin'));
      }

      if (
        elapsed >= total &&
        updated.overtimePromptCount < 2 &&
        (updated.lastOvertimePromptAtMs === null || nowMs - updated.lastOvertimePromptAtMs >= 120_000)
      ) {
        const isFirst = updated.overtimePromptCount === 0;
        updated = {
          ...updated,
          overtimePromptCount: updated.overtimePromptCount + 1,
          lastOvertimePromptAtMs: nowMs,
        };
        cues.push(systemCue(isFirst ? 'overtime_first' : 'overtime_second'));
      }

      if (updated !== active) {
        next = { ...next, activeEvent: updated };
      }
    }
  }

  return { state: next, cues: keepHighestPriorityCue(cues) };
}

export function undoLastDinnerCompletion(
  state: DinnerSessionState,
  nowMs: number
): DinnerSessionState {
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
    completedAtMs: null,
    wasAbortedByParent: false,
    earnedDinnerStar: false,
  };
}

export function parentAddTwoMinutesDinner(state: DinnerSessionState): DinnerSessionState {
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

export function parentTogglePauseDinner(
  state: DinnerSessionState,
  nowMs: number
): DinnerSessionState {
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

export function parentSkipDinnerEvent(
  state: DinnerSessionState,
  eventId: string,
  nowMs: number
): DinnerSessionState {
  if (!(DINNER_STEP_IDS as readonly string[]).includes(eventId)) return state;
  if (eventId === 'dinner_rinse') return state;
  if (!state.completedRequiredIds.includes(eventId) && !state.parentSkippedRequiredIds.includes(eventId)) {
    return toBoard(
      {
        ...state,
        parentSkippedRequiredIds: [...state.parentSkippedRequiredIds, eventId],
        interruptedEventId: null,
      },
      nowMs
    );
  }
  return state;
}

export function parentRestoreDinnerEvent(
  state: DinnerSessionState,
  eventId: string,
  nowMs: number
): DinnerSessionState {
  return toBoard(
    {
      ...state,
      completedRequiredIds: state.completedRequiredIds.filter((id) => id !== eventId),
      parentSkippedRequiredIds: state.parentSkippedRequiredIds.filter((id) => id !== eventId),
      interruptedEventId: null,
    },
    nowMs
  );
}

export function parentAbortDinnerSession(state: DinnerSessionState): DinnerSessionState {
  return {
    ...state,
    status: 'finished',
    activeEvent: null,
    celebratingEventId: null,
    celebratingEndsAtMs: null,
    completedAtMs: null,
    wasAbortedByParent: true,
    earnedDinnerStar: false,
  };
}
