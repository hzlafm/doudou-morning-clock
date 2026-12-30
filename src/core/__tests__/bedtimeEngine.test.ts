import { describe, expect, it } from 'vitest';
import { DEFAULT_BEDTIME_FLOW, DEFAULT_SCHEDULE_OVERRIDE } from '../defaults';
import type { BedtimeModeId, DailySessionState, DinnerSessionState } from '../types';
import {
  areBedtimeWashStepsCleared, canStartBedtimeNow, completeBedtimeEvent, computeBedtimeActivityDurationMs,
  createInitialBedtimeSession, getBedtimeWashStepIds, isBedtimeBunnyUndressed, isBedtimeStepUnlocked,
  parentSkipBedtimeEvent, parentSwitchBedtimeMode, selectBedtimeEvent, shouldBunnyBeAwakeForBedtime,
  startBedtimeSession, tickBedtimeSession, undoLastBedtimeCompletion,
} from '../bedtimeEngine';

const flow = { ...DEFAULT_BEDTIME_FLOW };
const schedule = { ...DEFAULT_SCHEDULE_OVERRIDE };
const at = (clock: string) => new Date(`2026-06-15T${clock}:00`);
const morning = { dateKey: '2026-06-15', isRehearsal: false, status: 'idle' } as DailySessionState;
const dinner = { dateKey: '2026-06-15', isRehearsal: false, status: 'idle' } as DinnerSessionState;
function started(mode: BedtimeModeId = 'no_bath') {
  return startBedtimeSession(createInitialBedtimeSession('2026-06-15'), mode, flow, at('20:00').getTime()).state;
}
function finishWash(mode: BedtimeModeId, sequence = getBedtimeWashStepIds(mode)) {
  let state = started(mode);
  for (const id of sequence) state = completeBedtimeEvent(selectBedtimeEvent(state, id, flow, at('20:00').getTime()).state, id, 'from_circle', flow, at('20:01').getTime()).state;
  return state;
}

describe('bedtimeEngine', () => {
  it('opens all three modes with the matching cue and exposes unordered required steps', () => {
    for (const [mode, cue] of [['no_bath', 'bed_mode_nobath'], ['bath_only', 'bed_mode_bath'], ['bath_and_hair', 'bed_mode_washhair']] as const) {
      const result = startBedtimeSession(createInitialBedtimeSession('2026-06-15'), mode, flow, 1);
      expect(result.state.modeId).toBe(mode);
      expect(result.cues).toEqual([{ kind: 'system_cue', cueKey: cue }]);
      for (const id of getBedtimeWashStepIds(mode)) expect(isBedtimeStepUnlocked(result.state, id)).toBe(true);
    }
  });

  it('quick completes unordered wash steps and gives one all-washed cue on the last step', () => {
    let state = started();
    expect(isBedtimeStepUnlocked(state, 'bed_footbath')).toBe(true);
    const order = ['bed_lotion', 'bed_wash_bum', 'bed_brush', 'bed_footbath'];
    for (const id of order.slice(0, -1)) {
      const result = completeBedtimeEvent(state, id, 'quick_swipe', flow, 10);
      expect(result.cues).toEqual([{ kind: 'system_cue', cueKey: 'bed_quick_done' }]);
      state = result.state;
    }
    const last = completeBedtimeEvent(state, order.at(-1)!, 'quick_swipe', flow, 20);
    expect(last.cues).toEqual([{ kind: 'system_cue', cueKey: 'bed_all_washed' }]);
    expect(last.state.celebratingDurationMs).toBe(2400);
    expect(areBedtimeWashStepsCleared(last.state)).toBe(true);
  });

  it('preserves shared progress when switching modes and freezes a task for toilet', () => {
    let state = started('bath_and_hair');
    state = { ...state, completedRequiredIds: ['bed_brush'] };
    const switched = parentSwitchBedtimeMode(state, 'bath_only', flow, 100).state;
    expect(switched.completedRequiredIds).toContain('bed_brush');
    state = selectBedtimeEvent(switched, 'bed_bath', flow, 1000).state;
    const toilet = selectBedtimeEvent(state, 'toilet', flow, 4000);
    expect(toilet.cues).toEqual([{ kind: 'system_cue', cueKey: 'action_switch_toilet' }]);
    expect(toilet.state.pausedProgressMap.bed_bath.accumulatedElapsedMs).toBe(3000);
    const done = completeBedtimeEvent(toilet.state, 'toilet', 'from_circle', flow, 5000);
    const resumed = tickBedtimeSession(done.state, flow, done.state.celebratingEndsAtMs!);
    expect(resumed.state.activeEvent?.eventId).toBe('bed_bath');
    expect(resumed.state.activeEvent?.priorElapsedMs).toBe(3000);
    expect(resumed.cues).toEqual([{ kind: 'system_cue', cueKey: 'action_resume' }]);
  });

  it('shortens late activities to the six minute floor and uses one merged start cue', () => {
    const now = at('21:28').getTime();
    expect(computeBedtimeActivityDurationMs({ nowMs: now, dateKey: '2026-06-15', bedtimeFlow: flow })).toEqual({ durationMs: 360_000, wasShortened: true });
    const state = finishWash('no_bath');
    const result = selectBedtimeEvent(state, 'bed_story', flow, now);
    expect(result.cues).toEqual([{ kind: 'system_cue', cueKey: 'bed_story_start_short' }]);
    expect(result.state.activeEvent?.effectiveDurationMs).toBe(360_000);
  });

  it('keeps story silent and gives pretend half and two minute prompts without overtime', () => {
    const ready = finishWash('no_bath');
    let story = selectBedtimeEvent(ready, 'bed_story', flow, 0).state;
    story = { ...story, activeEvent: { ...story.activeEvent!, effectiveDurationMs: 600_000 } };
    expect(tickBedtimeSession(story, flow, 400_000).cues).toEqual([]);
    let pretend = selectBedtimeEvent(ready, 'bed_pretend', flow, 0).state;
    pretend = { ...pretend, activeEvent: { ...pretend.activeEvent!, effectiveDurationMs: 600_000 } };
    expect(tickBedtimeSession(pretend, flow, 300_000).cues).toEqual([{ kind: 'event_prompt', eventId: 'bed_pretend', slot: 'mid' }]);
    const last = tickBedtimeSession({ ...pretend, activeEvent: { ...pretend.activeEvent!, firedStageMid: true } }, flow, 480_000);
    expect(last.cues).toEqual([{ kind: 'event_prompt', eventId: 'bed_pretend', slot: 'lastMin' }]);
    const overtime = tickBedtimeSession({ ...pretend, activeEvent: { ...pretend.activeEvent!, effectiveDurationMs: 600_000 } }, flow, 900_000);
    expect(overtime.cues.some((cue) => cue.kind === 'system_cue' && cue.cueKey.startsWith('overtime'))).toBe(false);
  });

  it('settles one-tap goodnight for a star and supports five second undo', () => {
    const ready = finishWash('no_bath');
    const result = completeBedtimeEvent(ready, 'bed_story', 'quick_swipe', flow, 1000);
    expect(result.cues).toEqual([{ kind: 'system_cue', cueKey: 'bed_goodnight_star' }]);
    expect(result.bedtimeStarDelta).toBe(true);
    expect(result.state.status).toBe('celebrating');
    expect(undoLastBedtimeCompletion(result.state, 5999)).toMatchObject({ status: 'board', completedAtMs: null, earnedBedtimeStar: false, selectedActivityId: null });
  });

  it('auto goodnights after three minutes at zero, and parent skips prevent a star', () => {
    const ready = finishWash('no_bath');
    let story = selectBedtimeEvent(ready, 'bed_story', flow, 1000).state;
    story = { ...story, activeEvent: { ...story.activeEvent!, effectiveDurationMs: 60_000 } };
    const auto = tickBedtimeSession(story, flow, 241_000);
    expect(auto.cues).toEqual([{ kind: 'system_cue', cueKey: 'bed_goodnight_auto' }]);
    expect(auto.bedtimeStarDelta).toBe(true);
    let skipped = started();
    for (const id of getBedtimeWashStepIds('no_bath').slice(1)) skipped = parentSkipBedtimeEvent(skipped, id, flow, 1).state;
    skipped = parentSkipBedtimeEvent(skipped, 'bed_brush', flow, 2).state;
    const noStar = completeBedtimeEvent(skipped, 'bed_story', 'quick_swipe', flow, 3);
    expect(noStar.bedtimeStarDelta).toBe(false);
  });

  it('tracks the bedtime wake window and clothing state', () => {
    const idle = createInitialBedtimeSession('2026-06-15');
    expect(shouldBunnyBeAwakeForBedtime({ now: at('20:00'), bedtimeSession: idle, bedtimeFlow: flow, schedule })).toBe(true);
    expect(shouldBunnyBeAwakeForBedtime({ now: at('21:30'), bedtimeSession: idle, bedtimeFlow: flow, schedule })).toBe(false);
    expect(canStartBedtimeNow({ now: at('20:00'), morningSession: morning, dinnerSession: dinner, bedtimeSession: idle, bedtimeFlow: flow, schedule })).toBe(true);
    const completed = completeBedtimeEvent(finishWash('no_bath'), 'bed_story', 'quick_swipe', flow, 5).state;
    expect(shouldBunnyBeAwakeForBedtime({ now: at('20:00'), bedtimeSession: completed, bedtimeFlow: flow, schedule })).toBe(false);
    expect(isBedtimeBunnyUndressed({ ...started(), activeEvent: { ...selectBedtimeEvent(started(), 'bed_footbath', flow, 0).state.activeEvent! } })).toBe(false);
    expect(isBedtimeBunnyUndressed(selectBedtimeEvent(started('bath_only'), 'bed_bath', flow, 0).state)).toBe(true);
  });

  it('keeps toilet gentle-no-rush without overtime cues and counts on-demand runs', () => {
    const base = started('bath_only');
    const toiletState = selectBedtimeEvent(base, 'toilet', flow, 0).state;
    expect(tickBedtimeSession(toiletState, flow, 95_000).cues).toEqual([
      { kind: 'system_cue', cueKey: 'toilet_mutter' },
    ]);
    const check8m = tickBedtimeSession(
      { ...toiletState, activeEvent: { ...toiletState.activeEvent!, firedEarlyMutter: true } },
      flow,
      480_000
    );
    expect(check8m.cues).toEqual([{ kind: 'system_cue', cueKey: 'toilet_8m_check' }]);
    expect(
      tickBedtimeSession(check8m.state, flow, 600_000).cues.some(
        (c) => c.kind === 'system_cue' && c.cueKey.startsWith('overtime')
      )
    ).toBe(false);

    const doneToilet = completeBedtimeEvent(check8m.state, 'toilet', 'from_circle', flow, 605_000);
    expect(doneToilet.state.onDemandRunCount.toilet).toBe(1);

    // Wash-step celebration still keeps bunny awake; only goodnight celebration puts bunny to sleep
    const brushCelebrating = completeBedtimeEvent(base, 'bed_brush', 'quick_swipe', flow, 1000).state;
    expect(shouldBunnyBeAwakeForBedtime({ now: at('20:10'), bedtimeSession: brushCelebrating, bedtimeFlow: flow, schedule })).toBe(true);
  });
});
