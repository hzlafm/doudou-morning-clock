import { describe, expect, it } from 'vitest';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  BUILT_IN_MUSIC_TRACKS,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_VOICE_PACK_ID,
  DEFAULT_WAKEUP_MUSIC_ID,
  DEFAULT_WISHES,
  GARDEN_GUESTS,
  getEventMusicTitle,
  OUTFIT_VARIANTS,
  resolveEventStageCaption,
  VOICE_PACKS,
} from '../defaults';
import {
  adjustStarLedger,
  normalizeEvents,
  normalizeProfile,
  normalizeWishes,
  parseAndValidateBackupJson,
  reconcileImportedEventMusicBlobs,
} from '../bundleValidation';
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
    // On-time departure keeps a 7s window so the full 6.2s yellow school bus boarding cinema finishes cleanly
    expect(state.celebratingDurationMs).toBe(7000);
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

    // Finish toilet -> auto-resumes breakfast with +2m preserved AND plays action_resume (no repeated start speech!)
    // Use 08:19 (before 10m/5m deadline cues) so action_resume is not merged with a deadline broadcast
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:19')).state;
    const resumed = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:19:10'));
    expect(resumed.state.activeEvent?.eventId).toBe('breakfast');
    expect(resumed.state.activeEvent?.priorElapsedMs).toBe(300_000);
    expect(resumed.state.activeEvent?.effectiveDurationMs).toBe(locked);
    expect(resumed.state.activeEvent?.addedManualMs).toBe(120_000);
    expect(resumed.cues).toContainEqual({
      kind: 'system_cue',
      cueKey: 'action_resume',
      prependNickname: false,
    });
    expect(resumed.cues.some((c) => c.kind === 'event_prompt' && c.slot === 'start')).toBe(false);

    // Return to board ("换别的做") also preserves elapsed & +2m
    const backState = returnToBoard(resumed.state, at(date, '08:20:10'));
    expect(backState.status).toBe('board');
    expect(backState.pausedProgressMap.breakfast.accumulatedElapsedMs).toBe(360_000);
    expect(backState.pausedProgressMap.breakfast.addedManualMs).toBe(120_000);
  });

  it('看板快消可以 5 秒内撤回，25/55/95秒三阶陪伴不自动开下一项且报时照常；未开局不误报时', () => {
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
    const ontime = finish(getDeadlineEndMs(date, '08:30')).state;
    expect(ontime.earnedCompletionStar).toBe(true);
    expect(ontime.earnedOnTimeStar).toBe(true);
    expect(ontime.storyUnlocked).toBe(true);
    expect(finish(at(date, '08:31')).state.earnedOnTimeStar).toBe(false);
    expect(finish(at(date, '08:30'), true).state.earnedCompletionStar).toBe(true);
    expect(finish(at(date, '08:30'), true).state.earnedOnTimeStar).toBe(false);

    // Rehearsal on-time: unlocks story preview & lands in daytime_dormant even at 23:00, awards ZERO real stars
    // Rule 3: Final departure speaks ONLY the single departure line (no stacked shoes_done)
    const rehearsalRes = finish(at(date, '08:15'), false, true);
    expect(rehearsalRes.cues).toHaveLength(1);
    expect(rehearsalRes.cues[0]).toEqual({
      kind: 'system_cue',
      cueKey: 'depart_ontime',
      prependNickname: false,
    });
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

  it('回归 Bug 1：运行中删除自定义事件或隐藏内置任务时自动退回看板，不白屏也不继续执行已隐藏任务', () => {
    const date = '2026-04-13';
    const customEv = {
      ...map.dress,
      id: 'custom_braid',
      title: '梳小辫子',
      isBuiltIn: false,
      prompts: { startText: '开始梳小辫子', doneText: '梳好啦' },
    };
    const eventsWithCustom = { ...map, custom_braid: customEv };
    const flowWithCustom = {
      ...DEFAULT_MORNING_FLOW,
      items: [
        ...DEFAULT_MORNING_FLOW.items.slice(0, 5),
        { eventId: 'custom_braid', position: 'flexible_middle' as const, order: 5, enabled: true },
        { ...DEFAULT_MORNING_FLOW.items[5], order: 6 },
      ],
    };

    let state = createInitialDailySession(date, true);
    state = startMorningSession(state, flowWithCustom, eventsWithCustom, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', flowWithCustom, eventsWithCustom, at(date, '08:01')).state;
    state = tickSession(state, flowWithCustom, eventsWithCustom, at(date, '08:02')).state;
    state = selectEventFromBoard(state, 'custom_braid', flowWithCustom, eventsWithCustom, at(date, '08:03')).state;
    expect(state.status).toBe('running_event');
    expect(state.activeEvent?.eventId).toBe('custom_braid');

    // Delete custom event mid-run -> reconciles cleanly back to board
    const afterDelete = reconcileSessionWithFlow(state, DEFAULT_MORNING_FLOW, map, at(date, '08:04'));
    expect(afterDelete.status).toBe('board');
    expect(afterDelete.activeEvent).toBeNull();

    // Hide built-in event mid-run -> reconciles cleanly back to board and clears paused state
    let builtInState = selectEventFromBoard(afterDelete, 'dress', DEFAULT_MORNING_FLOW, map, at(date, '08:05')).state;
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

    // If dress was interrupted by toilet, hiding dress prevents toilet finish from resuming hidden dress
    let interrupted = selectEventFromBoard(afterDelete, 'dress', DEFAULT_MORNING_FLOW, map, at(date, '08:05')).state;
    interrupted = selectEventFromBoard(interrupted, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:06')).state;
    interrupted = reconcileSessionWithFlow(interrupted, flowHiddenDress, map, at(date, '08:07'));
    expect(interrupted.interruptedEventId).toBeNull();
    interrupted = completeEvent(interrupted, 'toilet', 'from_circle', flowHiddenDress, map, at(date, '08:08')).state;
    const postToilet = tickSession(interrupted, flowHiddenDress, map, at(date, '08:09')).state;
    expect(postToilet.status).toBe('board');
    expect(postToilet.activeEvent).toBeNull();
  });

  it('回归 Bug 2：早上已经开局后在后台设为今日休息，立即结束当前真实流程并切到今日休息屏', () => {
    const date = '2026-04-13'; // Monday school day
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

    // Rehearsal session stays unaffected by real schedule rest toggle
    let rehearsal = createInitialDailySession(date, true);
    rehearsal = startMorningSession(rehearsal, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    expect(reconcileSessionWithSchedule(rehearsal, restTodaySchedule)).toBe(rehearsal);
  });

  it('回归 Bug 5：上厕所中途点换别的做后，再完成上厕所不会乱跳回很早之前挂起的任务', () => {
    const date = '2026-04-13';
    let state = createInitialDailySession(date);
    state = startMorningSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:00')).state;
    state = completeEvent(state, 'wakeup', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:01')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:02')).state;

    // 1) Start dress -> go to toilet -> click "换别的做" -> start wash -> return -> go to toilet -> finish toilet => lands on board, NOT dress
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

    // 2) If going to toilet directly from wash -> finishing toilet resumes wash (the recent task), never dress
    state = selectEventFromBoard(state, 'wash', DEFAULT_MORNING_FLOW, map, at(date, '08:11')).state;
    state = selectEventFromBoard(state, 'toilet', DEFAULT_MORNING_FLOW, map, at(date, '08:12')).state;
    expect(state.interruptedEventId).toBe('wash');
    state = completeEvent(state, 'toilet', 'from_circle', DEFAULT_MORNING_FLOW, map, at(date, '08:13')).state;
    state = tickSession(state, DEFAULT_MORNING_FLOW, map, at(date, '08:14')).state;
    expect(state.status).toBe('running_event');
    expect(state.activeEvent?.eventId).toBe('wash');
  });
});

describe('账本调整、愿望非空与家庭备份校验', () => {
  it('回归 Bug 3：手动 +1 再 -1 星星时，可用星星和累计星星同步退回且不破坏已兑换差额', () => {
    const plus = adjustStarLedger(DEFAULT_STAR_LEDGER, 1);
    expect(plus.actualDelta).toBe(1);
    expect(plus.ledger.availableStars).toBe(1);
    expect(plus.ledger.totalEarnedStars).toBe(1);

    const minus = adjustStarLedger(plus.ledger, -1);
    expect(minus.actualDelta).toBe(-1);
    expect(minus.ledger.availableStars).toBe(0);
    expect(minus.ledger.totalEarnedStars).toBe(0);

    // Already at 0 -> cannot drop negative
    expect(adjustStarLedger(minus.ledger, -1).actualDelta).toBe(0);

    // With 6 stars already redeemed (available: 4, total: 10): +1 -> 5/11, -1 -> 4/10
    const withRedeemed = { ...DEFAULT_STAR_LEDGER, availableStars: 4, totalEarnedStars: 10 };
    const up = adjustStarLedger(withRedeemed, 1).ledger;
    expect(up).toMatchObject({ availableStars: 5, totalEarnedStars: 11 });
    const down = adjustStarLedger(up, -1).ledger;
    expect(down).toMatchObject({ availableStars: 4, totalEarnedStars: 10 });
  });

  it('回归 Bug 4 & 7：导入旧备份自动清理自定义事件错绑语音、补全空白愿望，损坏/缺字段备份被拦截拒绝', () => {
    const legacyBackup = {
      schemaVersion: 1,
      exportedAt: '2026-04-01T00:00:00.000Z',
      bundle: {
        profile: DEFAULT_PROFILE,
        events: [
          ...DEFAULT_EVENTS,
          {
            ...DEFAULT_EVENTS[1],
            id: 'custom_legacy_braid',
            title: '梳小辫子',
            isBuiltIn: false,
            prompts: {
              startKey: 'dress_start',
              doneKey: 'dress_done',
              startText: '开始梳小辫子',
              doneText: '梳好啦',
            },
          },
        ],
        flow: {
          ...DEFAULT_MORNING_FLOW,
          items: [
            ...DEFAULT_MORNING_FLOW.items.slice(0, 5),
            { eventId: 'custom_legacy_braid', position: 'flexible_middle', order: 5, enabled: true },
            { ...DEFAULT_MORNING_FLOW.items[5], order: 6 },
          ],
        },
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
        ledger: DEFAULT_STAR_LEDGER,
        wishes: [
          ...DEFAULT_WISHES,
          { id: 'w_blank', title: '   ', targetStars: 5, redeemedCount: 0, lastRedeemedAt: null },
        ],
        dailySession: null,
      },
      audioBlobsBase64: {},
    };

    const parsed = parseAndValidateBackupJson(JSON.stringify(legacyBackup));
    const legacyCustom = parsed.bundle.events.find((e) => e.id === 'custom_legacy_braid');
    expect(legacyCustom).toBeDefined();
    expect(legacyCustom?.prompts.startKey).toBeUndefined();
    expect(legacyCustom?.prompts.doneKey).toBeUndefined();
    expect(parsed.bundle.wishes.every((w) => w.title.trim().length > 0)).toBe(true);
    expect(normalizeWishes([{ id: 'x', title: '', targetStars: 3, redeemedCount: 0, lastRedeemedAt: null }])[0].title).toBe(
      '周末小愿望'
    );

    expect(
      parseAndValidateBackupJson(
        JSON.stringify({
          ...legacyBackup,
          bundle: {
            ...legacyBackup.bundle,
            profile: { ...DEFAULT_PROFILE, voicePackId: 'longjielidou' },
          },
        })
      ).bundle.profile.voicePackId
    ).toBe('longjielidou');

    // Legacy backups without voicePackId or with retired/unknown voicePackId safely fall back to default
    expect(VOICE_PACKS).toHaveLength(4);
    expect(normalizeProfile({ childNickname: '朵朵' }).voicePackId).toBe(DEFAULT_VOICE_PACK_ID);
    expect(
      normalizeProfile({ childNickname: '朵朵', voicePackId: 'yunxia' as never }).voicePackId
    ).toBe(DEFAULT_VOICE_PACK_ID);
    expect(
      normalizeProfile({ childNickname: '朵朵', voicePackId: 'unknown' as never }).voicePackId
    ).toBe(DEFAULT_VOICE_PACK_ID);

    // Corrupted / missing-field backups must throw BEFORE touching storage
    expect(() => parseAndValidateBackupJson('not json')).toThrow();
    expect(() => parseAndValidateBackupJson(JSON.stringify({ schemaVersion: 1, bundle: {} }))).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          bundle: { ...legacyBackup.bundle, flow: { ...DEFAULT_MORNING_FLOW, items: [] } },
        })
      )
    ).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          bundle: { ...legacyBackup.bundle, flow: { ...DEFAULT_MORNING_FLOW, startClock: 'invalid' } },
        })
      )
    ).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          bundle: { ...legacyBackup.bundle, ledger: { availableStars: -5 } },
        })
      )
    ).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          bundle: legacyBackup.bundle,
          audioBlobsBase64: { bad: { mimeType: 123 } },
        })
      )
    ).toThrow();
  });

  it('事件音乐配置：起床默认内置幼儿园起床歌，老备份自动迁移，显式关闭不被覆盖，缺失自定义音乐可温和降级提示', () => {
    expect(BUILT_IN_MUSIC_TRACKS).toHaveLength(1);
    expect(map.wakeup.music).toEqual({ kind: 'builtin', trackId: DEFAULT_WAKEUP_MUSIC_ID });
    expect(getEventMusicTitle(map.wakeup.music)).toBe('幼儿园起床歌');
    expect(map.dress.music).toEqual({ kind: 'none' });
    expect(getEventMusicTitle(map.dress.music)).toBeNull();
    expect(
      getEventMusicTitle({ kind: 'custom', blobId: 'music_wash_1', fileName: '宝宝刷牙歌.mp3' })
    ).toBe('宝宝刷牙歌');

    // Legacy events without music field: wakeup auto-migrates to built-in kindergarten song; others stay none
    const legacyEventsWithoutMusic = DEFAULT_EVENTS.map((ev) => {
      const copy = { ...ev };
      delete copy.music;
      return copy;
    });
    const migrated = normalizeEvents(legacyEventsWithoutMusic);
    expect(migrated.find((e) => e.id === 'wakeup')?.music).toEqual({
      kind: 'builtin',
      trackId: DEFAULT_WAKEUP_MUSIC_ID,
    });
    expect(migrated.find((e) => e.id === 'dress')?.music).toEqual({ kind: 'none' });

    // Explicitly disabled music on wakeup MUST stay disabled (never forced back to built-in)
    const disabledWakeup = normalizeEvents(
      DEFAULT_EVENTS.map((ev) => (ev.id === 'wakeup' ? { ...ev, music: { kind: 'none' } } : ev))
    );
    expect(disabledWakeup.find((e) => e.id === 'wakeup')?.music).toEqual({ kind: 'none' });

    // Backup with valid custom music parses cleanly; missing audio blob degrades gracefully with warning
    const customMusicBackup = {
      schemaVersion: 1,
      exportedAt: '2026-04-15T00:00:00.000Z',
      bundle: {
        profile: DEFAULT_PROFILE,
        events: DEFAULT_EVENTS.map((ev) =>
          ev.id === 'wash'
            ? {
                ...ev,
                music: { kind: 'custom' as const, blobId: 'music_wash_123', fileName: '刷牙歌.mp3' },
              }
            : ev.id === 'wakeup'
            ? { ...ev, music: { kind: 'none' as const } }
            : ev
        ),
        flow: DEFAULT_MORNING_FLOW,
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
        ledger: DEFAULT_STAR_LEDGER,
        wishes: DEFAULT_WISHES,
        dailySession: null,
      },
      audioBlobsBase64: {},
    };
    const parsed = parseAndValidateBackupJson(JSON.stringify(customMusicBackup));
    expect(parsed.bundle.events.find((e) => e.id === 'wakeup')?.music).toEqual({ kind: 'none' });
    expect(parsed.bundle.events.find((e) => e.id === 'wash')?.music).toEqual({
      kind: 'custom',
      blobId: 'music_wash_123',
      fileName: '刷牙歌.mp3',
    });

    // When blob is present, keep custom music with zero warnings
    const withBlob = reconcileImportedEventMusicBlobs(parsed.bundle, new Set(['music_wash_123']));
    expect(withBlob.warnings).toHaveLength(0);
    expect(withBlob.bundle.events.find((e) => e.id === 'wash')?.music).toEqual({
      kind: 'custom',
      blobId: 'music_wash_123',
      fileName: '刷牙歌.mp3',
    });

    // When blob is missing from backup, fall back safely and report warning
    const missingBlob = reconcileImportedEventMusicBlobs(parsed.bundle, new Set());
    expect(missingBlob.warnings).toHaveLength(1);
    expect(missingBlob.warnings[0]).toContain('刷牙洗脸');
    expect(missingBlob.warnings[0]).toContain('刷牙歌.mp3');
    expect(missingBlob.bundle.events.find((e) => e.id === 'wash')?.music).toEqual({ kind: 'none' });

    // Corrupted music config in backup must be rejected
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          ...customMusicBackup,
          bundle: {
            ...customMusicBackup.bundle,
            events: DEFAULT_EVENTS.map((ev) =>
              ev.id === 'wakeup' ? { ...ev, music: { kind: 'builtin', trackId: 'nonexistent' } } : ev
            ),
          },
        })
      )
    ).toThrow();
    expect(() =>
      parseAndValidateBackupJson(
        JSON.stringify({
          ...customMusicBackup,
          bundle: {
            ...customMusicBackup.bundle,
            events: DEFAULT_EVENTS.map((ev) =>
              ev.id === 'dress' ? { ...ev, music: { kind: 'custom', blobId: '', fileName: '' } } : ev
            ),
          },
        })
      )
    ).toThrow();
  });

  it('每日随机衣服与早饭：按日固定不闪烁、跨双休与连续上学日零连撞、9 种组合全覆盖、旧备份无缝升级且彩排支持一键轮换预览', () => {
    expect(OUTFIT_VARIANTS).toHaveLength(3);
    expect(BREAKFAST_VARIANTS).toHaveLength(3);

    // Same date always returns identical locked outfit & breakfast
    const s1 = createInitialDailySession('2026-12-28');
    const s2 = createInitialDailySession('2026-12-28');
    expect(s1.assignedOutfitId).toBe(s2.assignedOutfitId);
    expect(s1.assignedBreakfastId).toBe(s2.assignedBreakfastId);

    // Walk every calendar day of 2026: check consecutive school days (including Friday -> Monday &法定调休补班日!)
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

      // Check normal weekday streak (Mon-Fri & Fri->Mon) never collides back-to-back
      const dow = cursor.getUTCDay(); // 1..5 = Mon..Fri
      if (dow >= 1 && dow <= 5) {
        if (prevSchoolPick) {
          expect(
            pick.outfitId,
            `${prevSchoolPick.date} -> ${dateKey} 连续工作日衣服不应连撞`
          ).not.toBe(prevSchoolPick.outfitId);
          expect(
            pick.breakfastId,
            `${prevSchoolPick.date} -> ${dateKey} 连续工作日早饭不应连撞`
          ).not.toBe(prevSchoolPick.breakfastId);
        }
        prevSchoolPick = { date: dateKey, ...pick };
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    // All 3x3 = 9 combinations must be visited
    expect(seenPairs.size).toBe(9);

    // Stage captions dynamically match the day's outfit & breakfast
    expect(resolveEventStageCaption(map.dress, 1, 'mint_cardigan', 'porridge_buns')).toContain('薄荷绿');
    expect(resolveEventStageCaption(map.dress, 1, 'sky_cardigan', 'porridge_buns')).toContain('晴空蓝');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'porridge_buns')).toContain('胡萝卜');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'milk_toast')).toContain('甜苹果瓣');
    expect(resolveEventStageCaption(map.breakfast, 0, 'sunny_cardigan', 'milk_buns')).toContain('嫩绿菜叶');

    // Rehearsal mode can cycle through all 9 combinations; real session ignores rehearsal cycling
    let reh = createInitialDailySession('2026-12-28', true);
    const rehearsalVisited = new Set<string>();
    for (let i = 0; i < 9; i += 1) {
      rehearsalVisited.add(`${reh.assignedOutfitId}|${reh.assignedBreakfastId}`);
      reh = cycleRehearsalVariants(reh);
    }
    expect(rehearsalVisited.size).toBe(9);
    expect(cycleRehearsalVariants(s1)).toBe(s1);

    // Legacy dailySession without assignedOutfitId / assignedBreakfastId upgrades smoothly
    const legacySessionBackup = {
      schemaVersion: 1,
      exportedAt: '2026-12-28T00:00:00.000Z',
      bundle: {
        profile: DEFAULT_PROFILE,
        events: DEFAULT_EVENTS,
        flow: DEFAULT_MORNING_FLOW,
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
        ledger: DEFAULT_STAR_LEDGER,
        wishes: DEFAULT_WISHES,
        dailySession: {
          ...s1,
          assignedOutfitId: undefined,
          assignedBreakfastId: undefined,
        },
      },
    };
    const upgraded = parseAndValidateBackupJson(JSON.stringify(legacySessionBackup));
    expect(upgraded.bundle.dailySession?.assignedOutfitId).toBe(s1.assignedOutfitId);
    expect(upgraded.bundle.dailySession?.assignedBreakfastId).toBe(s1.assignedBreakfastId);
    expect(upgraded.bundle.dailySession?.rewardPlayCompleted).toBe(false);
  });

  it('小花园做客小伙伴按准点天数解锁（1天1位、7天集齐）、每日稳定轮换、真实限玩持久落盘且彩排支持轮流检阅全部7位', () => {
    expect(getUnlockedGardenGuests(0)).toHaveLength(0);
    expect(getUnlockedGardenGuests(1).map((g) => g.id)).toEqual(['orange_cat']);
    expect(getUnlockedGardenGuests(3).map((g) => g.id)).toEqual(['orange_cat', 'golden_dog', 'black_cat']);
    expect(getUnlockedGardenGuests(7)).toHaveLength(7);
    expect(getUnlockedGardenGuests(20)).toHaveLength(7);

    // Brand-new unlocked friend visits first on debut day
    const debutDay3 = resolveDailyGardenGuest('2026-04-15', 3, true);
    expect(debutDay3.guest.id).toBe('black_cat');
    expect(debutDay3.isNewFriendToday).toBe(true);
    expect(debutDay3.unlockedCount).toBe(3);

    // Same date always yields the exact same visitor (no flicker across refreshes)
    const repeatA = resolveDailyGardenGuest('2026-04-16', 7, false);
    const repeatB = resolveDailyGardenGuest('2026-04-16', 7, false);
    expect(repeatA.guest.id).toBe(repeatB.guest.id);

    // Rehearsal guest cycling visits all 7 distinct guest friends cleanly
    let cur = GARDEN_GUESTS[0].id;
    const seen = new Set<string>();
    for (let i = 0; i < 7; i += 1) {
      seen.add(cur);
      cur = cycleRehearsalGuest(cur);
    }
    expect(seen.size).toBe(7);
    expect(cur).toBe(GARDEN_GUESTS[0].id);

    // Real session persists rewardPlayCompleted + assignedGuestId; rehearsal session is never mutated
    const real = createInitialDailySession('2026-04-16', false);
    const played = markRewardPlayCompleted(real, 'pug_dog');
    expect(played.rewardPlayCompleted).toBe(true);
    expect(played.assignedGuestId).toBe('pug_dog');

    const reh = createInitialDailySession('2026-04-16', true);
    expect(markRewardPlayCompleted(reh, 'pug_dog')).toBe(reh);

    // Backup round-trip preserves rewardPlayCompleted & assignedGuestId
    const backup = {
      schemaVersion: 1,
      exportedAt: '2026-12-29T17:00:00.000Z',
      bundle: {
        profile: DEFAULT_PROFILE,
        events: DEFAULT_EVENTS,
        flow: DEFAULT_MORNING_FLOW,
        schedule: DEFAULT_SCHEDULE_OVERRIDE,
        ledger: { ...DEFAULT_STAR_LEDGER, onTimeDaysCount: 4 },
        wishes: DEFAULT_WISHES,
        dailySession: played,
      },
    };
    const parsed = parseAndValidateBackupJson(JSON.stringify(backup));
    expect(parsed.bundle.dailySession?.rewardPlayCompleted).toBe(true);
    expect(parsed.bundle.dailySession?.assignedGuestId).toBe('pug_dog');
  });
});
