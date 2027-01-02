import { describe, expect, it } from 'vitest';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  DEFAULT_BEDTIME_FLOW,
  DEFAULT_CHILD_NICKNAME,
  DEFAULT_DINNER_FLOW,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_VOICE_PACK_ID,
  DEFAULT_WISHES,
  DINNER_VARIANTS,
  GARDEN_GUESTS,
  OUTFIT_VARIANTS,
  resolveEventStageCaption,
  VOICE_PACKS,
  WAKEUP_MUSIC_TRACK,
} from '../defaults';
import {
  adjustStarLedger,
  normalizeBedtimeFlow,
  normalizeEvents,
  normalizeDinnerFlow,
  normalizeProfile,
  normalizeWishes,
  validateAndNormalizeBundle,
} from '../bundleValidation';
import {
  createInitialBedtimeSession,
  selectBedtimeEvent,
  startBedtimeSession,
  tickBedtimeSession,
} from '../bedtimeEngine';
import {
  buildDinnerEventsMap,
  canStartDinnerNow,
  completeDinnerEvent,
  createInitialDinnerSession,
  cycleRehearsalDinnerVariant,
  isDinnerStepUnlocked,
  parentAbortDinnerSession,
  parentSkipDinnerEvent,
  pickDailyDinnerVariantForDate,
  selectDinnerEvent,
  startDinnerSession,
  tickDinnerSession,
  undoLastDinnerCompletion,
} from '../dinnerEngine';
import {
  applyDateOverride,
  getDeadlineEndMs,
  getSmartDateToggleInfo,
  isSchoolDay,
} from '../holidayCalendar';
import {
  computeActiveCircleSnapshot,
  computeAutoMinFloorMin,
  computeEffectiveEventDurationMs,
  computeSuggestedAlarmClock,
  validateFlowBuffer,
} from '../timeEngine';
import {
  completeEvent,
  createInitialDailySession,
  cycleRehearsalGuest,
  cycleRehearsalVariants,
  getUnlockedGardenGuests,
  markRewardPlayCompleted,
  parentAbortSession,
  parentAddTwoMinutes,
  parentRestoreCompletedEvent,
  parentSkipEvent,
  pickDailyVariantsForDate,
  reconcileSessionWithFlow,
  reconcileSessionWithSchedule,
  recordStoryPlayed,
  resolveDailyGardenGuest,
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
  it('默认必消事件合计 25 分钟、留出 5 分钟机动余量，默认小名为柚柚，且自动保底推导准确', () => {
    const result = validateFlowBuffer(DEFAULT_MORNING_FLOW, map);
    expect(result).toMatchObject({
      windowMinutes: 30,
      requiredPlannedMinutes: 25,
      requiredMinFloorMinutes: 17,
      bufferMinutes: 5,
      isValid: true,
      hasEnoughBuffer: true,
    });
    expect(DEFAULT_PROFILE.childNickname).toBe(DEFAULT_CHILD_NICKNAME);
    expect(DEFAULT_CHILD_NICKNAME).toBe('柚柚');
    expect(DEFAULT_MORNING_FLOW.wakeupMusicEnabled).toBe(true);
    expect(WAKEUP_MUSIC_TRACK.fileName).toBe('kindergarten_wakeup.mp3');
    expect(ADVENTURE_STORIES).toHaveLength(20);
    expect(new Set(ADVENTURE_STORIES.map((s) => s.transcript)).size).toBe(20);
    expect(map.dress.prompts.hasLastMinCue).toBe(true);
    expect(map.shoes.prompts.hasLastMinCue).toBe(true);

    // Auto minFloor derivation matches built-in ratios cleanly
    expect(computeAutoMinFloorMin(2)).toBe(1);
    expect(computeAutoMinFloorMin(3)).toBe(2);
    expect(computeAutoMinFloorMin(4)).toBe(3);
    expect(computeAutoMinFloorMin(5)).toBe(3);
    expect(computeAutoMinFloorMin(11)).toBe(8);
  });

  it('开局晚于或等于死线判无效；隐藏内置事件后不计入必消总长；动态闹钟示例随开局时间同步', () => {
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
      warningMessage: '建议至少留出 3～5 分钟机动时间供走动和上厕所',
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

  it('如厕占用余量后仍在 08:30:59 内完成出门：早起固定得 1 颗星并解锁准点校车与故事', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    state = { ...state, completedRequiredIds: ['wakeup', 'dress', 'wash', 'breakfast'] };
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:20')).state;
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:25')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:28')).state;
    state = selectEventFromBoard(state, 'shoes', DEFAULT_MORNING_FLOW, map, at(date, '08:28')).state;
    const depart = completeEvent(
      state,
      'shoes',
      'from_circle',
      DEFAULT_MORNING_FLOW,
      map,
      getDeadlineEndMs(date, '08:30')
    );
    expect(depart.state.earnedCompletionStar).toBe(true);
    expect(depart.state.earnedOnTimeStar).toBe(true);
    expect(depart.ledgerDelta?.starsGained).toBe(1);
    expect(depart.state.celebratingDurationMs).toBe(7000);
  });
});

describe('日程与智能切换', () => {
  it('节假日、补班、手动覆盖、假期优先级及智能单日切换逻辑一致准确', () => {
    expect(isSchoolDay('2026-10-01', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(false);
    expect(isSchoolDay('2026-10-10', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(true);
    expect(isSchoolDay('2027-02-14', DEFAULT_SCHEDULE_OVERRIDE).isSchoolDay).toBe(true);

    // Workday -> toggle to rest -> toggle back to clear
    const monday = '2026-04-13';
    const info1 = getSmartDateToggleInfo(monday, '今天', DEFAULT_SCHEDULE_OVERRIDE);
    expect(info1.effectiveIsSchoolDay).toBe(true);
    expect(info1.nextMode).toBe('rest');
    expect(info1.actionLabel).toBe('今天休息一天');

    const schedRest = applyDateOverride(DEFAULT_SCHEDULE_OVERRIDE, monday, info1.nextMode);
    const info2 = getSmartDateToggleInfo(monday, '今天', schedRest);
    expect(info2.effectiveIsSchoolDay).toBe(false);
    expect(info2.nextMode).toBe('clear');
    expect(info2.actionLabel).toBe('恢复今天上学');

    // Weekend -> toggle to school -> toggle back to clear
    const saturday = '2026-04-18';
    const w1 = getSmartDateToggleInfo(saturday, '明天', DEFAULT_SCHEDULE_OVERRIDE);
    expect(w1.effectiveIsSchoolDay).toBe(false);
    expect(w1.nextMode).toBe('school');
    expect(w1.actionLabel).toBe('设明天为临时上学日');

    const schedSchool = applyDateOverride(DEFAULT_SCHEDULE_OVERRIDE, saturday, w1.nextMode);
    const w2 = getSmartDateToggleInfo(saturday, '明天', schedSchool);
    expect(w2.effectiveIsSchoolDay).toBe(true);
    expect(w2.nextMode).toBe('clear');
    expect(w2.actionLabel).toBe('取消明天临时上学');

    // Vacation range + inverted guard
    expect(
      isSchoolDay('2026-07-06', {
        ...DEFAULT_SCHEDULE_OVERRIDE,
        vacationRange: { startDate: '2026-07-01', endDate: '2026-08-31' },
      }).isSchoolDay
    ).toBe(false);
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
  it('起床开局；应急加时 +2 分钟切去如厕或返回看板后再回来均完整保留，且回来只播继续提示不重播开场语', () => {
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

    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:18')).state;
    expect(state.pausedProgressMap.breakfast.accumulatedElapsedMs).toBe(300_000);
    expect(state.pausedProgressMap.breakfast.addedManualMs).toBe(120_000);

    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:19')).state;
    const resumed = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:19:10'));
    expect(resumed.state.activeEvent?.eventId).toBe('breakfast');
    expect(resumed.state.activeEvent?.priorElapsedMs).toBe(300_000);
    expect(resumed.state.activeEvent?.effectiveDurationMs).toBe(locked);
    expect(resumed.state.activeEvent?.addedManualMs).toBe(120_000);
    expect(resumed.cues).toContainEqual({
      kind: 'system_cue',
      cueKey: 'action_resume',
    });
    expect(resumed.cues.some((c) => c.kind === 'event_prompt' && c.slot === 'start')).toBe(false);

    const backState = returnToBoard(resumed.state, at(date, '08:20:10'));
    expect(backState.status).toBe('board');
    expect(backState.pausedProgressMap.breakfast.accumulatedElapsedMs).toBe(360_000);
    expect(backState.pausedProgressMap.breakfast.addedManualMs).toBe(120_000);
  });

  it('看板快消可以 5 秒内撤回，25/55/95秒三阶陪伴不自动开下一项且报时照常；未开局不误报时', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    expect(tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:20')).cues).toHaveLength(0);

    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:01')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:03')).state;
    state = completeEvent(state, 'dress', 'quick_swipe', DEFAULT_MORNING_FLOW, map, at(date, '08:03')).state;
    expect(undoLastCompletion(state, at(date, '08:03') + 4999).completedRequiredIds).not.toContain('dress');
    state = undoLastCompletion(state, at(date, '08:03') + 4999);
    state = { ...state, status: 'board', boardEnteredAtMs: at(date, '08:19') };
    const first = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:19:25'));
    expect(first.cues.some((c) => c.kind === 'system_cue' && c.cueKey === 'board_mutter')).toBe(true);
    expect(first.state.status).toBe('board');
    const second = tickSession(first.state, DEFAULT_MORNING_FLOW, map, at(date, '08:19:55'));
    expect(second.cues.some((c) => c.kind === 'system_cue' && c.cueKey === 'board_idle_ask')).toBe(true);
    const deadline = tickSession(
      { ...second.state, boardIdlePromptCount: 3 },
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
    const ontimeRes = finish(getDeadlineEndMs(date, '08:30'));
    const ontime = ontimeRes.state;
    expect(ontime.earnedCompletionStar).toBe(true);
    expect(ontime.earnedOnTimeStar).toBe(true);
    expect(ontime.storyUnlocked).toBe(true);
    expect(ontimeRes.ledgerDelta?.starsGained).toBe(1);

    const lateRes = finish(at(date, '08:31'));
    expect(lateRes.state.earnedCompletionStar).toBe(true);
    expect(lateRes.state.earnedOnTimeStar).toBe(false);
    expect(lateRes.ledgerDelta?.starsGained).toBe(1);

    const skippedRes = finish(at(date, '08:30'), true);
    expect(skippedRes.state.earnedCompletionStar).toBe(true);
    expect(skippedRes.state.earnedOnTimeStar).toBe(false);
    expect(skippedRes.ledgerDelta?.starsGained).toBe(1);

    const rehearsalRes = finish(at(date, '08:15'), false, true);
    expect(rehearsalRes.cues).toHaveLength(1);
    expect(rehearsalRes.cues[0]).toEqual({
      kind: 'system_cue',
      cueKey: 'depart_ontime',
    });
    expect(rehearsalRes.state.earnedCompletionStar).toBe(false);
    expect(rehearsalRes.state.earnedOnTimeStar).toBe(false);
    expect(rehearsalRes.ledgerDelta?.starsGained).toBe(0);
    expect(rehearsalRes.state.rehearsalOnTime).toBe(true);
    expect(rehearsalRes.state.storyUnlocked).toBe(true);
    const rehearsalFinished = tickSession(rehearsalRes.state, DEFAULT_MORNING_FLOW, map, at(date, '08:16')).state;
    expect(rehearsalFinished.status).toBe('finished');
    expect(
      resolveScreenPhase(new Date('2026-04-13T23:00:00'), rehearsalFinished, DEFAULT_MORNING_FLOW, DEFAULT_SCHEDULE_OVERRIDE)
    ).toBe('daytime_dormant');

    const aborted = parentAbortSession(createInitialDailySession(date));
    expect(aborted.status).toBe('finished');
    expect(aborted.wasAbortedByParent).toBe(true);
    expect(aborted.earnedCompletionStar).toBe(false);
    expect(aborted.storyUnlocked).toBe(false);

    let skipState = createInitialDailySession(date);
    skipState = parentSkipEvent(skipState, 'breakfast', DEFAULT_MORNING_FLOW, at(date, '08:10'));
    expect(skipState.parentSkippedRequiredIds).toContain('breakfast');
    const restored = parentRestoreCompletedEvent(skipState, 'breakfast', at(date, '08:11'));
    expect(restored.parentSkippedRequiredIds).not.toContain('breakfast');

    let story: ReturnType<typeof createInitialDailySession> = { ...ontime, status: 'finished', storyPlayCount: 0 };
    story = recordStoryPlayed(story);
    story = recordStoryPlayed(story);
    story = recordStoryPlayed(story);
    expect(story.storyPlayCount).toBe(2);
  });

  it('运行中隐藏任务时自动退回看板并清理暂停记录', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date, true);
    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:01')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:02')).state;

    const builtInState = selectEventFromBoard(state, 'dress', DEFAULT_MORNING_FLOW, map, at(date, '08:05')).state;
    const flowHiddenDress = {
      ...DEFAULT_MORNING_FLOW,
      items: DEFAULT_MORNING_FLOW.items.map((it) =>
        it.eventId === 'dress' ? { ...it, enabled: false } : it
      ),
    };
    const afterHide = reconcileSessionWithFlow(builtInState, flowHiddenDress, map, at(date, '08:06'));
    expect(afterHide.status).toBe('board');
    expect(afterHide.activeEvent).toBeNull();
    expect(afterHide.pausedProgressMap.dress).toBeUndefined();

    let interrupted = selectEventFromBoard(state, 'dress', DEFAULT_MORNING_FLOW, map, at(date, '08:05')).state;
    interrupted = selectEventFromBoard(interrupted, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:06')).state;
    interrupted = reconcileSessionWithFlow(interrupted, flowHiddenDress, map, at(date, '08:07'));
    expect(interrupted.interruptedEventId).toBeNull();
    interrupted = completeEvent(interrupted, 'toilet', 'from_circle', flowHiddenDress, map, at(date, '08:08')).state;
    const postToilet = tickSession(interrupted, flowHiddenDress, map, at(date, '08:09')).state;
    expect(postToilet.status).toBe('board');
    expect(postToilet.activeEvent).toBeNull();
  });

  it('早上已开局后在后台设为今日休息，立即结束当前真实流程并切到今日休息屏', () => {
    const date = '2026-04-13';
    let realState = createInitialDailySession(date, false);
    realState = startMorningSession(realState, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    expect(
      resolveScreenPhase(new Date('2026-04-13T08:02:00'), realState, DEFAULT_MORNING_FLOW, DEFAULT_SCHEDULE_OVERRIDE)
    ).toBe('morning_active');

    const restTodaySchedule = {
      ...DEFAULT_SCHEDULE_OVERRIDE,
      manualRestDates: [date],
    };
    expect(
      resolveScreenPhase(new Date('2026-04-13T08:02:00'), realState, DEFAULT_MORNING_FLOW, restTodaySchedule)
    ).toBe('evening_or_rest_dormant');

    const reconciled = reconcileSessionWithSchedule(realState, restTodaySchedule);
    expect(reconciled.status).toBe('idle');
    expect(reconciled.activeEvent).toBeNull();
    expect(reconciled.assignedStoryIndex).toBe(realState.assignedStoryIndex);

    let rehearsal = createInitialDailySession(date, true);
    rehearsal = startMorningSession(rehearsal, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    expect(reconcileSessionWithSchedule(rehearsal, restTodaySchedule)).toBe(rehearsal);
  });

  it('上厕所中途点换别的做后，再完成上厕所不会乱跳回之前挂起的任务', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:01')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:02')).state;

    state = selectEventFromBoard(state, 'dress', DEFAULT_MORNING_FLOW, map, at(date, '08:03')).state;
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:04')).state;
    expect(state.interruptedEventId).toBe('dress');

    state = returnToBoard(state, at(date, '08:05'));
    expect(state.interruptedEventId).toBeNull();

    state = selectEventFromBoard(state, 'wash', DEFAULT_MORNING_FLOW, map, at(date, '08:06')).state;
    state = returnToBoard(state, at(date, '08:07'));
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:08')).state;
    expect(state.interruptedEventId).toBeNull();

    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:09')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:10')).state;
    expect(state.status).toBe('board');
    expect(state.activeEvent).toBeNull();

    state = selectEventFromBoard(state, 'wash', DEFAULT_MORNING_FLOW, map, at(date, '08:11')).state;
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:12')).state;
    expect(state.interruptedEventId).toBe('wash');
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:13')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:14')).state;
    expect(state.status).toBe('running_event');
    expect(state.activeEvent?.eventId).toBe('wash');
  });
});

describe('账本调整、防呆校验与每日随机互动', () => {
  it('手动 +1 再 -1 星星时，可用星星和累计星星同步退回且不破坏已兑换差额', () => {
    const plus = adjustStarLedger(DEFAULT_STAR_LEDGER, 1);
    expect(plus.actualDelta).toBe(1);
    expect(plus.ledger.availableStars).toBe(1);
    expect(plus.ledger.totalEarnedStars).toBe(1);

    const minus = adjustStarLedger(plus.ledger, -1);
    expect(minus.actualDelta).toBe(-1);
    expect(minus.ledger.availableStars).toBe(0);
    expect(minus.ledger.totalEarnedStars).toBe(0);
    expect(adjustStarLedger(minus.ledger, -1).actualDelta).toBe(0);

    const withRedeemed = { ...DEFAULT_STAR_LEDGER, availableStars: 4, totalEarnedStars: 10 };
    const up = adjustStarLedger(withRedeemed, 1).ledger;
    expect(up).toMatchObject({ availableStars: 5, totalEarnedStars: 11 });
    const down = adjustStarLedger(up, -1).ledger;
    expect(down).toMatchObject({ availableStars: 4, totalEarnedStars: 10 });
  });

  it('基础边界校验能兜底空白愿望、非法音色和损坏档案，且只保留内置 6 项早起任务', () => {
    expect(VOICE_PACKS).toHaveLength(4);
    expect(normalizeProfile({}).childNickname).toBe('柚柚');
    expect(normalizeProfile({}).voicePackId).toBe(DEFAULT_VOICE_PACK_ID);
    expect(normalizeProfile({ voicePackId: 'unknown' as never }).voicePackId).toBe(DEFAULT_VOICE_PACK_ID);

    expect(normalizeWishes([{ id: 'x', title: '   ', targetStars: 0, redeemedCount: -2 }])[0]).toEqual({
      id: 'x',
      title: '周末小愿望',
      targetStars: 6,
      redeemedCount: 0,
    });

    const normalized = normalizeEvents(
      DEFAULT_EVENTS.map((ev) => (ev.id === 'breakfast' ? { ...ev, plannedMin: 15 } : ev))
    );
    expect(normalized).toHaveLength(6);
    expect(normalized.find((e) => e.id === 'breakfast')?.minFloorMin).toBe(computeAutoMinFloorMin(15));

    const validBundle = validateAndNormalizeBundle({
      profile: { ...DEFAULT_PROFILE, voicePackId: 'longjielidou' },
      events: DEFAULT_EVENTS,
      flow: { ...DEFAULT_MORNING_FLOW, wakeupMusicEnabled: false },
      schedule: DEFAULT_SCHEDULE_OVERRIDE,
      ledger: DEFAULT_STAR_LEDGER,
      wishes: DEFAULT_WISHES,
      dailySession: null,
    });
    expect(validBundle.profile.voicePackId).toBe('longjielidou');
    expect(validBundle.flow.wakeupMusicEnabled).toBe(false);

    expect(() => validateAndNormalizeBundle(null)).toThrow();
    expect(() => validateAndNormalizeBundle({})).toThrow();
  });

  it('每日随机衣服与早饭：按日固定不闪烁、连续工作日零连撞、9 种组合全覆盖且彩排支持轮换预览', () => {
    expect(OUTFIT_VARIANTS).toHaveLength(3);
    expect(BREAKFAST_VARIANTS).toHaveLength(3);

    const s1 = createInitialDailySession('2026-12-28');
    const s2 = createInitialDailySession('2026-12-28');
    expect(s1.assignedOutfitId).toBe(s2.assignedOutfitId);
    expect(s1.assignedBreakfastId).toBe(s2.assignedBreakfastId);

    const seenPairs = new Set<string>();
    let prevSchoolPick: { date: string; outfitId: string; breakfastId: string } | null = null;
    const cursor = new Date(Date.UTC(2026, 0, 1));
    while (cursor.getUTCFullYear() === 2026) {
      const y = cursor.getUTCFullYear();
      const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
      const d = String(cursor.getUTCDate()).padStart(2, '0');
      const dateKey = `${y}-${m}-${d}`;
      const pick = pickDailyVariantsForDate(dateKey);
      seenPairs.add(`${pick.outfitId}|${pick.breakfastId}`);

      const dow = cursor.getUTCDay();
      if (dow >= 1 && dow <= 5) {
        if (prevSchoolPick) {
          expect(pick.outfitId).not.toBe(prevSchoolPick.outfitId);
          expect(pick.breakfastId).not.toBe(prevSchoolPick.breakfastId);
        }
        prevSchoolPick = { date: dateKey, ...pick };
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    expect(seenPairs.size).toBe(9);

    expect(resolveEventStageCaption(map.dress, 1, 'mint_cardigan', 'porridge_buns')).toContain('薄荷绿');
    expect(resolveEventStageCaption(map.dress, 1, 'sky_cardigan', 'porridge_buns')).toContain('晴空蓝');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'porridge_buns')).toContain('胡萝卜');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'milk_toast')).toContain('甜苹果瓣');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'milk_buns')).toContain('嫩绿菜叶');

    let reh = createInitialDailySession('2026-12-28', true);
    const rehearsalVisited = new Set<string>();
    for (let i = 0; i < 9; i += 1) {
      rehearsalVisited.add(`${reh.assignedOutfitId}|${reh.assignedBreakfastId}`);
      reh = cycleRehearsalVariants(reh);
    }
    expect(rehearsalVisited.size).toBe(9);
    expect(cycleRehearsalVariants(s1)).toBe(s1);
  });

  it('小花园做客小伙伴按准点天数解锁（1天1位、7天集齐）、每日稳定轮换、真实限玩持久落盘且彩排支持轮流检阅全部7位', () => {
    expect(getUnlockedGardenGuests(0)).toHaveLength(0);
    expect(getUnlockedGardenGuests(1).map((g) => g.id)).toEqual(['orange_cat']);
    expect(getUnlockedGardenGuests(3).map((g) => g.id)).toEqual(['orange_cat', 'golden_dog', 'black_cat']);
    expect(getUnlockedGardenGuests(7)).toHaveLength(7);
    expect(getUnlockedGardenGuests(20)).toHaveLength(7);

    const debutDay3 = resolveDailyGardenGuest('2026-04-15', 3, true);
    expect(debutDay3.guest.id).toBe('black_cat');
    expect(debutDay3.isNewFriendToday).toBe(true);
    expect(debutDay3.unlockedCount).toBe(3);

    const repeatA = resolveDailyGardenGuest('2026-04-16', 7, false);
    const repeatB = resolveDailyGardenGuest('2026-04-16', 7, false);
    expect(repeatA.guest.id).toBe(repeatB.guest.id);

    let cur = GARDEN_GUESTS[0].id;
    const seen = new Set<string>();
    for (let i = 0; i < 7; i += 1) {
      seen.add(cur);
      cur = cycleRehearsalGuest(cur);
    }
    expect(seen.size).toBe(7);
    expect(cur).toBe(GARDEN_GUESTS[0].id);

    const real = createInitialDailySession('2026-04-16', false);
    const played = markRewardPlayCompleted(real, 'pug_dog');
    expect(played.rewardPlayCompleted).toBe(true);
    expect(played.assignedGuestId).toBe('pug_dog');

    const reh = createInitialDailySession('2026-04-16', true);
    expect(markRewardPlayCompleted(reh, 'pug_dog')).toBe(reh);
  });
});

describe('晚饭三步流程状态机与 1 颗星星奖励', () => {
  it('按固定顺序解锁「饭前洗手 → 专心吃晚饭 → 饭后漱口」，支持中途去上厕所自动续吃，三步通关奖励 1 颗星且 5 秒内可撤回', () => {
    const date = '2026-04-18'; // 周六（休息日）
    const morningIdle = createInitialDailySession(date);
    let dinner = createInitialDinnerSession(date);

    // 默认周末 18:00 可开饭，16:30 与 21:00 窗口外不可开饭
    expect(
      canStartDinnerNow({
        now: new Date('2026-04-18T18:00:00'),
        morningSession: morningIdle,
        dinnerSession: dinner,
        dinnerFlow: DEFAULT_DINNER_FLOW,
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
      })
    ).toBe(true);
    expect(
      canStartDinnerNow({
        now: new Date('2026-04-18T16:30:00'),
        morningSession: morningIdle,
        dinnerSession: dinner,
        dinnerFlow: DEFAULT_DINNER_FLOW,
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
      })
    ).toBe(false);
    expect(
      canStartDinnerNow({
        now: new Date('2026-04-18T18:00:00'),
        morningSession: morningIdle,
        dinnerSession: dinner,
        dinnerFlow: { ...DEFAULT_DINNER_FLOW, scheduleMode: 'school_days_only' },
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
      })
    ).toBe(false);

    // 拍开饭直接进入第 1 步「饭前洗手」，此时第 2/3 步未解锁
    const started = startDinnerSession(dinner, DEFAULT_DINNER_FLOW, at(date, '18:00'));
    dinner = started.state;
    expect(dinner.status).toBe('running_event');
    expect(dinner.activeEvent?.eventId).toBe('dinner_wash');
    expect(isDinnerStepUnlocked(dinner, 'dinner_eat')).toBe(false);
    expect(isDinnerStepUnlocked(dinner, 'dinner_rinse')).toBe(false);

    // 完成洗手 -> 回看板，第 2 步解锁、第 3 步仍锁定
    dinner = completeDinnerEvent(dinner, 'dinner_wash', 'from_circle', DEFAULT_DINNER_FLOW, at(date, '18:02')).state;
    dinner = tickDinnerSession(dinner, DEFAULT_DINNER_FLOW, at(date, '18:02:05')).state;
    expect(dinner.status).toBe('board');
    expect(isDinnerStepUnlocked(dinner, 'dinner_eat')).toBe(true);
    expect(isDinnerStepUnlocked(dinner, 'dinner_rinse')).toBe(false);

    // 晚饭看板等待 25s 播晚饭专属招呼（绝不播早起坐校车）
    const boardAsk = tickDinnerSession(dinner, DEFAULT_DINNER_FLOW, at(date, '18:02:35'));
    expect(boardAsk.cues).toContainEqual({ kind: 'system_cue', cueKey: 'dinner_board_ask' });

    // 开始吃晚饭 -> 吃 5 分钟去上厕所 -> 上完洗手自动恢复吃晚饭且保留进度
    dinner = selectDinnerEvent(dinner, 'dinner_eat', DEFAULT_DINNER_FLOW, at(date, '18:03')).state;
    expect(dinner.activeEvent?.effectiveDurationMs).toBe(20 * 60_000);
    dinner = selectDinnerEvent(dinner, 'toilet', DEFAULT_DINNER_FLOW, at(date, '18:08')).state;
    expect(dinner.pausedProgressMap.dinner_eat.accumulatedElapsedMs).toBe(5 * 60_000);
    dinner = completeDinnerEvent(dinner, 'toilet', 'from_circle', DEFAULT_DINNER_FLOW, at(date, '18:10')).state;
    const resumedEat = tickDinnerSession(dinner, DEFAULT_DINNER_FLOW, at(date, '18:10:05'));
    dinner = resumedEat.state;
    expect(dinner.activeEvent?.eventId).toBe('dinner_eat');
    expect(dinner.activeEvent?.priorElapsedMs).toBe(5 * 60_000);

    // 吃完晚饭 -> 解锁第 3 步「饭后漱口」
    dinner = completeDinnerEvent(dinner, 'dinner_eat', 'from_circle', DEFAULT_DINNER_FLOW, at(date, '18:20')).state;
    dinner = tickDinnerSession(dinner, DEFAULT_DINNER_FLOW, at(date, '18:20:05')).state;
    expect(isDinnerStepUnlocked(dinner, 'dinner_rinse')).toBe(true);

    // 漱口通关 -> 发放 1 颗晚饭星星 + 唯一结算语音
    dinner = selectDinnerEvent(dinner, 'dinner_rinse', DEFAULT_DINNER_FLOW, at(date, '18:21')).state;
    const done = completeDinnerEvent(dinner, 'dinner_rinse', 'from_circle', DEFAULT_DINNER_FLOW, at(date, '18:23'));
    expect(done.dinnerStarDelta).toBe(true);
    expect(done.state.earnedDinnerStar).toBe(true);
    expect(done.cues).toEqual([{ kind: 'system_cue', cueKey: 'dinner_complete_star' }]);

    // 5 秒内撤回同步撤销得星标记并回到看板
    const undone = undoLastDinnerCompletion(done.state, at(date, '18:23') + 3000);
    expect(undone.status).toBe('board');
    expect(undone.earnedDinnerStar).toBe(false);
    expect(undone.completedAtMs).toBeNull();
  });

  it('晚饭彩排与家长跳过/提前结束均不发放真实晚饭星，配置规范化兜底非法时间窗', () => {
    const date = '2026-04-13';
    // 彩排通关 0 真星
    let reh = createInitialDinnerSession(date, true);
    reh = { ...reh, completedRequiredIds: ['dinner_wash', 'dinner_eat'] };
    const rehDone = completeDinnerEvent(reh, 'dinner_rinse', 'quick_swipe', DEFAULT_DINNER_FLOW, at(date, '18:20'));
    expect(rehDone.dinnerStarDelta).toBe(false);
    expect(rehDone.state.earnedDinnerStar).toBe(false);

    // 跳过步骤后完成最后一步不发晚饭星
    let skipped = createInitialDinnerSession(date, false);
    skipped = parentSkipDinnerEvent(skipped, 'dinner_wash', at(date, '18:01'));
    skipped = { ...skipped, completedRequiredIds: ['dinner_eat'] };
    const skipDone = completeDinnerEvent(skipped, 'dinner_rinse', 'quick_swipe', DEFAULT_DINNER_FLOW, at(date, '18:20'));
    expect(skipDone.dinnerStarDelta).toBe(false);
    expect(skipDone.state.earnedDinnerStar).toBe(false);

    // 提前结束不发星
    const aborted = parentAbortDinnerSession(createInitialDinnerSession(date, false));
    expect(aborted.wasAbortedByParent).toBe(true);
    expect(aborted.earnedDinnerStar).toBe(false);

    // 倒置时间窗自动回退默认值，事件映射同步最新时长
    const norm = normalizeDinnerFlow({ windowStartClock: '21:00', windowEndClock: '18:00', eatMin: 25 });
    expect(norm.windowStartClock).toBe(DEFAULT_DINNER_FLOW.windowStartClock);
    expect(norm.windowEndClock).toBe(DEFAULT_DINNER_FLOW.windowEndClock);
    expect(norm.eatMin).toBe(25);
    expect(buildDinnerEventsMap(norm).dinner_eat.plannedMin).toBe(25);
  });

  it('晚饭菜色每日自动轮换 3 款不连重，彩排支持一键循环切换全部 3 款', () => {
    expect(DINNER_VARIANTS).toHaveLength(3);
    expect(new Set(DINNER_VARIANTS.map((v) => v.id)).size).toBe(3);

    // 同一天确定不变，连续三天依次覆全 3 款且相邻两天不重复
    const d1 = pickDailyDinnerVariantForDate('2026-04-18');
    const d1Repeat = pickDailyDinnerVariantForDate('2026-04-18');
    const d2 = pickDailyDinnerVariantForDate('2026-04-19');
    const d3 = pickDailyDinnerVariantForDate('2026-04-20');
    expect(d1).toBe(d1Repeat);
    expect(d1).not.toBe(d2);
    expect(d2).not.toBe(d3);
    expect(new Set([d1, d2, d3]).size).toBe(3);

    let reh = createInitialDinnerSession('2026-04-18', true);
    const seen = new Set<string>();
    for (let i = 0; i < 3; i += 1) {
      seen.add(reh.assignedDinnerId ?? '');
      reh = cycleRehearsalDinnerVariant(reh);
    }
    expect(seen.size).toBe(3);

    const real = createInitialDinnerSession('2026-04-18', false);
    expect(cycleRehearsalDinnerVariant(real)).toBe(real);
  });

  it('晚间洗漱配置规范化兜底倒置时段，新默认周末愿望目标星数随每周 19 星上限同步为 16/12/8', () => {
    const norm = normalizeBedtimeFlow({
      windowStartClock: '23:00',
      windowEndClock: '19:00',
      targetSleepClock: '18:00',
      activityMin: 3,
      bathMin: 14,
    });
    expect(norm.windowStartClock).toBe(DEFAULT_BEDTIME_FLOW.windowStartClock);
    expect(norm.windowEndClock).toBe(DEFAULT_BEDTIME_FLOW.windowEndClock);
    expect(norm.targetSleepClock).toBe(DEFAULT_BEDTIME_FLOW.targetSleepClock);
    expect(norm.activityMin).toBe(6);
    expect(norm.bathMin).toBe(14);
    expect(DEFAULT_WISHES.map((w) => w.targetStars)).toEqual([16, 12, 8]);
  });

  it('长时挂机防每秒写盘风暴：早起、晚饭、晚间三套引擎在无状态变化 tick 时必须严格保持原对象引用', () => {
    const date = '2026-04-13';
    const t0 = at(date, '08:00');

    // 1. 早起：待机态、运行中间秒、看板等待中间秒、完结态均不得浅拷贝新对象（否则触发每秒 IndexedDB 写盘与整树重绘）
    const mIdle = createInitialDailySession(date);
    expect(tickSession(mIdle, DEFAULT_MORNING_FLOW, map, t0).state).toBe(mIdle);

    const mRun = startMorningSession(mIdle, DEFAULT_MORNING_FLOW, map, t0).state;
    expect(tickSession(mRun, DEFAULT_MORNING_FLOW, map, t0 + 5_000).state).toBe(mRun);

    const mBoard = returnToBoard(mRun, t0 + 8_000);
    expect(tickSession(mBoard, DEFAULT_MORNING_FLOW, map, t0 + 15_000).state).toBe(mBoard);

    const mDone = parentAbortSession(mBoard);
    expect(tickSession(mDone, DEFAULT_MORNING_FLOW, map, t0 + 20_000).state).toBe(mDone);

    // 2. 晚饭：待机态、运行中间秒、完结态均保持同一引用
    const dIdle = createInitialDinnerSession(date);
    const dT0 = at(date, '18:00');
    expect(tickDinnerSession(dIdle, DEFAULT_DINNER_FLOW, dT0, DEFAULT_EVENTS).state).toBe(dIdle);

    const dRun = startDinnerSession(dIdle, DEFAULT_DINNER_FLOW, dT0, DEFAULT_EVENTS).state;
    expect(tickDinnerSession(dRun, DEFAULT_DINNER_FLOW, dT0 + 10_000, DEFAULT_EVENTS).state).toBe(dRun);

    const dDone = parentAbortDinnerSession(dRun);
    expect(tickDinnerSession(dDone, DEFAULT_DINNER_FLOW, dT0 + 20_000, DEFAULT_EVENTS).state).toBe(dDone);

    // 3. 晚间：待机态、看板中间秒、洗漱运行中间秒、完结态均保持同一引用
    const bIdle = createInitialBedtimeSession(date);
    const bT0 = at(date, '20:00');
    expect(tickBedtimeSession(bIdle, DEFAULT_BEDTIME_FLOW, bT0, DEFAULT_EVENTS).state).toBe(bIdle);

    const bBoard = startBedtimeSession(bIdle, 'no_bath', DEFAULT_BEDTIME_FLOW, bT0).state;
    expect(tickBedtimeSession(bBoard, DEFAULT_BEDTIME_FLOW, bT0 + 10_000, DEFAULT_EVENTS).state).toBe(bBoard);

    const bRun = selectBedtimeEvent(bBoard, 'bed_brush', DEFAULT_BEDTIME_FLOW, bT0 + 12_000, DEFAULT_EVENTS).state;
    expect(tickBedtimeSession(bRun, DEFAULT_BEDTIME_FLOW, bT0 + 20_000, DEFAULT_EVENTS).state).toBe(bRun);
  });
});
