import { describe, expect, it } from 'vitest';
import {
  ADVENTURE_STORIES,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_SCHEDULE_OVERRIDE,
} from '../defaults';
import { getDeadlineEndMs, isSchoolDay } from '../holidayCalendar';
import {
  computeActiveCircleSnapshot,
  computeEffectiveEventDurationMs,
  computeSuggestedAlarmClock,
  validateFlowBuffer,
} from '../timeEngine';
import {
  completeEvent,
  createInitialDailySession,
  parentAbortSession,
  parentAddTwoMinutes,
  parentRestoreCompletedEvent,
  parentSkipEvent,
  recordStoryPlayed,
  resolveScreenPhase,
  returnToBoard,
  selectEventFromBoard,
  startMorningSession,
  tickSession,
  undoLastCompletion,
} from '../sessionEngine';

const map = Object.fromEntries(DEFAULT_EVENTS.map((event) => [event.id, event]));
const at = (date: string, clock: string) =>
  new Date(`${date}T${clock.length === 5 ? `${clock}:00` : clock}`).getTime();
const completeRequired = (
  state: ReturnType<typeof createInitialDailySession>,
  id: string,
  time: number
) => {
  const s = selectEventFromBoard(state, id, DEFAULT_MORNING_FLOW, map, time).state;
  return completeEvent(s, id, 'from_circle', DEFAULT_MORNING_FLOW, map, time + 1000).state;
};

describe('默认数据与时长校验', () => {
  it('默认必消事件合计 25 分钟，留下 5 分钟机动余量，且音频键名对齐离线音频包', () => {
    const result = validateFlowBuffer(DEFAULT_MORNING_FLOW, map);
    expect(result).toMatchObject({
      windowMinutes: 30,
      requiredPlannedMinutes: 25,
      requiredMinFloorMinutes: 17,
      bufferMinutes: 5,
      isValid: true,
      hasEnoughBuffer: true,
    });
    expect(ADVENTURE_STORIES).toHaveLength(20);
    expect(new Set(ADVENTURE_STORIES.map((s) => s.transcript)).size).toBe(20);
    expect(map.dress.prompts.lastMinKey).toBe('dress_last');
    expect(map.shoes.prompts.lastMinKey).toBe('shoes_last');
  });

  it('开局晚于或等于死线判无效；禁用内置事件后不计入必消总长；动态闹钟示例随开局时间同步', () => {
    expect(
      validateFlowBuffer({ ...DEFAULT_MORNING_FLOW, startClock: '08:30', deadlineClock: '08:30' }, map).isValid
    ).toBe(false);
    expect(
      validateFlowBuffer({ ...DEFAULT_MORNING_FLOW, startClock: '08:40', deadlineClock: '08:30' }, map).isValid
    ).toBe(false);

    const flowWithoutBreakfast = {
      ...DEFAULT_MORNING_FLOW,
      items: DEFAULT_MORNING_FLOW.items.map((item) =>
        item.eventId === 'breakfast' ? { ...item, enabled: false } : item
      ),
    };
    expect(validateFlowBuffer(flowWithoutBreakfast, map)).toMatchObject({
      requiredPlannedMinutes: 14,
      bufferMinutes: 16,
      isValid: true,
    });

    expect(computeSuggestedAlarmClock('08:00', 3)).toBe('07:57');
    expect(computeSuggestedAlarmClock('07:30', 3)).toBe('07:27');
    expect(computeSuggestedAlarmClock('00:01', 3)).toBe('23:58');
  });

  it('超出窗口无效，余量不足 3 分钟给出提示', () => {
    const flow = { ...DEFAULT_MORNING_FLOW, deadlineClock: '08:25' };
    expect(validateFlowBuffer(flow, map)).toMatchObject({
      bufferMinutes: 0,
      isValid: true,
      hasEnoughBuffer: false,
      warningMessage: '建议留出至少 3～5 分钟机动余量供走动与如厕使用',
    });
    expect(validateFlowBuffer({ ...flow, deadlineClock: '08:24' }, map).isValid).toBe(false);
  });

  it('如厕先消耗机动余量；余量耗尽后同比压缩且运行中保持时长', () => {
    const toilet = computeEffectiveEventDurationMs({
      targetEventId: 'toilet',
      nowMs: at('2026-04-13', '08:28'),
      dateKey: '2026-04-13',
      flow: DEFAULT_MORNING_FLOW,
      eventsMap: map,
      completedRequiredIds: [],
      parentSkippedRequiredIds: [],
    });
    expect(toilet).toMatchObject({ durationMs: 300_000, wasCompressed: false });

    const noRush = computeEffectiveEventDurationMs({
      targetEventId: 'breakfast',
      nowMs: at('2026-04-13', '08:08'),
      dateKey: '2026-04-13',
      flow: DEFAULT_MORNING_FLOW,
      eventsMap: map,
      completedRequiredIds: ['wakeup', 'dress', 'wash'],
      parentSkippedRequiredIds: [],
    });
    expect(noRush.durationMs).toBe(660_000);

    const compressed = computeEffectiveEventDurationMs({
      targetEventId: 'breakfast',
      nowMs: at('2026-04-13', '08:18'),
      dateKey: '2026-04-13',
      flow: DEFAULT_MORNING_FLOW,
      eventsMap: map,
      completedRequiredIds: ['wakeup', 'dress', 'wash'],
      parentSkippedRequiredIds: [],
    });
    expect(compressed.wasCompressed).toBe(true);
    expect(compressed.durationMs).toBeGreaterThanOrEqual(480_000);
  });

  it('如厕超时后圆环颜色仍保持温和绿，绝不变橙催促', () => {
    const active = {
      eventId: 'toilet',
      startedAtMs: 0,
      priorElapsedMs: 0,
      effectiveDurationMs: 300_000,
      wasCompressed: false,
      addedManualMs: 0,
      isPausedByParent: false,
      pausedAtMs: null,
      firedStageMid: false,
      firedLastMin: false,
      overtimePromptCount: 0,
      lastOvertimePromptAtMs: null,
    };
    const overtimeSnap = computeActiveCircleSnapshot(active, map.toilet, 600_000);
    expect(overtimeSnap.isOvertime).toBe(true);
    expect(overtimeSnap.colorState).toBe('calm_green');
  });

  it('如厕占用余量后仍在 08:30:59 内完成出门并得准时星', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    state = { ...state, completedRequiredIds: ['wakeup', 'dress', 'wash', 'breakfast'] };
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:20')).state;
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:25')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:28')).state;
    state = selectEventFromBoard(state, 'shoes', DEFAULT_MORNING_FLOW, map, at(date, '08:28')).state;
    state = completeEvent(
      state,
      'shoes',
      'from_circle',
      DEFAULT_MORNING_FLOW,
      map,
      getDeadlineEndMs(date, '08:30')
    ).state;
    expect(state.earnedOnTimeStar).toBe(true);
  });
});

describe('日程与计时', () => {
  it('节假日、补班、明天休息、假期优先级及倒置假期区间防护正确', () => {
    expect(isSchoolDay('2026-10-01', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(false);
    expect(isSchoolDay('2026-10-10', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(true);
    expect(isSchoolDay('2027-02-14', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(true);
    expect(
      isSchoolDay('2026-10-10', { ...DEFAULT_SCHEDULE_OVERRIDE, manualRestDates: ['2026-10-10'] }).isSchoolDay
    ).toBe(false);
    expect(
      isSchoolDay('2026-10-10', {
        ...DEFAULT_SCHEDULE_OVERRIDE,
        manualRestDates: ['2026-10-10'],
        manualSchoolDates: ['2026-10-10'],
      }).isSchoolDay
    ).toBe(true);
    expect(
      isSchoolDay('2026-07-06', {
        ...DEFAULT_SCHEDULE_OVERRIDE,
        vacationRange: { startDate: '2026-07-01', endDate: '2026-08-31' },
      }).isSchoolDay
    ).toBe(false);
    // Inverted vacation range must not silently break weekday calculation
    expect(
      isSchoolDay('2026-07-06', {
        ...DEFAULT_SCHEDULE_OVERRIDE,
        vacationRange: { startDate: '2026-08-31', endDate: '2026-07-01' },
      }).isSchoolDay
    ).toBe(true);
  });

  it('活动圈按真实时间戳恢复进度，暂停期间不增加', () => {
    const active = {
      eventId: 'breakfast',
      startedAtMs: 1000,
      priorElapsedMs: 20_000,
      effectiveDurationMs: 660_000,
      wasCompressed: false,
      addedManualMs: 0,
      isPausedByParent: true,
      pausedAtMs: 31_000,
      firedStageMid: false,
      firedLastMin: false,
      overtimePromptCount: 0,
      lastOvertimePromptAtMs: null,
    };
    const snapshot = computeActiveCircleSnapshot(active, map.breakfast, 500_000);
    expect(snapshot.elapsedMs).toBe(50_000);
    expect(snapshot.stageIndex).toBe(0);
  });
});

describe('早晨状态机', () => {
  it('起床开局；应急加时 +2 分钟切去如厕或返回看板后再回来均完整保留，且回来只播轻提示音不重播开场语', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:02')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:04')).state;
    state = completeRequired(state, 'dress', at(date, '08:04'));
    state = completeRequired(state, 'wash', at(date, '08:09'));
    state = selectEventFromBoard(state, 'breakfast', DEFAULT_MORNING_FLOW, map, at(date, '08:13')).state;
    state = parentAddTwoMinutes(state, at(date, '08:14'));
    expect(state.activeEvent?.addedManualMs).toBe(120_000);
    const locked = state.activeEvent!.effectiveDurationMs;

    // Switch to toilet -> breakfast pauses with both elapsed and +2m preserved
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:18')).state;
    expect(state.pausedProgressMap.breakfast.accumulatedElapsedMs).toBe(300_000);
    expect(state.pausedProgressMap.breakfast.addedManualMs).toBe(120_000);

    // Finish toilet -> auto-resumes breakfast with +2m preserved AND only resume_chime (no repeated start speech!)
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:23')).state;
    const resumed = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:26'));
    expect(resumed.state.activeEvent?.eventId).toBe('breakfast');
    expect(resumed.state.activeEvent?.priorElapsedMs).toBe(300_000);
    expect(resumed.state.activeEvent?.effectiveDurationMs).toBe(locked);
    expect(resumed.state.activeEvent?.addedManualMs).toBe(120_000);
    expect(resumed.cues).toContainEqual({
      kind: 'system_cue',
      cueKey: 'resume_chime',
      prependNickname: false,
    });
    expect(resumed.cues.some((c) => c.kind === 'event_prompt' && c.slot === 'start')).toBe(false);

    // Return to board ("换别的做") also preserves elapsed & +2m
    const backState = returnToBoard(resumed.state, at(date, '08:27'));
    expect(backState.status).toBe('board');
    expect(backState.pausedProgressMap.breakfast.accumulatedElapsedMs).toBe(360_000);
    expect(backState.pausedProgressMap.breakfast.addedManualMs).toBe(120_000);
  });

  it('看板快消可以 5 秒内撤回，20 秒提醒不自动开下一项且报时照常；未开局或已结束不误报时', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    // Idle session must NOT fire 10m deadline chime
    expect(tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:20')).cues).toHaveLength(0);

    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:01')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:03')).state;
    state = completeEvent(state, 'dress', 'quick_swipe', DEFAULT_MORNING_FLOW, map, at(date, '08:03')).state;
    expect(undoLastCompletion(state, at(date, '08:03') + 4999).completedRequiredIds).not.toContain('dress');
    state = undoLastCompletion(state, at(date, '08:03') + 4999);
    state = { ...state, status: 'board', boardEnteredAtMs: at(date, '08:19') };
    const first = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:19:20'));
    expect(first.cues.some((c) => c.kind === 'system_cue' && c.cueKey === 'board_idle_ask')).toBe(true);
    expect(first.state.status).toBe('board');
    const deadline = tickSession(
      { ...first.state, boardIdlePromptCount: 2 },
      DEFAULT_MORNING_FLOW,
      map,
      at(date, '08:20')
    );
    expect(deadline.cues.some((c) => c.kind === 'system_cue' && c.cueKey === 'deadline_10m')).toBe(true);
  });

  it('彩排准点解锁故事预览但不发真星；提前结束标记 wasAbortedByParent 且 0 星；跳过项可由家长恢复', () => {
    const date = '2026-04-13';
    const finish = (time: number, skipped = false, rehearsal = false) => {
      let s = createInitialDailySession(date, rehearsal);
      s = {
        ...s,
        completedRequiredIds: ['wakeup', 'dress', 'wash', 'breakfast'],
        parentSkippedRequiredIds: skipped ? ['wash'] : [],
      };
      return completeEvent(s, 'shoes', 'quick_swipe', DEFAULT_MORNING_FLOW, map, time);
    };
    const ontime = finish(getDeadlineEndMs(date, '08:30')).state;
    expect(ontime.earnedCompletionStar).toBe(true);
    expect(ontime.earnedOnTimeStar).toBe(true);
    expect(ontime.storyUnlocked).toBe(true);
    expect(finish(at(date, '08:31')).state.earnedOnTimeStar).toBe(false);
    expect(finish(at(date, '08:30'), true).state.earnedCompletionStar).toBe(true);
    expect(finish(at(date, '08:30'), true).state.earnedOnTimeStar).toBe(false);

    // Rehearsal on-time: unlocks story preview & lands in daytime_dormant even at 23:00, awards ZERO real stars
    const rehearsalRes = finish(at(date, '08:15'), false, true);
    expect(rehearsalRes.cues.some((c) => c.kind === 'system_cue' && c.cueKey === 'depart_ontime')).toBe(true);
    expect(rehearsalRes.state.earnedCompletionStar).toBe(false);
    expect(rehearsalRes.state.earnedOnTimeStar).toBe(false);
    expect(rehearsalRes.state.rehearsalOnTime).toBe(true);
    expect(rehearsalRes.state.storyUnlocked).toBe(true);
    const rehearsalFinished = tickSession(rehearsalRes.state, DEFAULT_MORNING_FLOW, map, at(date, '08:16')).state;
    expect(rehearsalFinished.status).toBe('finished');
    expect(
      resolveScreenPhase(new Date('2026-04-13T23:00:00'), rehearsalFinished, DEFAULT_MORNING_FLOW, DEFAULT_SCHEDULE_OVERRIDE)
    ).toBe('daytime_dormant');

    // Parent abort: clearly flagged & 0 stars
    const aborted = parentAbortSession(createInitialDailySession(date));
    expect(aborted.status).toBe('finished');
    expect(aborted.wasAbortedByParent).toBe(true);
    expect(aborted.earnedCompletionStar).toBe(false);
    expect(aborted.storyUnlocked).toBe(false);

    // Parent skip can be restored cleanly
    let skipState = createInitialDailySession(date);
    skipState = parentSkipEvent(skipState, 'breakfast', DEFAULT_MORNING_FLOW, at(date, '08:10'));
    expect(skipState.parentSkippedRequiredIds).toContain('breakfast');
    const restored = parentRestoreCompletedEvent(skipState, 'breakfast', at(date, '08:11'));
    expect(restored.parentSkippedRequiredIds).not.toContain('breakfast');

    expect(parentSkipEvent(ontime, 'non_existent_id', DEFAULT_MORNING_FLOW, at(date, '08:10'))).toEqual(ontime);

    let story: ReturnType<typeof createInitialDailySession> = { ...ontime, status: 'finished', storyPlayCount: 0 };
    story = recordStoryPlayed(story);
    story = recordStoryPlayed(story);
    story = recordStoryPlayed(story);
    expect(story.storyPlayCount).toBe(2);
  });
});
