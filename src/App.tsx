import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChildProfile,
  DailySessionState,
  EventDefinition,
  FlowDefinition,
  ScheduleOverrideConfig,
  StarLedger,
  WishItem,
} from './core/types';
import {
  ADVENTURE_STORIES,
  DEFAULT_EVENTS,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_WISHES,
} from './core/defaults';
import {
  formatDateKey,
  getDeadlineEndMs,
  getTomorrowDateKey,
  isSchoolDay,
  parseClockOnDate,
} from './core/holidayCalendar';
import { computeActiveCircleSnapshot, computeEffectiveEventDurationMs } from './core/timeEngine';
import {
  completeEvent,
  createInitialDailySession,
  parentAbortSession,
  parentAddTwoMinutes,
  parentRestoreCompletedEvent,
  parentSkipEvent,
  parentTogglePause,
  recordStoryPlayed,
  resolveScreenPhase,
  selectEventFromBoard,
  startMorningSession,
  tickSession,
  undoLastCompletion,
  type Transition,
} from './core/sessionEngine';
import { DoudouBunnyScene } from './art/DoudouBunnyScene';
import { OnboardingModal } from './components/OnboardingModal';
import { ParentAdminModal } from './components/ParentAdminModal';
import {
  loadKv,
  requestPersistentStorage,
  saveKv,
  type AppPersistedBundle,
} from './storage/localDb';
import { soundPlayer } from './audio/soundPlayer';
import { useScreenWakeLock } from './hooks/useWakeLock';

interface MathChallenge {
  a: number;
  b: number;
  answer: number;
  options: number[];
}

function createMathChallenge(): MathChallenge {
  const a = 14 + Math.floor(Math.random() * 15);
  const b = 7 + Math.floor(Math.random() * 9);
  const answer = a + b;
  const set = new Set<number>([answer, answer - 2, answer + 2, answer + 4]);
  const options = Array.from(set).sort((x, y) => x - y);
  return { a, b, answer, options };
}

export const App: React.FC = () => {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<ChildProfile>(DEFAULT_PROFILE);
  const [events, setEvents] = useState<EventDefinition[]>(DEFAULT_EVENTS);
  const [flow, setFlow] = useState<FlowDefinition>(DEFAULT_MORNING_FLOW);
  const [schedule, setSchedule] = useState<ScheduleOverrideConfig>(DEFAULT_SCHEDULE_OVERRIDE);
  const [ledger, setLedger] = useState<StarLedger>(DEFAULT_STAR_LEDGER);
  const [wishes, setWishes] = useState<WishItem[]>(DEFAULT_WISHES);
  const [session, setSession] = useState<DailySessionState>(() =>
    createInitialDailySession(formatDateKey(new Date()))
  );

  // Rehearsal time simulation state
  const [rehearsalSession, setRehearsalSession] = useState<DailySessionState | null>(null);
  const [rehearsalVirtualNowMs, setRehearsalVirtualNowMs] = useState<number | null>(null);

  const [wallNowMs, setWallNowMs] = useState<number>(() => Date.now());
  const [showEmergencyBar, setShowEmergencyBar] = useState(false);
  const [mathGatePurpose, setMathGatePurpose] = useState<'admin' | 'tomorrow_rest' | null>(null);
  const [mathChallenge, setMathChallenge] = useState<MathChallenge>(() => createMathChallenge());
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [isPlayingStory, setIsPlayingStory] = useState(false);

  const longPressTimerRef = useRef<number | null>(null);

  const isRehearsalActive = rehearsalSession !== null && rehearsalVirtualNowMs !== null;
  const effectiveNowMs = isRehearsalActive ? rehearsalVirtualNowMs : wallNowMs;
  const effectiveNowDate = useMemo(() => new Date(effectiveNowMs), [effectiveNowMs]);
  const activeSession = isRehearsalActive ? rehearsalSession : session;

  const eventsMap = useMemo(
    () => Object.fromEntries(events.map((e) => [e.id, e])),
    [events]
  );

  const screenPhase = resolveScreenPhase(effectiveNowDate, activeSession, flow, schedule);
  const wakeLock = useScreenWakeLock(screenPhase === 'morning_active');

  // Load persisted bundle from IndexedDB on boot
  useEffect(() => {
    void (async () => {
      await requestPersistentStorage();
      const saved = await loadKv<AppPersistedBundle>('bundle');
      const todayKey = formatDateKey(new Date());
      if (saved) {
        setProfile(saved.profile);
        setEvents(saved.events);
        setFlow(saved.flow);
        setSchedule(saved.schedule);
        setLedger(saved.ledger);
        setWishes(saved.wishes);
        if (saved.dailySession && saved.dailySession.dateKey === todayKey) {
          setSession(saved.dailySession);
        } else {
          setSession(createInitialDailySession(todayKey));
        }
      }
      setLoaded(true);
    })();
  }, []);

  // Persist real state immediately on every change
  useEffect(() => {
    if (!loaded) return;
    const bundle: AppPersistedBundle = {
      profile,
      events,
      flow,
      schedule,
      ledger,
      wishes,
      dailySession: session,
    };
    void saveKv('bundle', bundle);
  }, [loaded, profile, events, flow, schedule, ledger, wishes, session]);

  const applyTransition = (tr: Transition, rehearsal: boolean) => {
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, eventsMap);
    }
    if (rehearsal) {
      setRehearsalSession(tr.state);
      return;
    }
    setSession(tr.state);
    if (tr.ledgerDelta && (tr.ledgerDelta.completionStar || tr.ledgerDelta.onTimeStar)) {
      const gained = (tr.ledgerDelta.completionStar ? 1 : 0) + (tr.ledgerDelta.onTimeStar ? 1 : 0);
      const departedClock = new Date(tr.state.departedAtMs ?? Date.now()).toTimeString().slice(0, 5);
      setLedger((prev) => {
        if (prev.history.some((h) => h.dateKey === tr.state.dateKey)) {
          return prev;
        }
        return {
          totalEarnedStars: prev.totalEarnedStars + gained,
          availableStars: prev.availableStars + gained,
          completedDaysCount: prev.completedDaysCount + 1,
          onTimeDaysCount: prev.onTimeDaysCount + (tr.ledgerDelta?.onTimeStar ? 1 : 0),
          history: [
            {
              dateKey: tr.state.dateKey,
              completionStar: Boolean(tr.ledgerDelta?.completionStar),
              onTimeStar: Boolean(tr.ledgerDelta?.onTimeStar),
              departedClock,
            },
            ...prev.history.slice(0, 60),
          ],
        };
      });
    }
  };

  // 1-second real-time ticker (handles midnight rollover + session cues)
  useEffect(() => {
    if (!loaded) return;
    const id = window.setInterval(() => {
      const realNow = Date.now();
      setWallNowMs(realNow);

      if (isRehearsalActive) {
        setRehearsalVirtualNowMs((prev) => {
          const nextNow = (prev ?? realNow) + 1000;
          setRehearsalSession((cur) => {
            if (!cur) return null;
            const tr = tickSession(cur, flow, eventsMap, nextNow);
            if (tr.cues.length > 0) {
              soundPlayer.enqueueCues(tr.cues, profile, eventsMap);
            }
            return tr.state;
          });
          return nextNow;
        });
      } else {
        const todayKey = formatDateKey(new Date(realNow));
        setSession((cur) => {
          if (cur.dateKey !== todayKey) {
            return createInitialDailySession(todayKey);
          }
          const tr = tickSession(cur, flow, eventsMap, realNow);
          if (tr.cues.length > 0) {
            soundPlayer.enqueueCues(tr.cues, profile, eventsMap);
          }
          return tr.state;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [loaded, isRehearsalActive, flow, eventsMap, profile]);

  if (!loaded) {
    return null;
  }

  const clockStr = `${String(effectiveNowDate.getHours()).padStart(2, '0')}:${String(
    effectiveNowDate.getMinutes()
  ).padStart(2, '0')}`;
  const isNightHours = effectiveNowDate.getHours() >= 20 || effectiveNowDate.getHours() < 5;

  const startMs = parseClockOnDate(activeSession.dateKey, flow.startClock);
  const deadlineMs = parseClockOnDate(activeSession.dateKey, flow.deadlineClock);
  const totalWindowMs = Math.max(60_000, deadlineMs - startMs);
  const remainToDeadlineMin = Math.ceil((deadlineMs - effectiveNowMs) / 60_000);
  const departureRatio = Math.max(0, Math.min(1, (effectiveNowMs - startMs) / totalWindowMs));

  const tomorrowKey = getTomorrowDateKey(effectiveNowDate);
  const tomorrowStatus = isSchoolDay(tomorrowKey, schedule);

  const handleStartMorning = () => {
    soundPlayer.unlockAudioOnUserGesture();
    const tr = startMorningSession(activeSession, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive);
  };

  const handleSelectEvent = (eventId: string) => {
    soundPlayer.unlockAudioOnUserGesture();
    const tr = selectEventFromBoard(activeSession, eventId, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive);
  };

  const handleCompleteEvent = (eventId: string, mode: 'from_circle' | 'quick_swipe') => {
    soundPlayer.unlockAudioOnUserGesture();
    const tr = completeEvent(activeSession, eventId, mode, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive);
  };

  const handleUndo = () => {
    const wasLastDeparted = activeSession.departedAtMs !== null && !isRehearsalActive;
    const prevCompletion = activeSession.earnedCompletionStar;
    const prevOnTime = activeSession.earnedOnTimeStar;
    const restored = undoLastCompletion(activeSession, effectiveNowMs);
    if (isRehearsalActive) {
      setRehearsalSession(restored);
    } else {
      setSession(restored);
      if (wasLastDeparted && restored.departedAtMs === null) {
        const deduct = (prevCompletion ? 1 : 0) + (prevOnTime ? 1 : 0);
        setLedger((prev) => ({
          totalEarnedStars: Math.max(0, prev.totalEarnedStars - deduct),
          availableStars: Math.max(0, prev.availableStars - deduct),
          completedDaysCount: Math.max(0, prev.completedDaysCount - 1),
          onTimeDaysCount: Math.max(0, prev.onTimeDaysCount - (prevOnTime ? 1 : 0)),
          history: prev.history.filter((h) => h.dateKey !== activeSession.dateKey),
        }));
      }
    }
  };

  const startLongPress = () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      if (screenPhase === 'morning_active') {
        setShowEmergencyBar(true);
      } else {
        setMathChallenge(createMathChallenge());
        setMathGatePurpose('admin');
      }
    }, 1800);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const openAdultGate = (purpose: 'admin' | 'tomorrow_rest') => {
    setMathChallenge(createMathChallenge());
    setMathGatePurpose(purpose);
  };

  const handleStartRehearsal = () => {
    soundPlayer.unlockAudioOnUserGesture();
    const todayKey = formatDateKey(new Date());
    const simStartMs = parseClockOnDate(todayKey, flow.startClock);
    const simSession = createInitialDailySession(todayKey, true);
    const tr = startMorningSession(simSession, flow, eventsMap, simStartMs);
    setRehearsalVirtualNowMs(simStartMs);
    setRehearsalSession(tr.state);
    soundPlayer.enqueueCues(tr.cues, profile, eventsMap);
  };

  const handleFastForwardRehearsal = (minutes: number) => {
    if (!isRehearsalActive || !rehearsalSession || rehearsalVirtualNowMs === null) return;
    const targetMs = rehearsalVirtualNowMs + minutes * 60_000;
    const tr = tickSession(rehearsalSession, flow, eventsMap, targetMs);
    setRehearsalVirtualNowMs(targetMs);
    setRehearsalSession(tr.state);
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, eventsMap);
    }
  };

  const handlePlayAfternoonStory = async () => {
    if (isPlayingStory) return;
    const story = ADVENTURE_STORIES[activeSession.assignedStoryIndex] ?? ADVENTURE_STORIES[0];
    setIsPlayingStory(true);
    await soundPlayer.playStoryTrack(story.audioKey, () => {
      setIsPlayingStory(false);
      if (isRehearsalActive) {
        setRehearsalSession((prev) => (prev ? recordStoryPlayed(prev) : null));
      } else {
        setSession((prev) => recordStoryPlayed(prev));
      }
    });
  };

  const allNonLastRequiredDone = flow.items.every((i) => {
    if (i.position === 'fixed_last') return true;
    const ev = eventsMap[i.eventId];
    if (!ev || ev.role !== 'required') return true;
    return (
      activeSession.completedRequiredIds.includes(i.eventId) ||
      activeSession.parentSkippedRequiredIds.includes(i.eventId)
    );
  });

  // Check if schedule is tighter than minFloor across remaining tasks
  const tightWarningForParent = useMemo(() => {
    if (screenPhase !== 'morning_active') return false;
    const firstPending = flow.items.find((i) => {
      const ev = eventsMap[i.eventId];
      return (
        ev?.role === 'required' &&
        !activeSession.completedRequiredIds.includes(i.eventId) &&
        !activeSession.parentSkippedRequiredIds.includes(i.eventId)
      );
    });
    if (!firstPending) return false;
    return computeEffectiveEventDurationMs({
      targetEventId: firstPending.eventId,
      nowMs: effectiveNowMs,
      dateKey: activeSession.dateKey,
      flow,
      eventsMap,
      completedRequiredIds: activeSession.completedRequiredIds,
      parentSkippedRequiredIds: activeSession.parentSkippedRequiredIds,
    }).tightBeyondFloor;
  }, [screenPhase, flow, eventsMap, activeSession, effectiveNowMs]);

  const undoAvailable =
    activeSession.undoSnapshot !== null && effectiveNowMs <= activeSession.undoSnapshot.expiresAtMs;

  const currentStory = ADVENTURE_STORIES[activeSession.assignedStoryIndex] ?? ADVENTURE_STORIES[0];

  return (
    <div
      className={`app-shell theme-${profile.visualStyle} ${
        screenPhase === 'evening_or_rest_dormant' && isNightHours ? 'night-mode' : ''
      }`}
    >
      {/* Top Status Bar */}
      <header className="top-bar">
        <div className="top-left">
          <span className="clock-badge">{clockStr}</span>
          {isRehearsalActive ? (
            <span className="rehearsal-pill">
              彩排演练中（不计星）
              <button type="button" className="rehearsal-btn" onClick={() => handleFastForwardRehearsal(1)}>
                +1分
              </button>
              <button type="button" className="rehearsal-btn" onClick={() => handleFastForwardRehearsal(3)}>
                +3分
              </button>
              <button
                type="button"
                className="rehearsal-btn"
                style={{ background: '#e58e73', color: '#fff' }}
                onClick={() => {
                  soundPlayer.stopCurrent();
                  setRehearsalSession(null);
                  setRehearsalVirtualNowMs(null);
                }}
              >
                退出彩排
              </button>
            </span>
          ) : (
            <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>
              {profile.bunnyName}陪{profile.childNickname}
            </span>
          )}
        </div>

        {screenPhase === 'morning_active' && (
          <div className="departure-bar-wrap">
            <div className="departure-bar-labels">
              <span>
                {remainToDeadlineMin > 0
                  ? `离 ${flow.deadlineClock} 校车出发还有 ${remainToDeadlineMin} 分钟`
                  : `已过 ${flow.deadlineClock} 原定出发点，做完即可出发`}
              </span>
              {tightWarningForParent && (
                <span style={{ color: '#b56a24' }}>家长提示：时间较紧，长按小锁可跳过某步</span>
              )}
            </div>
            <div className="departure-track">
              <div
                className="departure-fill"
                style={{
                  width: `${Math.round((1 - departureRatio) * 100)}%`,
                  backgroundColor:
                    remainToDeadlineMin <= 5
                      ? 'var(--accent-orange)'
                      : remainToDeadlineMin <= 12
                      ? 'var(--accent-yellow)'
                      : 'var(--accent-green)',
                }}
              />
            </div>
          </div>
        )}

        <div className="top-right">
          <span className="star-pill">⭐ {ledger.availableStars}</span>
          <button
            type="button"
            className="parent-lock-btn"
            onPointerDown={startLongPress}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onClick={() => {
              if (screenPhase !== 'morning_active') {
                openAdultGate('admin');
              }
            }}
            title="早起进行中长按 2 秒弹出应急条"
          >
            {screenPhase === 'morning_active' ? '🔒 长按2秒应急' : '⚙️ 家长设置'}
          </button>
        </div>
      </header>

      {/* Main iPad Landscape Two-Column Content */}
      <main className="landscape-main">
        {/* CASE 1: Morning Wake Ready */}
        {screenPhase === 'morning_wake_ready' && (
          <>
            <section className="left-visual-stage">
              <div className="circle-ring-container">
                <div className="inner-scene-circle" style={{ width: '92%', height: '92%' }}>
                  <DoudouBunnyScene visualStyle={profile.visualStyle} specialMode="wake_ready" />
                </div>
              </div>
            </section>
            <section className="right-action-panel">
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                早上好呀，{profile.childNickname}！
              </div>
              <div style={{ fontSize: 17, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {profile.bunnyName}还在小被窝里揉眼睛呢，快拍拍下面的大按钮叫醒它一起准备去幼儿园吧（{flow.deadlineClock} 校车准时出发）。
              </div>
              <button type="button" className="primary-huge-btn" onClick={handleStartMorning}>
                ☀️ 早安，叫醒{profile.bunnyName}开局
              </button>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center' }}>
                提示：若拍下后没听到声音，请检查平板侧边静音开关并调大音量
              </div>
            </section>
          </>
        )}

        {/* CASE 2A: Active Morning -> Board Page */}
        {screenPhase === 'morning_active' && activeSession.status === 'board' && (
          <>
            <section className="left-visual-stage">
              <div className="circle-ring-container">
                <div className="inner-scene-circle" style={{ width: '90%', height: '90%' }}>
                  <DoudouBunnyScene visualStyle={profile.visualStyle} specialMode="board_waiting" />
                </div>
              </div>
              <div style={{ marginTop: 10, fontSize: 18, fontWeight: 800, textAlign: 'center' }}>
                接下来先做哪一件呀？
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                点卡片陪着一起做；刚顺手做完的事直接点右边「✓ 已做好」
              </div>
            </section>

            <section className="right-action-panel" style={{ justifyContent: 'space-between' }}>
              {undoAvailable && (
                <div className="undo-bar">
                  <span>刚刚消掉了一项，点错了吗？</span>
                  <button type="button" className="undo-btn" onClick={handleUndo}>
                    点错了撤回
                  </button>
                </div>
              )}

              <div className="board-grid">
                {flow.items.map((item) => {
                  const ev = eventsMap[item.eventId];
                  if (!ev) return null;
                  const isDone =
                    ev.role === 'required' &&
                    (activeSession.completedRequiredIds.includes(ev.id) ||
                      activeSession.parentSkippedRequiredIds.includes(ev.id));
                  const isLockedLast = item.position === 'fixed_last' && !allNonLastRequiredDone;
                  const pausedInfo = activeSession.pausedProgressMap[ev.id];
                  const onDemandCount = activeSession.onDemandRunCount[ev.id] ?? 0;

                  return (
                    <div
                      key={ev.id}
                      className={`event-card ${isDone ? 'done-card' : ''} ${isLockedLast ? 'locked-last' : ''}`}
                    >
                      <button
                        type="button"
                        className="event-card-main-tap"
                        disabled={isDone || isLockedLast}
                        onClick={() => handleSelectEvent(ev.id)}
                      >
                        <span className="event-icon">{ev.icon}</span>
                        <div>
                          <div className="event-card-title">{ev.title}</div>
                          <div className="event-card-sub">
                            {isDone
                              ? '✓ 已完成'
                              : isLockedLast
                              ? '前面做完解锁出发'
                              : pausedInfo
                              ? '进行了一半 · 点此继续'
                              : ev.role === 'on_demand'
                              ? `按需随时点${onDemandCount > 0 ? ` (已去${onDemandCount}次)` : ''}`
                              : `预计 ${ev.plannedMin} 分钟`}
                          </div>
                        </div>
                      </button>

                      {!isDone && !isLockedLast && ev.role === 'required' && (
                        <button
                          type="button"
                          className="quick-check-btn"
                          onClick={() => handleCompleteEvent(ev.id, 'quick_swipe')}
                        >
                          ✓ 已做好
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* CASE 2B: Active Morning -> Running Circle or Celebrating */}
        {screenPhase === 'morning_active' &&
          (activeSession.status === 'running_event' || activeSession.status === 'celebrating') && (() => {
            const isCelebrating = activeSession.status === 'celebrating';
            const currentId = isCelebrating
              ? activeSession.celebratingEventId
              : activeSession.activeEvent?.eventId;
            const currentDef = currentId ? eventsMap[currentId] : undefined;
            if (!currentDef) return null;

            const snap =
              !isCelebrating && activeSession.activeEvent
                ? computeActiveCircleSnapshot(activeSession.activeEvent, currentDef, effectiveNowMs)
                : {
                    elapsedMs: 0,
                    totalMs: 1,
                    remainingMs: 0,
                    progressRatio: 1,
                    isOvertime: false,
                    colorState: 'calm_green' as const,
                    stageIndex: currentDef.stageCount - 1,
                  };

            const radius = 176;
            const circumference = 2 * Math.PI * radius;
            const remainRatio = isCelebrating ? 0 : Math.max(0, 1 - snap.progressRatio);
            const strokeDashoffset = circumference * (1 - remainRatio);
            const ringColor =
              snap.colorState === 'gentle_orange'
                ? 'var(--accent-orange)'
                : snap.colorState === 'warm_yellow'
                ? 'var(--accent-yellow)'
                : 'var(--accent-green)';

            const isLastDeparture =
              flow.items.find((i) => i.eventId === currentDef.id)?.position === 'fixed_last';
            const isLateDeparture =
              isLastDeparture &&
              activeSession.departedAtMs !== null &&
              activeSession.departedAtMs > getDeadlineEndMs(activeSession.dateKey, flow.deadlineClock);

            const stageCaption = isCelebrating
              ? currentDef.prompts.doneText
              : snap.isOvertime
              ? '计划时间到啦，做好就来拍拍我收尾吧～'
              : currentDef.stageCaptions[snap.stageIndex] ?? currentDef.prompts.startText;

            const switchableItems = flow.items.filter((i) => {
              const ev = eventsMap[i.eventId];
              if (!ev || ev.id === currentDef.id) return false;
              if (i.position === 'fixed_last' && !allNonLastRequiredDone) return false;
              if (
                ev.role === 'required' &&
                (activeSession.completedRequiredIds.includes(ev.id) ||
                  activeSession.parentSkippedRequiredIds.includes(ev.id))
              ) {
                return false;
              }
              return true;
            });

            return (
              <>
                <section className="left-visual-stage">
                  <div className="circle-ring-container">
                    <svg viewBox="0 0 380 380" className="ring-svg">
                      <circle
                        cx="190"
                        cy="190"
                        r={radius}
                        fill="none"
                        stroke="var(--bg-soft)"
                        strokeWidth="16"
                      />
                      {!isCelebrating && (
                        <circle
                          cx="190"
                          cy="190"
                          r={radius}
                          fill="none"
                          stroke={ringColor}
                          strokeWidth="16"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                        />
                      )}
                    </svg>
                    <div className="inner-scene-circle">
                      <DoudouBunnyScene
                        visualStyle={profile.visualStyle}
                        sceneId={currentDef.sceneId}
                        stageIndex={snap.stageIndex}
                        isCelebrating={isCelebrating}
                        isLateDeparture={isLateDeparture}
                      />
                    </div>
                  </div>

                  {currentDef.referencePhotoDataUrl && (
                    <div className="ref-photo-card">
                      <img src={currentDef.referencePhotoDataUrl} alt="对照图" />
                      <div className="ref-photo-tag">照着这样做好</div>
                    </div>
                  )}
                </section>

                <section className="right-action-panel" style={{ justifyContent: 'space-between' }}>
                  {!isCelebrating && switchableItems.length > 0 ? (
                    <div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 700 }}>
                        临时先做别的（当前进度自动保留）：
                      </div>
                      <div className="quick-switch-strip">
                        {switchableItems.map((it) => {
                          const ev = eventsMap[it.eventId];
                          if (!ev) return null;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              className={`switch-pill ${ev.role === 'on_demand' ? 'toilet-pill' : ''}`}
                              onClick={() => handleSelectEvent(ev.id)}
                            >
                              {ev.icon} {ev.role === 'on_demand' ? `去${ev.title}` : `先${ev.title}`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <span style={{ fontSize: 36 }}>{currentDef.icon}</span>
                      <h1 style={{ margin: 0, fontSize: 34, fontWeight: 900 }}>{currentDef.title}</h1>
                      {activeSession.activeEvent?.isPausedByParent && (
                        <span className="rehearsal-pill">已暂停</span>
                      )}
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.45, color: 'var(--text-main)' }}>
                      {stageCaption}
                    </div>
                    {currentDef.prompts.checklistNote && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '10px 14px',
                          borderRadius: 14,
                          background: 'var(--bg-soft)',
                          fontWeight: 800,
                          fontSize: 17,
                        }}
                      >
                        💡 {currentDef.prompts.checklistNote}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {undoAvailable && (
                      <div className="undo-bar">
                        <span>刚刚拍完了，点错了吗？</span>
                        <button type="button" className="undo-btn" onClick={handleUndo}>
                          点错了撤回
                        </button>
                      </div>
                    )}

                    {!isCelebrating ? (
                      <button
                        type="button"
                        className="primary-huge-btn green-btn"
                        onClick={() => handleCompleteEvent(currentDef.id, 'from_circle')}
                      >
                        ✓ {currentDef.actionButtonLabel}
                      </button>
                    ) : (
                      <div
                        style={{
                          minHeight: 98,
                          borderRadius: 26,
                          background: '#eef9f1',
                          border: '2px solid #b6e3c4',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 24,
                          fontWeight: 800,
                          color: '#2e7d4b',
                        }}
                      >
                        🌟 做得真棒！
                      </div>
                    )}
                  </div>
                </section>
              </>
            );
          })()}

        {/* CASE 3: Daytime Dormant (At Kindergarten) */}
        {screenPhase === 'daytime_dormant' && (
          <>
            <section className="left-visual-stage">
              <div className="circle-ring-container">
                <div className="inner-scene-circle" style={{ width: '90%', height: '90%' }}>
                  <DoudouBunnyScene
                    visualStyle={profile.visualStyle}
                    specialMode={activeSession.storyUnlocked ? 'daytime_school_dormant' : 'home_rest_late'}
                  />
                </div>
              </div>
            </section>
            <section className="right-action-panel">
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                {activeSession.storyUnlocked
                  ? `${profile.bunnyName}也去上幼儿园啦！`
                  : `${profile.bunnyName}今天在家安静看书休息`}
              </div>
              <div style={{ fontSize: 17, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                {activeSession.storyUnlocked
                  ? activeSession.storyPlayCount >= 2
                    ? '今天的森林幼儿园探险故事已经听完啦，明天早上准时出发还有新见闻哦！'
                    : `今天早上准时出发获得了 2 颗星！下午放学后（${flow.storyWindowStartClock}～${flow.storyWindowEndClock}）回来听${profile.bunnyName}讲今天的探险见闻吧。`
                  : '今天早上已经完成早起任务获得 1 颗鼓励星，明天我们早一点一起赶校车去探险！'}
              </div>
            </section>
          </>
        )}

        {/* CASE 4: Afternoon Story Reward Window (16:30–19:30, max 2 plays) */}
        {screenPhase === 'afternoon_story_ready' && (
          <>
            <section className="left-visual-stage">
              <div className="circle-ring-container">
                <div className="inner-scene-circle" style={{ width: '90%', height: '90%' }}>
                  <DoudouBunnyScene visualStyle={profile.visualStyle} specialMode="afternoon_story" />
                </div>
              </div>
            </section>
            <section className="right-action-panel">
              <div style={{ fontSize: 15, fontWeight: 800, color: '#c98218' }}>
                🌟 今日准时出发奖励 · 森林幼儿园来信
              </div>
              <div style={{ fontSize: 28, fontWeight: 900 }}>《{currentStory.title}》</div>
              <div style={{ fontSize: 16, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                只用小耳朵听就好啦（还可听 {2 - activeSession.storyPlayCount} 次，听完自动休眠护眼）。
              </div>
              <button
                type="button"
                className="primary-huge-btn"
                disabled={isPlayingStory}
                onClick={() => void handlePlayAfternoonStory()}
              >
                {isPlayingStory ? '🔊 正在讲探险故事…' : '🎧 听今天 30 秒探险故事'}
              </button>
            </section>
          </>
        )}

        {/* CASE 5: Evening / Holiday / Weekend Dormant */}
        {screenPhase === 'evening_or_rest_dormant' && (
          <>
            <section className="left-visual-stage">
              <div className="circle-ring-container">
                <div className="inner-scene-circle" style={{ width: '90%', height: '90%' }}>
                  <DoudouBunnyScene
                    visualStyle={profile.visualStyle}
                    specialMode={isNightHours ? 'night_sleep' : 'home_rest_late'}
                  />
                </div>
              </div>
            </section>
            <section className="right-action-panel">
              <div style={{ fontSize: 28, fontWeight: 800 }}>
                {isNightHours ? `嘘，${profile.bunnyName}安心休息啦` : `今天休息不上学，好好放松吧`}
              </div>
              <div style={{ fontSize: 16, opacity: 0.82, lineHeight: 1.6 }}>
                明天（{tomorrowKey}）状态：
                <strong>
                  {tomorrowStatus.isSchoolDay
                    ? `上学日（${flow.startClock} 早安开局 · ${tomorrowStatus.reason}）`
                    : `休息免打扰（跳过早起 · ${tomorrowStatus.reason}）`}
                </strong>
                {tomorrowStatus.calendarExpiredWarning && '（内置节假日日历年份已到期，请手动确认）'}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openAdultGate('tomorrow_rest')}
                >
                  {schedule.manualRestDates.includes(tomorrowKey)
                    ? '恢复明天上学早起'
                    : '明天休息一天（生病/请假跳过早起）'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openAdultGate('admin')}
                >
                  家长设置与试跑彩排
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      {/* First-Time 1-Minute Setup Modal */}
      {!profile.hasCompletedOnboarding && (
        <OnboardingModal
          profile={profile}
          flow={flow}
          wakeLockSupported={wakeLock.supported}
          onComplete={(nextProfile, nextFlow) => {
            setProfile(nextProfile);
            setFlow(nextFlow);
          }}
        />
      )}

      {/* Quick 2-Second Parent Emergency Bar during active morning */}
      {showEmergencyBar && (
        <div className="modal-backdrop" onClick={() => setShowEmergencyBar(false)}>
          <div className="modal-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>家长早间快捷应急</h3>
              <button type="button" className="btn-secondary" onClick={() => setShowEmergencyBar(false)}>
                关闭
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {activeSession.status === 'running_event' && activeSession.activeEvent && (
                <>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => {
                      const next = parentAddTwoMinutes(activeSession, effectiveNowMs);
                      if (isRehearsalActive) setRehearsalSession(next);
                      else setSession(next);
                      setShowEmergencyBar(false);
                    }}
                  >
                    当前事件 +2 分钟
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      const next = parentTogglePause(activeSession, effectiveNowMs);
                      if (isRehearsalActive) setRehearsalSession(next);
                      else setSession(next);
                      setShowEmergencyBar(false);
                    }}
                  >
                    {activeSession.activeEvent.isPausedByParent ? '继续当前计时' : '暂停当前计时'}
                  </button>
                  {eventsMap[activeSession.activeEvent.eventId]?.role === 'required' &&
                    flow.items.find((i) => i.eventId === activeSession.activeEvent?.eventId)?.position !==
                      'fixed_last' && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const next = parentSkipEvent(
                            activeSession,
                            activeSession.activeEvent!.eventId,
                            flow,
                            effectiveNowMs
                          );
                          if (isRehearsalActive) setRehearsalSession(next);
                          else setSession(next);
                          setShowEmergencyBar(false);
                        }}
                      >
                        跳过当前事件（如早点带路上吃）
                      </button>
                    )}
                </>
              )}

              {activeSession.completedRequiredIds.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    const next = parentRestoreCompletedEvent(activeSession, cid, effectiveNowMs);
                    if (isRehearsalActive) setRehearsalSession(next);
                    else setSession(next);
                    setShowEmergencyBar(false);
                  }}
                >
                  恢复误消：{eventsMap[cid]?.title ?? cid}
                </button>
              ))}

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  soundPlayer.stopCurrent();
                  const next = parentAbortSession(activeSession);
                  if (isRehearsalActive) setRehearsalSession(next);
                  else setSession(next);
                  setShowEmergencyBar(false);
                }}
              >
                提前结束今日流程
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setShowEmergencyBar(false);
                  openAdultGate('admin');
                }}
              >
                打开家长完整后台…
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adult 2-Digit Addition Verification Gate (blocks 5-6yo kids from editing stars/settings) */}
      {mathGatePurpose && (
        <div className="modal-backdrop" onClick={() => setMathGatePurpose(null)}>
          <div className="modal-box" style={{ maxWidth: 420, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>家长确认</h3>
            <p style={{ color: '#7c6a63', fontSize: 14 }}>
              请点选正确结果（防止小朋友误改设置）：
            </p>
            <div style={{ fontSize: 30, fontWeight: 900, margin: '14px 0 18px' }}>
              {mathChallenge.a} + {mathChallenge.b} = ?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {mathChallenge.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: 20, padding: '12px 0' }}
                  onClick={() => {
                    if (opt === mathChallenge.answer) {
                      const purpose = mathGatePurpose;
                      setMathGatePurpose(null);
                      if (purpose === 'admin') {
                        setShowAdminModal(true);
                      } else if (purpose === 'tomorrow_rest') {
                        const isRest = schedule.manualRestDates.includes(tomorrowKey);
                        setSchedule({
                          ...schedule,
                          manualRestDates: isRest
                            ? schedule.manualRestDates.filter((d) => d !== tomorrowKey)
                            : [...schedule.manualRestDates, tomorrowKey],
                          manualSchoolDates: schedule.manualSchoolDates.filter((d) => d !== tomorrowKey),
                        });
                      }
                    } else {
                      setMathChallenge(createMathChallenge());
                    }
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full Parent Settings & Rehearsal & Wishes & Backup Modal */}
      {showAdminModal && (
        <ParentAdminModal
          bundle={{
            profile,
            events,
            flow,
            schedule,
            ledger,
            wishes,
            dailySession: session,
          }}
          now={effectiveNowDate}
          onSaveProfile={setProfile}
          onSaveEventsAndFlow={(nextEvents, nextFlow) => {
            setEvents(nextEvents);
            setFlow(nextFlow);
          }}
          onSaveSchedule={setSchedule}
          onSaveWishesAndLedger={(nextWishes, nextLedger) => {
            setWishes(nextWishes);
            setLedger(nextLedger);
          }}
          onImportBundle={(restored) => {
            setProfile(restored.profile);
            setEvents(restored.events);
            setFlow(restored.flow);
            setSchedule(restored.schedule);
            setLedger(restored.ledger);
            setWishes(restored.wishes);
            if (restored.dailySession) {
              setSession(restored.dailySession);
            }
          }}
          onStartRehearsal={handleStartRehearsal}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
};
