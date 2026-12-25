import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChildProfile,
  DailySessionState,
  EventDefinition,
  EventIconId,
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
import type { SpecialSceneMode } from './art/sceneManifest';
import {
  AudioStoryIcon,
  BusBadgeIcon,
  MinimalLockIcon,
  PlumpStarIcon,
  SoftCheckCircleIcon,
  SoftEventIcon,
} from './components/SoftIcons';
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

function inferIconId(ev: Partial<EventDefinition>): EventIconId {
  if (ev.iconId) return ev.iconId;
  switch (ev.sceneId) {
    case 'bed_wakeup':
      return 'sun_wake';
    case 'wardrobe_dress':
      return 'cardigan_dress';
    case 'sink_wash':
      return 'toothbrush_wash';
    case 'toilet_sit':
      return 'waterdrop_toilet';
    case 'table_breakfast':
      return 'porridge_breakfast';
    case 'door_shoes':
      return 'backpack_shoes';
    default:
      return 'sparkle_custom';
  }
}

function normalizeEvents(list: EventDefinition[]): EventDefinition[] {
  return list.map((ev) => ({
    ...ev,
    iconId: inferIconId(ev),
  }));
}

function normalizeProfile(raw: Partial<ChildProfile>): ChildProfile {
  return {
    childNickname: raw.childNickname || DEFAULT_PROFILE.childNickname,
    bunnyName: raw.bunnyName || DEFAULT_PROFILE.bunnyName,
    hasCompletedOnboarding: Boolean(raw.hasCompletedOnboarding),
    hasConfirmedSoundTest: Boolean(raw.hasConfirmedSoundTest),
    nicknameAudioId: raw.nicknameAudioId ?? null,
  };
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
        setProfile(normalizeProfile(saved.profile));
        setEvents(normalizeEvents(saved.events));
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

  const clockStr = `${String(effectiveNowDate.getHours()).padStart(2, '0')}:${String(
    effectiveNowDate.getMinutes()
  ).padStart(2, '0')}`;
  const isNightHours = effectiveNowDate.getHours() >= 20 || effectiveNowDate.getHours() < 5;
  const isNightShell = screenPhase === 'evening_or_rest_dormant' && isNightHours;

  const startMs = parseClockOnDate(activeSession.dateKey, flow.startClock);
  const deadlineMs = parseClockOnDate(activeSession.dateKey, flow.deadlineClock);
  const totalWindowMs = Math.max(60_000, deadlineMs - startMs);
  const remainToDeadlineMin = Math.ceil((deadlineMs - effectiveNowMs) / 60_000);
  const departureRatio = Math.max(0, Math.min(1, (effectiveNowMs - startMs) / totalWindowMs));

  const tomorrowKey = getTomorrowDateKey(effectiveNowDate);
  const tomorrowStatus = isSchoolDay(tomorrowKey, schedule);

  const allNonLastRequiredDone = flow.items.every((i) => {
    if (i.position === 'fixed_last') return true;
    const ev = eventsMap[i.eventId];
    if (!ev || ev.role !== 'required') return true;
    return (
      activeSession.completedRequiredIds.includes(i.eventId) ||
      activeSession.parentSkippedRequiredIds.includes(i.eventId)
    );
  });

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

  if (!loaded) {
    return null;
  }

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

  const undoAvailable =
    activeSession.undoSnapshot !== null && effectiveNowMs <= activeSession.undoSnapshot.expiresAtMs;
  const currentStory = ADVENTURE_STORIES[activeSession.assignedStoryIndex] ?? ADVENTURE_STORIES[0];

  // Compute running event data once so full-bleed backdrop and right island stay perfectly synced
  const isRunningOrCelebrating =
    screenPhase === 'morning_active' &&
    (activeSession.status === 'running_event' || activeSession.status === 'celebrating');
  const isCelebrating = activeSession.status === 'celebrating';
  const currentEventId = isCelebrating
    ? activeSession.celebratingEventId
    : activeSession.activeEvent?.eventId;
  const currentEventDef = currentEventId ? eventsMap[currentEventId] : undefined;

  const runningSnap =
    isRunningOrCelebrating && !isCelebrating && activeSession.activeEvent && currentEventDef
      ? computeActiveCircleSnapshot(activeSession.activeEvent, currentEventDef, effectiveNowMs)
      : currentEventDef
      ? {
          elapsedMs: 0,
          totalMs: 1,
          remainingMs: 0,
          progressRatio: 1,
          isOvertime: false,
          colorState: 'calm_green' as const,
          stageIndex: currentEventDef.stageCount - 1,
        }
      : null;

  const isLastDeparture =
    Boolean(currentEventDef) &&
    flow.items.find((i) => i.eventId === currentEventDef?.id)?.position === 'fixed_last';
  const isLateDeparture =
    isLastDeparture &&
    activeSession.departedAtMs !== null &&
    activeSession.departedAtMs > getDeadlineEndMs(activeSession.dateKey, flow.deadlineClock);

  // Resolve full-bleed plush stage props for the current screen phase
  let specialSceneMode: SpecialSceneMode | undefined;
  if (screenPhase === 'morning_wake_ready') {
    specialSceneMode = 'wake_ready';
  } else if (screenPhase === 'morning_active' && activeSession.status === 'board') {
    specialSceneMode = 'board_waiting';
  } else if (screenPhase === 'daytime_dormant') {
    specialSceneMode = activeSession.storyUnlocked ? 'daytime_school_dormant' : 'home_rest_late';
  } else if (screenPhase === 'afternoon_story_ready') {
    specialSceneMode = 'afternoon_story';
  } else if (screenPhase === 'evening_or_rest_dormant') {
    specialSceneMode = isNightHours ? 'night_sleep' : 'home_rest_late';
  }

  const switchableItems =
    isRunningOrCelebrating && !isCelebrating && currentEventDef
      ? flow.items.filter((i) => {
          const ev = eventsMap[i.eventId];
          if (!ev || ev.id === currentEventDef.id) return false;
          if (i.position === 'fixed_last' && !allNonLastRequiredDone) return false;
          if (
            ev.role === 'required' &&
            (activeSession.completedRequiredIds.includes(ev.id) ||
              activeSession.parentSkippedRequiredIds.includes(ev.id))
          ) {
            return false;
          }
          return true;
        })
      : [];

  return (
    <div className={`theater-shell ${isNightShell ? 'is-night' : ''}`}>
      {/* Full-Bleed Soft-Light Plush Dollhouse Backdrop */}
      <DoudouBunnyScene
        sceneId={currentEventDef?.sceneId}
        stageIndex={runningSnap?.stageIndex ?? 0}
        isCelebrating={isCelebrating}
        isLateDeparture={isLateDeparture}
        specialMode={isRunningOrCelebrating ? undefined : specialSceneMode}
        isNightDim={isNightShell}
      />

      {/* Optional Home Standard Reference Photo Polaroid on Left Stage */}
      {isRunningOrCelebrating && currentEventDef?.referencePhotoDataUrl && (
        <div className="floating-ref-polaroid">
          <img src={currentEventDef.referencePhotoDataUrl} alt="照着这样做好" />
          <div className="floating-ref-caption">照着这样做好</div>
        </div>
      )}

      {/* Floating Minimal Glass Top HUD */}
      <header className="floating-top-hud">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="hud-capsule">
            <BusBadgeIcon size={20} />
            <span>{clockStr}</span>
            {screenPhase === 'morning_active' ? (
              <>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                  {remainToDeadlineMin > 0
                    ? `离 ${flow.deadlineClock} 出发还有 ${remainToDeadlineMin} 分`
                    : `已过 ${flow.deadlineClock} · 做完出发`}
                </span>
                <div className="hud-bus-track" aria-hidden="true">
                  <div
                    className="hud-bus-fill"
                    style={{
                      width: `${Math.round((1 - departureRatio) * 100)}%`,
                      backgroundColor:
                        remainToDeadlineMin <= 5
                          ? 'var(--orange-ring)'
                          : remainToDeadlineMin <= 12
                          ? 'var(--amber-ring)'
                          : 'var(--sage-bottom)',
                    }}
                  />
                </div>
                {tightWarningForParent && (
                  <span style={{ fontSize: 12, color: '#b56a24', fontWeight: 800 }}>
                    时间紧 · 长按锁可调
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                {profile.bunnyName}陪{profile.childNickname}
              </span>
            )}
          </div>

          {isRehearsalActive && (
            <div className="rehearsal-capsule">
              <span>彩排演练中</span>
              <button
                type="button"
                className="rehearsal-chip-btn"
                onClick={() => handleFastForwardRehearsal(1)}
              >
                +1分
              </button>
              <button
                type="button"
                className="rehearsal-chip-btn"
                onClick={() => handleFastForwardRehearsal(3)}
              >
                +3分
              </button>
              <button
                type="button"
                className="rehearsal-chip-btn"
                style={{ background: '#de6885', color: '#fff' }}
                onClick={() => {
                  soundPlayer.stopCurrent();
                  setRehearsalSession(null);
                  setRehearsalVirtualNowMs(null);
                }}
              >
                退出
              </button>
            </div>
          )}
        </div>

        <div className="hud-right-cluster">
          <div className="star-capsule" aria-label={`当前共有 ${ledger.availableStars} 颗星星`}>
            <PlumpStarIcon size={18} />
            <span>{ledger.availableStars}</span>
          </div>
          <button
            type="button"
            className="lock-orb-btn"
            onPointerDown={startLongPress}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onClick={() => {
              if (screenPhase !== 'morning_active') {
                openAdultGate('admin');
              }
            }}
            title="早起进行中长按 2 秒弹出家长应急条"
          >
            <MinimalLockIcon size={15} />
            <span>{screenPhase === 'morning_active' ? '长按2秒' : '家长'}</span>
          </button>
        </div>
      </header>

      {/* Right Frosted Cream Floating Island */}
      <main className="frosted-island">
        {/* CASE 1: Morning Wake Ready */}
        {screenPhase === 'morning_wake_ready' && (
          <>
            <div className="quilted-dial-center">
              <div
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 24,
                  background: 'rgba(255, 245, 224, 0.92)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: 'inset 0 2px 6px rgba(212, 162, 74, 0.16)',
                }}
              >
                <SoftEventIcon iconId="sun_wake" size={44} />
              </div>
              <h1 style={{ margin: '6px 0 2px', fontSize: 30, fontWeight: 900, color: 'var(--text-primary)' }}>
                早上好，{profile.childNickname}
              </h1>
              <p className="companion-caption" style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 700 }}>
                {profile.bunnyName}还在小被窝里揉眼睛呢，走过来拍拍大按钮叫醒它，一起赶 {flow.deadlineClock} 的幼儿园校车吧。
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="tactile-silicone-btn rose-btn"
                onClick={handleStartMorning}
              >
                <SoftEventIcon iconId="sun_wake" size={28} />
                <span>叫醒{profile.bunnyName}开局</span>
              </button>
              <div style={{ fontSize: 12.5, color: 'var(--text-soft)', textAlign: 'center', fontWeight: 700 }}>
                若未听到声音，请检查平板侧边静音键并调大音量
              </div>
            </div>
          </>
        )}

        {/* CASE 2A: Active Morning -> Board Page */}
        {screenPhase === 'morning_active' && activeSession.status === 'board' && (
          <>
            <div style={{ marginBottom: 10 }}>
              <h1 style={{ margin: '0 0 4px', fontSize: 25, fontWeight: 900, color: 'var(--text-primary)' }}>
                接下来先做哪一件？
              </h1>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 700 }}>
                点卡片陪{profile.bunnyName}一起做，顺手做完的点右边「已做好」
              </div>
            </div>

            {undoAvailable && (
              <div className="undo-cushion" style={{ marginBottom: 10 }}>
                <span>刚刚消掉了一项，点错了吗？</span>
                <button type="button" className="undo-pill-btn" onClick={handleUndo}>
                  点错了撤回
                </button>
              </div>
            )}

            <div className="soft-board-list" style={{ flex: 1 }}>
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
                    className={`soft-task-pillow ${isDone ? 'is-done' : ''} ${isLockedLast ? 'is-locked' : ''}`}
                  >
                    <button
                      type="button"
                      className="pillow-main-btn"
                      disabled={isDone || isLockedLast}
                      onClick={() => handleSelectEvent(ev.id)}
                    >
                      <div className="pillow-icon-well">
                        <SoftEventIcon iconId={ev.iconId} size={26} />
                      </div>
                      <div>
                        <div className="pillow-title">{ev.title}</div>
                        <div className="pillow-sub">
                          {isDone
                            ? '已完成'
                            : isLockedLast
                            ? '前面做完后解锁出发'
                            : pausedInfo
                            ? '进行了一半 · 点此继续'
                            : ev.role === 'on_demand'
                            ? `按需随时点${onDemandCount > 0 ? ` · 已去 ${onDemandCount} 次` : ''}`
                            : `预计 ${ev.plannedMin} 分钟`}
                        </div>
                      </div>
                    </button>

                    {!isDone && !isLockedLast && ev.role === 'required' && (
                      <button
                        type="button"
                        className="pillow-quick-done-btn"
                        onClick={() => handleCompleteEvent(ev.id, 'quick_swipe')}
                      >
                        已做好
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* CASE 2B: Active Morning -> Running Circle or Celebrating */}
        {isRunningOrCelebrating && currentEventDef && runningSnap && (() => {
          const radius = 88;
          const circumference = 2 * Math.PI * radius;
          const remainRatio = isCelebrating ? 0 : Math.max(0, 1 - runningSnap.progressRatio);
          const strokeDashoffset = circumference * (1 - remainRatio);
          const ringColor =
            runningSnap.colorState === 'gentle_orange'
              ? 'var(--orange-ring)'
              : runningSnap.colorState === 'warm_yellow'
              ? 'var(--amber-ring)'
              : 'var(--sage-bottom)';

          const remainMinsCeil = Math.max(1, Math.ceil(runningSnap.remainingMs / 60_000));
          const dialSubText = isCelebrating
            ? '这一步完成啦'
            : activeSession.activeEvent?.isPausedByParent
            ? '家长已暂停'
            : currentEventDef.role === 'on_demand'
            ? '慢慢来 · 不催促'
            : runningSnap.isOvertime
            ? '可以准备收尾啦'
            : `预计还剩 ${remainMinsCeil} 分钟`;

          const stageCaption = isCelebrating
            ? currentEventDef.prompts.doneText
            : runningSnap.isOvertime
            ? '计划时间到啦，做好就来拍拍大按钮收尾吧～'
            : currentEventDef.stageCaptions[runningSnap.stageIndex] ?? currentEventDef.prompts.startText;

          return (
            <>
              {/* Quiet Fabric Switch Tags (Zero Animation on Switch) */}
              {!isCelebrating && switchableItems.length > 0 ? (
                <div className="soft-switch-row">
                  {switchableItems.map((it) => {
                    const ev = eventsMap[it.eventId];
                    if (!ev) return null;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className={`soft-fabric-tag ${ev.role === 'on_demand' ? 'toilet-tag' : ''}`}
                        onClick={() => handleSelectEvent(ev.id)}
                      >
                        <SoftEventIcon iconId={ev.iconId} size={17} />
                        <span>{ev.role === 'on_demand' ? `去${ev.title}` : `先${ev.title}`}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div />
              )}

              {/* Quilted Silicone Progress Dial & Stage Caption */}
              <div className="quilted-dial-center">
                <div className="quilted-dial-svg-wrap">
                  <svg
                    viewBox="0 0 208 208"
                    style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    <circle
                      cx="104"
                      cy="104"
                      r={radius}
                      fill="none"
                      stroke="rgba(206, 186, 166, 0.34)"
                      strokeWidth="15"
                    />
                    {!isCelebrating && (
                      <circle
                        cx="104"
                        cy="104"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="15"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                      />
                    )}
                  </svg>
                  <div className="dial-inner-content">
                    <SoftEventIcon iconId={currentEventDef.iconId} size={32} />
                    <div className="dial-title">{currentEventDef.title}</div>
                    <div className="dial-sub">{dialSubText}</div>
                  </div>
                </div>

                <div className="companion-caption">{stageCaption}</div>

                {currentEventDef.prompts.checklistNote && (
                  <div className="checklist-callout">{currentEventDef.prompts.checklistNote}</div>
                )}
              </div>

              {/* Bottom Tactile Silicone Primary Push Button */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {undoAvailable && (
                  <div className="undo-cushion">
                    <span>刚刚拍完了，点错了吗？</span>
                    <button type="button" className="undo-pill-btn" onClick={handleUndo}>
                      点错了撤回
                    </button>
                  </div>
                )}

                {!isCelebrating ? (
                  <button
                    type="button"
                    className="tactile-silicone-btn"
                    onClick={() => handleCompleteEvent(currentEventDef.id, 'from_circle')}
                  >
                    <SoftCheckCircleIcon size={28} />
                    <span>{currentEventDef.actionButtonLabel}</span>
                  </button>
                ) : (
                  <div
                    style={{
                      minHeight: 76,
                      borderRadius: 26,
                      background: 'rgba(235, 249, 239, 0.96)',
                      border: '2px solid #b4e2c2',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      fontSize: 23,
                      fontWeight: 900,
                      color: '#2e7d4b',
                    }}
                  >
                    <PlumpStarIcon size={26} />
                    <span>做得真棒！</span>
                  </div>
                )}
              </div>
            </>
          );
        })()}

        {/* CASE 3: Daytime Dormant (At Kindergarten, Anti-Addiction Lock) */}
        {screenPhase === 'daytime_dormant' && (
          <>
            <div className="quilted-dial-center">
              <div
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 22,
                  background: 'rgba(255, 246, 226, 0.92)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BusBadgeIcon size={38} />
              </div>
              <h1 style={{ margin: '6px 0 4px', fontSize: 27, fontWeight: 900 }}>
                {activeSession.storyUnlocked
                  ? `${profile.bunnyName}也去上幼儿园啦`
                  : `${profile.bunnyName}今天在家安静看书`}
              </h1>
              <p className="companion-caption" style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 700 }}>
                {activeSession.storyUnlocked
                  ? activeSession.storyPlayCount >= 2
                    ? '今天的森林幼儿园探险故事听完啦，明天早上准时出发还有新故事哦！'
                    : `今天早上准时出发拿到了 2 颗星星！下午放学后（${flow.storyWindowStartClock}～${flow.storyWindowEndClock}）回来听${profile.bunnyName}讲今天的探险见闻吧。`
                  : '今天早上已经完成早起任务拿到 1 颗鼓励星，明天我们早一点一起赶校车去探险！'}
              </p>
            </div>

            <div
              style={{
                padding: '12px 16px',
                borderRadius: 18,
                background: 'rgba(246, 237, 226, 0.72)',
                textAlign: 'center',
                fontSize: 13.5,
                fontWeight: 800,
                color: 'var(--text-secondary)',
              }}
            >
              白天休息时段，屏幕保持安静护眼
            </div>
          </>
        )}

        {/* CASE 4: Afternoon Story Reward Window (16:30–19:30, max 2 plays) */}
        {screenPhase === 'afternoon_story_ready' && (
          <>
            <div className="quilted-dial-center">
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: 'rgba(255, 241, 206, 0.9)',
                  color: '#9c6414',
                  fontSize: 13.5,
                  fontWeight: 900,
                }}
              >
                <PlumpStarIcon size={16} />
                <span>今日准时出发奖励 · 森林幼儿园来信</span>
              </div>
              <h1 style={{ margin: '8px 0 4px', fontSize: 28, fontWeight: 900 }}>
                《{currentStory.title}》
              </h1>
              <p className="companion-caption" style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 700 }}>
                只用小耳朵听就好啦（还可听 {2 - activeSession.storyPlayCount} 次，听完自动休眠护眼）。
              </p>
            </div>

            <button
              type="button"
              className="tactile-silicone-btn rose-btn"
              disabled={isPlayingStory}
              onClick={() => void handlePlayAfternoonStory()}
            >
              <AudioStoryIcon size={26} />
              <span>{isPlayingStory ? '正在讲探险故事…' : '听今天 30 秒探险故事'}</span>
            </button>
          </>
        )}

        {/* CASE 5: Evening / Holiday / Weekend Dormant */}
        {screenPhase === 'evening_or_rest_dormant' && (
          <>
            <div className="quilted-dial-center">
              <h1 style={{ margin: '0 0 6px', fontSize: 27, fontWeight: 900 }}>
                {isNightHours ? `嘘，${profile.bunnyName}安心睡着啦` : '今天休息不上学'}
              </h1>
              <p className="companion-caption" style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 700 }}>
                明天（{tomorrowKey}）：
                {tomorrowStatus.isSchoolDay
                  ? `上学日 · ${flow.startClock} 早安开局（${tomorrowStatus.reason}）`
                  : `休息免打扰 · 跳过早起（${tomorrowStatus.reason}）`}
                {tomorrowStatus.calendarExpiredWarning ? '（内置日历年份已到期，请手动确认）' : ''}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openAdultGate('tomorrow_rest')}
              >
                {schedule.manualRestDates.includes(tomorrowKey)
                  ? '恢复明天上学早起'
                  : '明天休息一天'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openAdultGate('admin')}
              >
                家长设置与试跑彩排
              </button>
            </div>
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
            setProfile(normalizeProfile(restored.profile));
            setEvents(normalizeEvents(restored.events));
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
