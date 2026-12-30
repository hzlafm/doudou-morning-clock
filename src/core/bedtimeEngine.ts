import type {
  ActiveRunningEvent,
  BedtimeActivityId,
  BedtimeFlowConfig,
  BedtimeModeId,
  BedtimeSessionState,
  DailySessionState,
  DinnerSessionState,
  EventDefinition,
  PausedEventProgress,
  ScheduleOverrideConfig,
  SystemVoiceCueKey,
  VoiceCue,
} from './types';
import {
  BEDTIME_ACTIVITY_MIN_FLOOR_MIN,
  BEDTIME_AUTO_GOODNIGHT_GRACE_MS,
  BEDTIME_MODE_BY_ID,
  DEFAULT_EVENTS,
  DEFAULT_BEDTIME_EVENTS,
} from './defaults';
import { isSchoolDay, parseClockOnDate } from './holidayCalendar';

export type BedtimeTransition = { state: BedtimeSessionState; cues: VoiceCue[]; bedtimeStarDelta?: boolean };

const systemCue = (cueKey: SystemVoiceCueKey): VoiceCue => ({ kind: 'system_cue', cueKey });
const eventCue = (eventId: string, slot: 'start' | 'mid' | 'lastMin' | 'done', mode?: 'from_circle' | 'quick_swipe'): VoiceCue => ({
  kind: 'event_prompt', eventId, slot, ...(mode ? { mode } : {}),
});
const requiredSteps = new Set(DEFAULT_BEDTIME_EVENTS.filter((event) => event.role === 'required').map((event) => event.id));
const undressSteps = new Set(['bed_wash_bum', 'bed_bath', 'bed_bath_hair', 'bed_blowdry', 'bed_lotion', 'bed_story', 'bed_pretend']);

export function getBedtimeWashStepIds(modeId: BedtimeModeId | null): readonly string[] {
  return modeId ? BEDTIME_MODE_BY_ID[modeId].stepIds : [];
}

export function isBedtimeActivityId(eventId: string): eventId is BedtimeActivityId {
  return eventId === 'bed_story' || eventId === 'bed_pretend';
}

export function buildBedtimeEventsMap(bedtimeFlow: BedtimeFlowConfig, sharedEvents?: EventDefinition[]): Record<string, EventDefinition> {
  const minutes: Record<string, number> = {
    bed_brush: bedtimeFlow.brushMin,
    bed_footbath: bedtimeFlow.footbathMin,
    bed_wash_bum: bedtimeFlow.washBumMin,
    bed_bath: bedtimeFlow.bathMin,
    bed_bath_hair: bedtimeFlow.bathHairMin,
    bed_blowdry: bedtimeFlow.blowdryMin,
    bed_lotion: bedtimeFlow.lotionMin,
    bed_story: bedtimeFlow.activityMin,
    bed_pretend: bedtimeFlow.activityMin,
  };
  const list = DEFAULT_BEDTIME_EVENTS.map((base) => ({
    ...base,
    plannedMin: minutes[base.id] ?? base.plannedMin,
    minFloorMin: isBedtimeActivityId(base.id)
      ? Math.min(bedtimeFlow.activityMin, BEDTIME_ACTIVITY_MIN_FLOOR_MIN)
      : (minutes[base.id] ?? base.minFloorMin),
  }));
  const toilet = sharedEvents?.find((event) => event.id === 'toilet') ?? DEFAULT_EVENTS.find((event) => event.id === 'toilet');
  return Object.fromEntries([...list, ...(toilet ? [toilet] : [])].map((event) => [event.id, event]));
}

export function isBedtimeFlowActiveToday(dateKey: string, bedtimeFlow: BedtimeFlowConfig, schedule: ScheduleOverrideConfig): boolean {
  if (!bedtimeFlow.enabled) return false;
  return bedtimeFlow.scheduleMode !== 'school_days_only' || isSchoolDay(dateKey, schedule).isSchoolDay;
}

export function isBedtimeSessionActive(session: BedtimeSessionState): boolean {
  return session.status === 'board' || session.status === 'running_event' || session.status === 'celebrating';
}

const clockOf = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const morningOrDinnerActive = (session: DailySessionState | DinnerSessionState) =>
  session.status === 'board' || session.status === 'running_event' || session.status === 'celebrating';

export function canStartBedtimeNow(params: { now: Date; morningSession: DailySessionState; dinnerSession: DinnerSessionState; bedtimeSession: BedtimeSessionState; bedtimeFlow: BedtimeFlowConfig; schedule: ScheduleOverrideConfig }): boolean {
  const { now, morningSession, dinnerSession, bedtimeSession, bedtimeFlow, schedule } = params;
  const clock = clockOf(now);
  return !bedtimeSession.isRehearsal && !morningSession.isRehearsal && !dinnerSession.isRehearsal &&
    isBedtimeFlowActiveToday(bedtimeSession.dateKey, bedtimeFlow, schedule) && bedtimeSession.status === 'idle' &&
    !morningOrDinnerActive(morningSession) && !morningOrDinnerActive(dinnerSession) &&
    clock >= bedtimeFlow.windowStartClock && clock <= bedtimeFlow.windowEndClock;
}

export function shouldBunnyBeAwakeForBedtime(params: { now: Date; bedtimeSession: BedtimeSessionState; bedtimeFlow: BedtimeFlowConfig; schedule: ScheduleOverrideConfig }): boolean {
  const { now, bedtimeSession, bedtimeFlow, schedule } = params;
  if (isBedtimeSessionActive(bedtimeSession)) {
    const isGoodnightCelebrating =
      bedtimeSession.status === 'celebrating' &&
      isBedtimeActivityId(bedtimeSession.celebratingEventId ?? '');
    return !isGoodnightCelebrating && bedtimeSession.awaitingAutoGoodnightSinceMs === null;
  }
  if (bedtimeSession.status !== 'idle' || !isBedtimeFlowActiveToday(bedtimeSession.dateKey, bedtimeFlow, schedule)) return false;
  const clock = clockOf(now);
  return clock >= bedtimeFlow.windowStartClock && clock < bedtimeFlow.targetSleepClock;
}

const cleared = (state: BedtimeSessionState, id: string) => state.completedRequiredIds.includes(id) || state.parentSkippedRequiredIds.includes(id);
export function areBedtimeWashStepsCleared(state: BedtimeSessionState): boolean {
  const ids = getBedtimeWashStepIds(state.modeId);
  return ids.length > 0 && ids.every((id) => cleared(state, id));
}

export function isBedtimeStepUnlocked(state: BedtimeSessionState, eventId: string): boolean {
  if (eventId === 'toilet') return true;
  if (getBedtimeWashStepIds(state.modeId).includes(eventId)) return true;
  return isBedtimeActivityId(eventId) && areBedtimeWashStepsCleared(state) && !state.selectedActivityId && state.completedAtMs === null;
}

export function isBedtimeBunnyUndressed(state: BedtimeSessionState): boolean {
  const activeUndressed =
    (state.status === 'running_event' && Boolean(state.activeEvent && undressSteps.has(state.activeEvent.eventId))) ||
    (state.status === 'celebrating' && Boolean(state.celebratingEventId && undressSteps.has(state.celebratingEventId)));
  return Boolean(
    activeUndressed ||
      state.completedRequiredIds.some((id) => undressSteps.has(id)) ||
      state.parentSkippedRequiredIds.some((id) => undressSteps.has(id)) ||
      areBedtimeWashStepsCleared(state)
  );
}

export function computeBedtimeActivityDurationMs(params: { nowMs: number; dateKey: string; bedtimeFlow: BedtimeFlowConfig }): { durationMs: number; wasShortened: boolean } {
  const { nowMs, dateKey, bedtimeFlow } = params;
  const plannedMs = bedtimeFlow.activityMin * 60_000;
  const floorMs = Math.min(plannedMs, BEDTIME_ACTIVITY_MIN_FLOOR_MIN * 60_000);
  const remMs = parseClockOnDate(dateKey, bedtimeFlow.targetSleepClock) - nowMs;
  if (remMs < plannedMs) return { durationMs: Math.max(floorMs, Math.min(plannedMs, Math.floor(remMs / 60_000) * 60_000)), wasShortened: true };
  return { durationMs: plannedMs, wasShortened: false };
}

export function createInitialBedtimeSession(dateKey: string, isRehearsal = false): BedtimeSessionState {
  return {
    dateKey, isRehearsal, status: 'idle', modeId: null, openedAtMs: null,
    completedRequiredIds: [], parentSkippedRequiredIds: [], selectedActivityId: null, onDemandRunCount: {},
    activeEvent: null, interruptedEventId: null, pausedProgressMap: {}, boardEnteredAtMs: null,
    boardIdlePromptCount: 0, lastBoardIdlePromptAtMs: null, celebratingEventId: null,
    celebratingDurationMs: 0, celebratingEndsAtMs: null, awaitingAutoGoodnightSinceMs: null,
    completedViaAutoGoodnight: false, undoSnapshot: null, completedAtMs: null,
    wasAbortedByParent: false, earnedBedtimeStar: false,
  };
}

function board(state: BedtimeSessionState, nowMs: number): BedtimeSessionState {
  return { ...state, status: 'board', activeEvent: null, boardEnteredAtMs: nowMs, boardIdlePromptCount: 0, lastBoardIdlePromptAtMs: null, celebratingEventId: null, celebratingEndsAtMs: null, awaitingAutoGoodnightSinceMs: null };
}

function snapshotProgress(active: ActiveRunningEvent, nowMs: number): PausedEventProgress {
  const endpoint = active.isPausedByParent && active.pausedAtMs !== null ? active.pausedAtMs : nowMs;
  return {
    eventId: active.eventId, effectiveDurationMs: active.effectiveDurationMs, wasCompressed: active.wasCompressed,
    addedManualMs: active.addedManualMs, accumulatedElapsedMs: Math.max(0, active.priorElapsedMs + endpoint - active.startedAtMs),
    firedStageMid: active.firedStageMid, firedLastMin: active.firedLastMin, firedEarlyMutter: Boolean(active.firedEarlyMutter),
    firedLateMutter: Boolean(active.firedLateMutter), overtimePromptCount: active.overtimePromptCount,
  };
}

function startEvent(state: BedtimeSessionState, eventId: string, flow: BedtimeFlowConfig, nowMs: number, switchedToilet = false): BedtimeTransition {
  const paused = state.pausedProgressMap[eventId];
  const pausedMap = { ...state.pausedProgressMap };
  if (paused) delete pausedMap[eventId];
  const activityDuration = isBedtimeActivityId(eventId) ? computeBedtimeActivityDurationMs({ nowMs, dateKey: state.dateKey, bedtimeFlow: flow }) : null;
  const activeEvent: ActiveRunningEvent = {
    eventId, startedAtMs: nowMs, priorElapsedMs: paused?.accumulatedElapsedMs ?? 0,
    effectiveDurationMs: paused?.effectiveDurationMs ?? activityDuration?.durationMs ?? (buildBedtimeEventsMap(flow)[eventId]?.plannedMin ?? 0) * 60_000,
    wasCompressed: paused?.wasCompressed ?? Boolean(activityDuration?.wasShortened), addedManualMs: paused?.addedManualMs ?? 0,
    isPausedByParent: false, pausedAtMs: null, firedStageMid: paused?.firedStageMid ?? false,
    firedLastMin: paused?.firedLastMin ?? false, firedEarlyMutter: paused?.firedEarlyMutter ?? false,
    firedLateMutter: paused?.firedLateMutter ?? false, overtimePromptCount: paused?.overtimePromptCount ?? 0, lastOvertimePromptAtMs: null,
  };
  const next = { ...state, status: 'running_event' as const, activeEvent, pausedProgressMap: pausedMap, boardEnteredAtMs: null, boardIdlePromptCount: 0, lastBoardIdlePromptAtMs: null, interruptedEventId: switchedToilet ? state.interruptedEventId : null };
  const cues = paused ? [systemCue('action_resume')] : switchedToilet ? [systemCue('action_switch_toilet')] : activityDuration?.wasShortened ? [systemCue(eventId === 'bed_story' ? 'bed_story_start_short' : 'bed_pretend_start_short')] : [eventCue(eventId, 'start')];
  return { state: next, cues };
}

export function startBedtimeSession(state: BedtimeSessionState, modeId: BedtimeModeId, _bedtimeFlow: BedtimeFlowConfig, nowMs: number): BedtimeTransition {
  if (state.status !== 'idle') return { state, cues: [] };
  const cue: Record<BedtimeModeId, SystemVoiceCueKey> = { no_bath: 'bed_mode_nobath', bath_only: 'bed_mode_bath', bath_and_hair: 'bed_mode_washhair' };
  return { state: { ...state, status: 'board', modeId, openedAtMs: nowMs, boardEnteredAtMs: nowMs }, cues: [systemCue(cue[modeId])] };
}

export function returnToBedtimeBoard(state: BedtimeSessionState, nowMs: number): BedtimeSessionState {
  if (state.status !== 'running_event' || !state.activeEvent) return state;
  const active = state.activeEvent;
  return board({ ...state, pausedProgressMap: { ...state.pausedProgressMap, [active.eventId]: snapshotProgress(active, nowMs) }, interruptedEventId: null }, nowMs);
}

export function selectBedtimeEvent(state: BedtimeSessionState, eventId: string, bedtimeFlow: BedtimeFlowConfig, nowMs: number, _sharedEvents?: EventDefinition[]): BedtimeTransition {
  if ((eventId !== 'toilet' && !requiredSteps.has(eventId)) || !isBedtimeStepUnlocked(state, eventId)) return { state, cues: [] };
  if (state.completedRequiredIds.includes(eventId) || state.parentSkippedRequiredIds.includes(eventId)) return { state, cues: [] };
  let next = state;
  let switchedToilet = false;
  if (state.status === 'running_event' && state.activeEvent && state.activeEvent.eventId !== eventId) {
    const active = state.activeEvent;
    next = { ...state, status: 'board', activeEvent: null, pausedProgressMap: { ...state.pausedProgressMap, [active.eventId]: snapshotProgress(active, nowMs) }, interruptedEventId: eventId === 'toilet' && active.eventId !== 'toilet' ? active.eventId : null };
    switchedToilet = eventId === 'toilet' && active.eventId !== 'toilet';
  }
  return startEvent(next, eventId, bedtimeFlow, nowMs, switchedToilet);
}

function completionSnapshot(state: BedtimeSessionState, eventId: string, nowMs: number) {
  return { eventId, expiresAtMs: nowMs + 5000, previousCompletedRequiredIds: [...state.completedRequiredIds], previousParentSkippedRequiredIds: [...state.parentSkippedRequiredIds], previousOnDemandRunCount: { ...state.onDemandRunCount }, previousPausedMap: { ...state.pausedProgressMap }, previousInterruptedEventId: state.interruptedEventId };
}

export function completeBedtimeEvent(state: BedtimeSessionState, eventId: string, mode: 'from_circle' | 'quick_swipe', _bedtimeFlow: BedtimeFlowConfig, nowMs: number, _sharedEvents?: EventDefinition[]): BedtimeTransition {
  const isWash = getBedtimeWashStepIds(state.modeId).includes(eventId);
  const isActivity = isBedtimeActivityId(eventId);
  if (!isWash && eventId !== 'toilet' && !isActivity) return { state, cues: [] };
  if (mode === 'from_circle' && (state.status !== 'running_event' || state.activeEvent?.eventId !== eventId)) return { state, cues: [] };
  if (isActivity && !isBedtimeStepUnlocked(state, eventId)) return { state, cues: [] };
  if (isWash && cleared(state, eventId)) return { state, cues: [] };
  if (eventId === 'toilet' && mode === 'quick_swipe') return { state, cues: [] };
  const snapshot = completionSnapshot(state, eventId, nowMs);
  const completedRequiredIds = isWash ? [...state.completedRequiredIds, eventId] : state.completedRequiredIds;
  const onDemandRunCount =
    eventId === 'toilet'
      ? { ...state.onDemandRunCount, toilet: (state.onDemandRunCount.toilet ?? 0) + 1 }
      : state.onDemandRunCount;
  const pausedMap = { ...state.pausedProgressMap }; delete pausedMap[eventId];
  const nextBase = {
    ...state,
    completedRequiredIds,
    onDemandRunCount,
    pausedProgressMap: pausedMap,
    interruptedEventId: state.interruptedEventId === eventId ? null : state.interruptedEventId,
    activeEvent: null,
    undoSnapshot: snapshot,
    celebratingEventId: eventId,
    celebratingEndsAtMs: nowMs + 2200,
    celebratingDurationMs: 2200,
    status: 'celebrating' as const,
  };
  if (isActivity) {
    const earned = !state.isRehearsal && state.parentSkippedRequiredIds.length === 0;
    return { state: { ...nextBase, selectedActivityId: eventId, completedAtMs: nowMs, completedViaAutoGoodnight: false, awaitingAutoGoodnightSinceMs: null, earnedBedtimeStar: earned, celebratingDurationMs: 4500, celebratingEndsAtMs: nowMs + 4500 }, cues: [systemCue('bed_goodnight_star')], bedtimeStarDelta: earned };
  }
  if (eventId === 'toilet') {
    const durationMs = 3200;
    return { state: { ...nextBase, celebratingDurationMs: durationMs, celebratingEndsAtMs: nowMs + durationMs }, cues: [eventCue(eventId, 'done', mode)] };
  }
  const justCleared = !areBedtimeWashStepsCleared(state) && areBedtimeWashStepsCleared({ ...state, completedRequiredIds });
  return { state: { ...nextBase, celebratingDurationMs: justCleared ? 2400 : 2200, celebratingEndsAtMs: nowMs + (justCleared ? 2400 : 2200) }, cues: [justCleared ? systemCue('bed_all_washed') : mode === 'quick_swipe' ? systemCue('bed_quick_done') : eventCue(eventId, 'done', mode)] };
}

export function tickBedtimeSession(state: BedtimeSessionState, bedtimeFlow: BedtimeFlowConfig, nowMs: number, _sharedEvents?: EventDefinition[]): BedtimeTransition {
  if (!isBedtimeSessionActive(state)) return { state, cues: [] };
  let next = state;
  if (next.status === 'celebrating' && next.celebratingEndsAtMs !== null && nowMs >= next.celebratingEndsAtMs) {
    if (isBedtimeActivityId(next.celebratingEventId ?? '')) return { state: { ...next, status: 'finished', celebratingEventId: null, celebratingEndsAtMs: null, activeEvent: null }, cues: [] };
    const resumeId = next.interruptedEventId;
    if (next.celebratingEventId === 'toilet' && resumeId && next.pausedProgressMap[resumeId]) {
      const resumed = startEvent({ ...next, interruptedEventId: null }, resumeId, bedtimeFlow, nowMs);
      return { state: resumed.state, cues: [systemCue('action_resume')] };
    }
    next = board({ ...next, interruptedEventId: null }, nowMs);
  }
  if (!isBedtimeSessionActive(next)) return { state: next, cues: [] };
  let cue: VoiceCue | null = null;
  if (next.status === 'board' && next.boardEnteredAtMs !== null && next.boardIdlePromptCount < 2) {
    const threshold = [25_000, 65_000][next.boardIdlePromptCount];
    if (nowMs - next.boardEnteredAtMs >= threshold) {
      next = { ...next, boardIdlePromptCount: next.boardIdlePromptCount + 1, lastBoardIdlePromptAtMs: nowMs };
      cue = systemCue('bed_board_ask');
    }
  }
  const active = next.activeEvent;
  if (next.status === 'running_event' && active && !active.isPausedByParent) {
    const elapsed = active.priorElapsedMs + nowMs - active.startedAtMs;
    const total = active.effectiveDurationMs + active.addedManualMs;
    const remaining = total - elapsed;
    let updated = active;
    const ensureUpdated = (): ActiveRunningEvent => {
      if (updated === active) updated = { ...active };
      return updated;
    };
    if (isBedtimeActivityId(active.eventId)) {
      if (active.eventId === 'bed_pretend' && elapsed < total) {
        if (!updated.firedStageMid && elapsed >= total / 2) { ensureUpdated().firedStageMid = true; cue = eventCue(active.eventId, 'mid'); }
        if (!updated.firedLastMin && remaining <= 120_000 && total >= 240_000) { ensureUpdated().firedLastMin = true; cue = eventCue(active.eventId, 'lastMin'); }
      }
      if (elapsed >= total) {
        const zeroAt = next.awaitingAutoGoodnightSinceMs ?? Math.min(nowMs, active.startedAtMs + Math.max(0, total - active.priorElapsedMs));
        if (next.awaitingAutoGoodnightSinceMs !== zeroAt) {
          next = { ...next, awaitingAutoGoodnightSinceMs: zeroAt };
        }
        if (nowMs - zeroAt >= BEDTIME_AUTO_GOODNIGHT_GRACE_MS) {
          const earned = !next.isRehearsal && next.parentSkippedRequiredIds.length === 0;
          return { state: { ...next, status: 'celebrating', celebratingEventId: active.eventId, celebratingDurationMs: 4500, celebratingEndsAtMs: nowMs + 4500, selectedActivityId: active.eventId, activeEvent: null, awaitingAutoGoodnightSinceMs: null, completedViaAutoGoodnight: true, completedAtMs: nowMs, earnedBedtimeStar: earned, undoSnapshot: null }, cues: [systemCue('bed_goodnight_auto')], bedtimeStarDelta: earned };
        }
      }
    } else if (active.eventId === 'toilet') {
      if (!updated.firedEarlyMutter && elapsed >= 90_000 && elapsed < 420_000) {
        ensureUpdated().firedEarlyMutter = true;
        cue = systemCue('toilet_mutter');
      }
      if (!updated.firedLastMin && elapsed >= 480_000) {
        ensureUpdated().firedLastMin = true;
        cue = systemCue('toilet_8m_check');
      }
    } else {
      const id = active.eventId;
      const mutterAt = id === 'bed_brush' ? 60_000 : id === 'bed_footbath' ? 90_000 : id === 'bed_bath' ? Math.min(210_000, total * 0.28) : id === 'bed_bath_hair' ? Math.min(240_000, total * 0.28) : Infinity;
      const mutterCue: Record<string, SystemVoiceCueKey> = { bed_brush: 'bed_brush_mutter', bed_footbath: 'bed_footbath_mutter', bed_bath: 'bed_bath_mutter', bed_bath_hair: 'bed_bath_hair_mutter' };
      if (!updated.firedEarlyMutter && elapsed >= mutterAt && elapsed < total / 2) { ensureUpdated().firedEarlyMutter = true; cue = systemCue(mutterCue[id]); }
      if (!updated.firedStageMid && elapsed >= total / 2) { ensureUpdated().firedStageMid = true; cue = eventCue(id, 'mid'); }
      if (!updated.firedLastMin && total >= 180_000 && remaining <= 60_000 && (id === 'bed_footbath' || id === 'bed_bath' || id === 'bed_bath_hair')) { ensureUpdated().firedLastMin = true; cue = eventCue(id, 'lastMin'); }
      if (elapsed >= total && updated.overtimePromptCount < 2 && (updated.lastOvertimePromptAtMs === null || nowMs - updated.lastOvertimePromptAtMs >= 120_000)) {
        const first = updated.overtimePromptCount === 0; const u = ensureUpdated(); u.overtimePromptCount += 1; u.lastOvertimePromptAtMs = nowMs; cue = systemCue(first ? 'overtime_first' : 'overtime_second');
      }
    }
    if (updated !== active) {
      next = { ...next, activeEvent: updated };
    }
  }
  return { state: next, cues: cue ? [cue] : [] };
}

export function undoLastBedtimeCompletion(state: BedtimeSessionState, nowMs: number): BedtimeSessionState {
  const snapshot = state.undoSnapshot;
  if (!snapshot || nowMs > snapshot.expiresAtMs) return state;
  return { ...state, ...board(state, nowMs), completedRequiredIds: snapshot.previousCompletedRequiredIds, parentSkippedRequiredIds: snapshot.previousParentSkippedRequiredIds, onDemandRunCount: snapshot.previousOnDemandRunCount, pausedProgressMap: snapshot.previousPausedMap, interruptedEventId: snapshot.previousInterruptedEventId, undoSnapshot: null, celebratingEventId: null, celebratingEndsAtMs: null, completedAtMs: null, earnedBedtimeStar: false, selectedActivityId: null, completedViaAutoGoodnight: false };
}

export function parentSwitchBedtimeMode(state: BedtimeSessionState, nextModeId: BedtimeModeId, _bedtimeFlow: BedtimeFlowConfig, nowMs: number): BedtimeTransition {
  let next: BedtimeSessionState = { ...state, modeId: nextModeId };
  const active = state.activeEvent;
  if (active && !getBedtimeWashStepIds(nextModeId).includes(active.eventId)) {
    next = board({ ...next, activeEvent: null, pausedProgressMap: { ...state.pausedProgressMap, [active.eventId]: snapshotProgress(active, nowMs) } }, nowMs);
  }
  const cue: Record<BedtimeModeId, SystemVoiceCueKey> = { no_bath: 'bed_mode_nobath', bath_only: 'bed_mode_bath', bath_and_hair: 'bed_mode_washhair' };
  return { state: next, cues: [systemCue(cue[nextModeId])] };
}

export function parentAddTwoMinutesBedtime(state: BedtimeSessionState, _nowMs: number): BedtimeSessionState {
  return state.activeEvent ? { ...state, awaitingAutoGoodnightSinceMs: null, activeEvent: { ...state.activeEvent, addedManualMs: state.activeEvent.addedManualMs + 120_000 } } : state;
}

export function parentTogglePauseBedtime(state: BedtimeSessionState, nowMs: number): BedtimeSessionState {
  const active = state.activeEvent;
  if (!active) return state;
  if (active.isPausedByParent) {
    const duration = Math.max(0, nowMs - (active.pausedAtMs ?? nowMs));
    return { ...state, awaitingAutoGoodnightSinceMs: state.awaitingAutoGoodnightSinceMs === null ? null : state.awaitingAutoGoodnightSinceMs + duration, activeEvent: { ...active, startedAtMs: active.startedAtMs + duration, isPausedByParent: false, pausedAtMs: null } };
  }
  return { ...state, activeEvent: { ...active, isPausedByParent: true, pausedAtMs: nowMs } };
}

export function parentSkipBedtimeEvent(state: BedtimeSessionState, eventId: string, _bedtimeFlow: BedtimeFlowConfig, nowMs: number): BedtimeTransition {
  if (!getBedtimeWashStepIds(state.modeId).includes(eventId) || cleared(state, eventId)) return { state, cues: [] };
  const next = board({ ...state, parentSkippedRequiredIds: [...state.parentSkippedRequiredIds, eventId], activeEvent: null }, nowMs);
  return { state: next, cues: areBedtimeWashStepsCleared(state) ? [] : areBedtimeWashStepsCleared(next) ? [systemCue('bed_all_washed')] : [] };
}

export function parentRestoreBedtimeEvent(state: BedtimeSessionState, eventId: string, nowMs: number): BedtimeSessionState {
  return board({ ...state, completedRequiredIds: state.completedRequiredIds.filter((id) => id !== eventId), parentSkippedRequiredIds: state.parentSkippedRequiredIds.filter((id) => id !== eventId) }, nowMs);
}

export function parentAbortBedtimeSession(state: BedtimeSessionState): BedtimeSessionState {
  return { ...state, status: 'finished', activeEvent: null, celebratingEventId: null, celebratingEndsAtMs: null, wasAbortedByParent: true, earnedBedtimeStar: false };
}

export function cycleRehearsalBedtimeMode(state: BedtimeSessionState, bedtimeFlow: BedtimeFlowConfig, nowMs: number): BedtimeTransition {
  if (!state.isRehearsal) return { state, cues: [] };
  const modes: BedtimeModeId[] = ['no_bath', 'bath_only', 'bath_and_hair'];
  const index = modes.indexOf(state.modeId ?? 'no_bath');
  return parentSwitchBedtimeMode(state, modes[(index + 1) % modes.length], bedtimeFlow, nowMs);
}
