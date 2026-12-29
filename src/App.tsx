import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChildProfile,
  DailySessionState,
  EventDefinition,
  FlowDefinition,
  GardenGuestId,
  ScheduleOverrideConfig,
  StarLedger,
  WishItem,
} from './core/types';
import {
  ADVENTURE_STORIES,
  BREAKFAST_VARIANTS,
  DEFAULT_EVENTS,
  DEFAULT_GARDEN_GUEST_ID,
  DEFAULT_MORNING_FLOW,
  DEFAULT_PROFILE,
  DEFAULT_SCHEDULE_OVERRIDE,
  DEFAULT_STAR_LEDGER,
  DEFAULT_WISHES,
  GARDEN_GUEST_BY_ID,
  getEventMusicTitle,
  OUTFIT_VARIANTS,
  resolveEventStageCaption,
} from './core/defaults';
import {
  createSafeFallbackBundle,
  normalizeEvents,
  normalizeProfile,
  normalizeWishes,
  validateAndNormalizeBundle,
} from './core/bundleValidation';
import {
  formatChineseDateLabel,
  formatDateKey,
  getDeadlineEndMs,
  getTomorrowDateKey,
  isSchoolDay,
  parseClockOnDate,
} from './core/holidayCalendar';
import {
  computeActiveCircleSnapshot,
  computeEffectiveEventDurationMs,
  isFlowItemEnabled,
} from './core/timeEngine';
import {
  completeEvent,
  createInitialDailySession,
  cycleRehearsalGuest,
  cycleRehearsalVariants,
  markRewardPlayCompleted,
  parentAbortSession,
  parentAddTwoMinutes,
  parentRestoreCompletedEvent,
  parentSkipEvent,
  parentTogglePause,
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
  type Transition,
} from './core/sessionEngine';
import { DoudouBunnyScene } from './art/DoudouBunnyScene';
import type { PatCommand, SpecialSceneMode } from './art/bunny/types';
import {
  AlertCircleIcon,
  AudioStoryIcon,
  BackBoardIcon,
  BoardDoneCheckIcon,
  BusBadgeIcon,
  ChevronRightIcon,
  MinimalLockIcon,
  PlumpStarIcon,
  SoftCheckCircleIcon,
  SoftEventIcon,
  SoftMusicNoteIcon,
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
  const [showWishProgress, setShowWishProgress] = useState(false);
  const [mathGatePurpose, setMathGatePurpose] = useState<'admin' | 'tomorrow_toggle' | null>(null);
  const [mathChallenge, setMathChallenge] = useState<MathChallenge>(() => createMathChallenge());
  const [mathError, setMathError] = useState<string | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [activeStoryKey, setActiveStoryKey] = useState<string | null>(null);
  const [isHoldingLock, setIsHoldingLock] = useState(false);
  const [isEventMusicMuted, setIsEventMusicMuted] = useState(false);
  const [homeToast, setHomeToast] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [patCommand, setPatCommand] = useState<PatCommand | null>(null);
  const [alertPulseId, setAlertPulseId] = useState(0);
  const [rewardPlayPhase, setRewardPlayPhase] = useState<'idle' | 'entering' | 'playing'>('idle');
  const [rewardPlaySecLeft, setRewardPlaySecLeft] = useState(0);
  const [rehearsalGuestId, setRehearsalGuestId] = useState<GardenGuestId>(DEFAULT_GARDEN_GUEST_ID);

  const longPressTimerRef = useRef<number | null>(null);
  const homeToastTimerRef = useRef<number | null>(null);
  const patSeqRef = useRef(0);
  const patHandToggleRef = useRef(false);

  const isRehearsalActive = rehearsalSession !== null && rehearsalVirtualNowMs !== null;
  const effectiveNowMs = isRehearsalActive ? rehearsalVirtualNowMs : wallNowMs;
  const effectiveNowDate = useMemo(() => new Date(effectiveNowMs), [effectiveNowMs]);
  const activeSession = isRehearsalActive ? rehearsalSession : session;

  const eventsMap = useMemo(
    () => Object.fromEntries(events.map((e) => [e.id, e])),
    [events]
  );

  const enabledFlowItems = useMemo(
    () => flow.items.filter(isFlowItemEnabled),
    [flow.items]
  );

  const screenPhase = resolveScreenPhase(effectiveNowDate, activeSession, flow, schedule);
  const wakeLock = useScreenWakeLock(screenPhase === 'morning_active');
  const displayNickname = profile.childNickname.trim() || '宝贝';

  const flashHome = (msg: string) => {
    setHomeToast(msg);
    if (homeToastTimerRef.current) clearTimeout(homeToastTimerRef.current);
    homeToastTimerRef.current = window.setTimeout(() => setHomeToast(null), 2600);
  };

  const triggerButtonPat = (
    e: React.MouseEvent<HTMLElement>,
    mode: 'alternate' | 'both' = 'alternate'
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = rect.width > 0 ? rect.left + rect.width * 0.5 : e.clientX;
    const clientY = rect.height > 0 ? rect.top + rect.height * 0.5 : e.clientY;
    let kind: 'left' | 'right' | 'both';
    if (mode === 'both') {
      kind = 'both';
    } else {
      patHandToggleRef.current = !patHandToggleRef.current;
      kind = patHandToggleRef.current ? 'left' : 'right';
    }
    patSeqRef.current += 1;
    setPatCommand({ id: patSeqRef.current, clientX, clientY, kind });
  };

  const maybePulseAlertForCues = (cues: Transition['cues'], activeEventId?: string) => {
    if (activeEventId === 'toilet') return;
    const shouldPulse = cues.some(
      (c) =>
        (c.kind === 'event_prompt' && c.slot === 'lastMin' && c.eventId !== 'toilet') ||
        (c.kind === 'system_cue' &&
          (c.cueKey === 'deadline_10m' ||
            c.cueKey === 'deadline_5m' ||
            c.cueKey === 'overtime_first' ||
            c.cueKey === 'overtime_second' ||
            c.cueKey === 'overtime_gentle'))
    );
    if (shouldPulse) {
      setAlertPulseId((n) => n + 1);
    }
  };

  useEffect(() => {
    const unsub = soundPlayer.subscribe((st) => {
      setActiveStoryKey(st.activeStoryKey);
    });
    return () => {
      unsub();
      soundPlayer.stopAll();
      if (homeToastTimerRef.current) clearTimeout(homeToastTimerRef.current);
    };
  }, []);

  // Load persisted bundle from IndexedDB on boot (defensively validates against corrupted storage)
  useEffect(() => {
    void (async () => {
      try {
        await requestPersistentStorage();
        const saved = await loadKv<AppPersistedBundle>('bundle');
        const nowMs = Date.now();
        const todayKey = formatDateKey(new Date(nowMs));
        if (saved) {
          let safeBundle: AppPersistedBundle;
          try {
            safeBundle = validateAndNormalizeBundle(saved);
          } catch {
            safeBundle = createSafeFallbackBundle();
            setStorageWarning('检测到本机档案异常，已使用安全默认配置启动，可在家长后台重新导入备份。');
          }
          setProfile(safeBundle.profile);
          setEvents(safeBundle.events);
          setFlow(safeBundle.flow);
          setSchedule(safeBundle.schedule);
          setLedger(safeBundle.ledger);
          setWishes(safeBundle.wishes);
          if (safeBundle.dailySession && safeBundle.dailySession.dateKey === todayKey) {
            const map = Object.fromEntries(safeBundle.events.map((e) => [e.id, e]));
            const flowReconciled = reconcileSessionWithFlow(
              safeBundle.dailySession,
              safeBundle.flow,
              map,
              nowMs
            );
            const scheduleReconciled = reconcileSessionWithSchedule(
              flowReconciled,
              safeBundle.schedule
            );
            setSession(scheduleReconciled);
          } else {
            setSession(createInitialDailySession(todayKey));
          }
        }
      } catch {
        setStorageWarning('本机存储暂时不可用，已以默认早起模式运行，请检查浏览器隐私或空间设置。');
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Keyboard Escape support for secondary popups
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showWishProgress) setShowWishProgress(false);
      else if (showEmergencyBar) setShowEmergencyBar(false);
      else if (mathGatePurpose) setMathGatePurpose(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showWishProgress, showEmergencyBar, mathGatePurpose]);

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

  const applyTransition = (tr: Transition, rehearsal: boolean, interruptPrevious = false) => {
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, eventsMap, {
        interruptPrevious,
        context: {
          outfitId: tr.state.assignedOutfitId,
          breakfastId: tr.state.assignedBreakfastId,
        },
      });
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

  const isRehearsalFinished = isRehearsalActive && rehearsalSession?.status === 'finished';

  // 1-second real-time ticker (handles midnight rollover + session cues)
  useEffect(() => {
    if (!loaded) return;
    const id = window.setInterval(() => {
      const realNow = Date.now();
      setWallNowMs(realNow);

      if (isRehearsalActive) {
        if (!isRehearsalFinished) {
          setRehearsalVirtualNowMs((prev) => {
            const nextNow = (prev ?? realNow) + 1000;
            setRehearsalSession((cur) => {
              if (!cur || cur.status === 'finished') return cur;
              const tr = tickSession(cur, flow, eventsMap, nextNow);
              if (tr.cues.length > 0) {
                soundPlayer.enqueueCues(tr.cues, profile, eventsMap, {
                  context: {
                    outfitId: tr.state.assignedOutfitId,
                    breakfastId: tr.state.assignedBreakfastId,
                  },
                });
                maybePulseAlertForCues(tr.cues, cur.activeEvent?.eventId);
              }
              return tr.state;
            });
            return nextNow;
          });
        }
      } else {
        const todayKey = formatDateKey(new Date(realNow));
        setSession((cur) => {
          if (cur.dateKey !== todayKey) {
            return createInitialDailySession(todayKey);
          }
          const tr = tickSession(cur, flow, eventsMap, realNow);
          if (tr.cues.length > 0) {
            soundPlayer.enqueueCues(tr.cues, profile, eventsMap, {
              context: {
                outfitId: tr.state.assignedOutfitId,
                breakfastId: tr.state.assignedBreakfastId,
              },
            });
            maybePulseAlertForCues(tr.cues, cur.activeEvent?.eventId);
          }
          return tr.state;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [loaded, isRehearsalActive, isRehearsalFinished, flow, eventsMap, profile]);

  // Afternoon 2-minute on-time courtyard garden countdown (ticks ONLY after Doudou steps onto garden grass!)
  useEffect(() => {
    if (rewardPlayPhase !== 'playing' || rewardPlaySecLeft <= 0) return;
    const timer = window.setInterval(() => {
      setRewardPlaySecLeft((prev) => {
        if (prev <= 1) {
          soundPlayer.playRewardInteraction('end', profile.voicePackId);
          setRewardPlayPhase('idle');
          flashHome('2 分钟花园毛线球时间到啦，豆豆兔和小伙伴道别回屋休息咯');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rewardPlayPhase, rewardPlaySecLeft > 0, profile.voicePackId]);

  useEffect(() => {
    const canRewardPlay =
      screenPhase === 'afternoon_story_ready' ||
      (screenPhase === 'daytime_dormant' && activeSession.isRehearsal && activeSession.storyUnlocked);
    if ((!canRewardPlay || showAdminModal) && rewardPlayPhase !== 'idle') {
      setRewardPlayPhase('idle');
      setRewardPlaySecLeft(0);
    }
  }, [screenPhase, activeSession.isRehearsal, activeSession.storyUnlocked, showAdminModal, rewardPlayPhase]);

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
  const isTomorrowManualRest = schedule.manualRestDates.includes(tomorrowKey);
  const isTomorrowManualSchool = schedule.manualSchoolDates.includes(tomorrowKey);

  // Smart tomorrow toggle label matching tomorrow's REAL effective status
  const tomorrowToggleLabel = tomorrowStatus.isSchoolDay
    ? isTomorrowManualSchool
      ? '取消明天临时上学'
      : '明天休息一天'
    : isTomorrowManualRest
    ? '恢复明天上学早起'
    : '设明天为临时上学日';

  const allNonLastRequiredDone = enabledFlowItems.every((i) => {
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
    const firstPending = enabledFlowItems.find((i) => {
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
  }, [screenPhase, enabledFlowItems, flow, eventsMap, activeSession, effectiveNowMs]);

  const runningEventDef =
    screenPhase === 'morning_active' &&
    activeSession.status === 'running_event' &&
    activeSession.activeEvent
      ? eventsMap[activeSession.activeEvent.eventId]
      : undefined;

  const runningEventRunKey =
    runningEventDef && activeSession.activeEvent
      ? `${activeSession.isRehearsal ? 'rehearsal' : 'real'}:${activeSession.dateKey}:${
          activeSession.activeEvent.eventId
        }:${activeSession.activeEvent.startedAtMs}`
      : null;

  useEffect(() => {
    setIsEventMusicMuted(false);
  }, [runningEventRunKey]);

  const runningEventMusic = runningEventDef?.music;
  const runningEventPaused = Boolean(
    activeSession.activeEvent?.isPausedByParent || isEventMusicMuted
  );

  useEffect(() => {
    if (!loaded || showAdminModal || !runningEventRunKey || !runningEventMusic || runningEventMusic.kind === 'none') {
      soundPlayer.stopEventMusic();
      return;
    }
    soundPlayer.syncEventMusic({
      runKey: runningEventRunKey,
      music: runningEventMusic,
      paused: runningEventPaused,
    });
  }, [loaded, showAdminModal, runningEventRunKey, runningEventMusic, runningEventPaused]);

  if (!loaded) {
    return (
      <div className="boot-splash-shell" role="status" aria-live="polite">
        <div className="boot-splash-card">
          <div className="hero-icon-badge">
            <SoftEventIcon iconId="sun_wake" size={38} />
          </div>
          <h1 className="boot-splash-title">正在准备豆豆兔的小房间</h1>
          <p className="boot-splash-sub">正在读取本机离线作息与语音配置…</p>
          <div className="boot-splash-bar" aria-hidden="true">
            <div className="boot-splash-bar-fill" />
          </div>
        </div>
      </div>
    );
  }

  const handleStartMorning = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'both');
    soundPlayer.unlockAudioOnUserGesture();
    const tr = startMorningSession(activeSession, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleSelectEvent = (eventId: string, e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'alternate');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopEventMusic();
    const tr = selectEventFromBoard(activeSession, eventId, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleReturnToBoard = (e?: React.MouseEvent<HTMLElement>) => {
    if (e) triggerButtonPat(e, 'alternate');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopEventMusic();
    const next = returnToBoard(activeSession, effectiveNowMs);
    if (isRehearsalActive) setRehearsalSession(next);
    else setSession(next);
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_switch_board', prependNickname: false }],
      profile,
      eventsMap,
      { interruptPrevious: true }
    );
  };

  const handleCompleteEvent = (
    eventId: string,
    mode: 'from_circle' | 'quick_swipe',
    e?: React.MouseEvent<HTMLElement>
  ) => {
    if (e) triggerButtonPat(e, 'both');
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopEventMusic();
    const tr = completeEvent(activeSession, eventId, mode, flow, eventsMap, effectiveNowMs);
    applyTransition(tr, isRehearsalActive, true);
  };

  const handleUndo = () => {
    soundPlayer.unlockAudioOnUserGesture();
    soundPlayer.stopEventMusic();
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
    soundPlayer.enqueueCues(
      [{ kind: 'system_cue', cueKey: 'action_undo', prependNickname: false }],
      profile,
      eventsMap,
      { interruptPrevious: true }
    );
  };

  const startLongPress = () => {
    if (screenPhase !== 'morning_active') return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    setIsHoldingLock(true);
    longPressTimerRef.current = window.setTimeout(() => {
      setIsHoldingLock(false);
      longPressTimerRef.current = null;
      setShowEmergencyBar(true);
    }, 1800);
  };

  const cancelLongPress = () => {
    setIsHoldingLock(false);
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const openAdultGate = (purpose: 'admin' | 'tomorrow_toggle') => {
    setMathChallenge(createMathChallenge());
    setMathError(null);
    setMathGatePurpose(purpose);
  };

  const handleStartRehearsal = () => {
    soundPlayer.stopAll();
    soundPlayer.unlockAudioOnUserGesture();
    const todayKey = formatDateKey(new Date());
    const simStartMs = parseClockOnDate(todayKey, flow.startClock);
    const simSession = createInitialDailySession(todayKey, true);
    const tr = startMorningSession(simSession, flow, eventsMap, simStartMs);
    setRehearsalVirtualNowMs(simStartMs);
    setRehearsalSession(tr.state);
    soundPlayer.enqueueCues(tr.cues, profile, eventsMap, {
      interruptPrevious: true,
      context: {
        outfitId: tr.state.assignedOutfitId,
        breakfastId: tr.state.assignedBreakfastId,
      },
    });
  };

  const handleCycleRehearsalVariants = () => {
    if (!isRehearsalActive || !rehearsalSession) return;
    const next = cycleRehearsalVariants(rehearsalSession);
    setRehearsalSession(next);
    const outfitLabel =
      OUTFIT_VARIANTS.find((o) => o.id === next.assignedOutfitId)?.label ?? '';
    const breakfastLabel =
      BREAKFAST_VARIANTS.find((b) => b.id === next.assignedBreakfastId)?.label ?? '';
    flashHome(`彩排预览已切换：${outfitLabel} · ${breakfastLabel}`);
  };

  const handleExitRehearsal = () => {
    soundPlayer.stopAll();
    setRewardPlayPhase('idle');
    setRewardPlaySecLeft(0);
    setRehearsalSession(null);
    setRehearsalVirtualNowMs(null);
  };

  const realGuestAssignment = resolveDailyGardenGuest(
    activeSession.dateKey,
    ledger.onTimeDaysCount,
    Boolean(activeSession.earnedOnTimeStar)
  );

  const activeGardenGuest = activeSession.isRehearsal
    ? GARDEN_GUEST_BY_ID[rehearsalGuestId] ?? GARDEN_GUEST_BY_ID[DEFAULT_GARDEN_GUEST_ID]
    : activeSession.assignedGuestId
    ? GARDEN_GUEST_BY_ID[activeSession.assignedGuestId] ?? realGuestAssignment.guest
    : realGuestAssignment.guest;

  const handleCycleRehearsalGuest = () => {
    if (!isRehearsalActive) return;
    const nextId = cycleRehearsalGuest(rehearsalGuestId);
    setRehearsalGuestId(nextId);
    const nextGuest = GARDEN_GUEST_BY_ID[nextId];
    if (nextGuest) {
      flashHome(`花园做客小伙伴已切换：${nextGuest.label}`);
      if (rewardPlayPhase === 'playing') {
        soundPlayer.playGuestPetSound(nextId);
      }
    }
  };

  const handleStartRewardPlay = () => {
    soundPlayer.unlockAudioOnUserGesture();
    if (!activeSession.isRehearsal) {
      setSession((prev) => markRewardPlayCompleted(prev, activeGardenGuest.id));
    }
    setRewardPlaySecLeft(120);
    setRewardPlayPhase('entering');
    soundPlayer.playRewardInteraction('start', profile.voicePackId);
  };

  const handleGardenArrived = () => {
    setRewardPlayPhase((cur) => (cur === 'entering' ? 'playing' : cur));
  };

  const handleStopRewardPlay = () => {
    setRewardPlayPhase('idle');
    setRewardPlaySecLeft(0);
    soundPlayer.playRewardInteraction('end', profile.voicePackId);
  };

  const handleFastForwardRehearsal = (minutes: number) => {
    if (
      !isRehearsalActive ||
      !rehearsalSession ||
      rehearsalSession.status === 'finished' ||
      rehearsalVirtualNowMs === null
    ) {
      return;
    }
    const targetMs = rehearsalVirtualNowMs + minutes * 60_000;
    const tr = tickSession(rehearsalSession, flow, eventsMap, targetMs);
    setRehearsalVirtualNowMs(targetMs);
    setRehearsalSession(tr.state);
    if (tr.cues.length > 0) {
      soundPlayer.enqueueCues(tr.cues, profile, eventsMap, {
        context: {
          outfitId: tr.state.assignedOutfitId,
          breakfastId: tr.state.assignedBreakfastId,
        },
      });
      maybePulseAlertForCues(tr.cues, rehearsalSession.activeEvent?.eventId);
    }
  };

  const currentStory = ADVENTURE_STORIES[activeSession.assignedStoryIndex] ?? ADVENTURE_STORIES[0];
  const isPlayingCurrentStory = activeStoryKey === currentStory.audioKey;

  const handleToggleAfternoonStory = async () => {
    if (isPlayingCurrentStory) {
      soundPlayer.stopCurrent();
      return;
    }
    const willBeSecondPlay = !isRehearsalActive && activeSession.storyPlayCount + 1 >= 2;
    await soundPlayer.playStoryTrack(currentStory.audioKey, profile.voicePackId, () => {
      if (!isRehearsalActive) {
        setSession((prev) => recordStoryPlayed(prev));
        if (willBeSecondPlay) {
          soundPlayer.playStoryEndFarewell(profile.voicePackId);
        }
      }
    });
  };

  const undoAvailable =
    activeSession.undoSnapshot !== null && effectiveNowMs <= activeSession.undoSnapshot.expiresAtMs;

  // Compute running event data once so full-bleed backdrop and right island stay perfectly synced
  const isRunningOrCelebrating =
    screenPhase === 'morning_active' &&
    (activeSession.status === 'running_event' || activeSession.status === 'celebrating');
  const isCelebrating = activeSession.status === 'celebrating';
  const currentEventId = isCelebrating
    ? activeSession.celebratingEventId
    : activeSession.activeEvent?.eventId;
  const currentEventDef = currentEventId ? eventsMap[currentEventId] : undefined;
  const currentEventMusicTitle = currentEventDef ? getEventMusicTitle(currentEventDef.music) : null;
  const currentFlowItem = currentEventId
    ? enabledFlowItems.find((i) => i.eventId === currentEventId)
    : undefined;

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

  const isLastDeparture = Boolean(currentFlowItem && currentFlowItem.position === 'fixed_last');
  const hasValidRunningEvent = Boolean(isRunningOrCelebrating && currentEventDef && currentFlowItem && runningSnap);
  const showBoardPanel =
    screenPhase === 'morning_active' && (activeSession.status === 'board' || !hasValidRunningEvent);
  const isLateDeparture =
    isLastDeparture &&
    activeSession.departedAtMs !== null &&
    (activeSession.departedAtMs > getDeadlineEndMs(activeSession.dateKey, flow.deadlineClock) ||
      activeSession.parentSkippedRequiredIds.length > 0);

  // Resolve full-bleed plush stage props for the current screen phase
  let specialSceneMode: SpecialSceneMode | undefined;
  if (screenPhase === 'morning_wake_ready') {
    specialSceneMode = 'wake_ready';
  } else if (showBoardPanel) {
    specialSceneMode = 'board_waiting';
  } else if (screenPhase === 'daytime_dormant') {
    if (activeSession.wasAbortedByParent) {
      specialSceneMode = 'home_rest_late';
    } else {
      specialSceneMode = activeSession.storyUnlocked ? 'daytime_school_dormant' : 'home_rest_late';
    }
  } else if (screenPhase === 'afternoon_story_ready') {
    specialSceneMode = 'afternoon_story';
  } else if (screenPhase === 'evening_or_rest_dormant') {
    specialSceneMode = isNightHours ? 'night_sleep' : 'home_rest_late';
  }

  // Keep running-task header super calm & uncluttered:
  // - On fixed_first (wakeup): NO quick switch pills (child must finish waking up first!)
  // - On other steps: ONLY "去上厕所" (if enabled & not already in toilet) + subtle "换别的做" back-to-board pill
  const isFirstFixedStep = currentFlowItem?.position === 'fixed_first';
  const toiletItemEnabled = enabledFlowItems.some((i) => i.eventId === 'toilet') && Boolean(eventsMap.toilet);
  const canQuickToilet =
    hasValidRunningEvent &&
    !isCelebrating &&
    !isFirstFixedStep &&
    currentEventDef?.id !== 'toilet' &&
    toiletItemEnabled;
  const canReturnToBoard = hasValidRunningEvent && !isCelebrating && !isFirstFixedStep;

  const isDressed =
    activeSession.completedRequiredIds.includes('dress') ||
    activeSession.parentSkippedRequiredIds.includes('dress');
  const isTaskPaused = Boolean(
    hasValidRunningEvent && !isCelebrating && activeSession.activeEvent?.isPausedByParent
  );
  const isBoardIdle = Boolean(
    showBoardPanel &&
      activeSession.boardEnteredAtMs !== null &&
      effectiveNowMs - activeSession.boardEnteredAtMs >= 10_000
  );
  const rewardPlayActive = rewardPlayPhase !== 'idle';
  const rewardPlayFormatted = `${Math.floor(rewardPlaySecLeft / 60)}:${String(
    rewardPlaySecLeft % 60
  ).padStart(2, '0')}`;

  return (
    <div className={`theater-shell ${isNightShell ? 'is-night' : ''}`}>
      {/* Full-Bleed Pure-Vector 3D Live Doudou Bunny Theater Stage */}
      <DoudouBunnyScene
        sceneId={currentEventDef?.sceneId}
        stageIndex={runningSnap?.stageIndex ?? 0}
        isCelebrating={isCelebrating}
        isLateDeparture={isLateDeparture}
        specialMode={hasValidRunningEvent ? undefined : specialSceneMode}
        isNightDim={isNightShell}
        coatId={profile.bunnyCoatId}
        outfitId={activeSession.assignedOutfitId}
        breakfastId={activeSession.assignedBreakfastId}
        isDressed={isDressed}
        isPaused={isTaskPaused}
        isBoardIdle={isBoardIdle}
        alertPulseId={alertPulseId}
        patCommand={patCommand}
        rewardPlayActive={rewardPlayActive}
        guestId={activeGardenGuest.id}
        onGardenArrived={handleGardenArrived}
        onRewardInteraction={(kind) => soundPlayer.playRewardInteraction(kind, profile.voicePackId)}
        onGuestInteraction={(gid) => soundPlayer.playGuestPetSound(gid)}
      />

      {/* Optional Home Standard Reference Photo Polaroid on Left Stage */}
      {hasValidRunningEvent && currentEventDef?.referencePhotoDataUrl && (
        <div className="floating-ref-polaroid">
          <img src={currentEventDef.referencePhotoDataUrl} alt="照着这样做好" />
          <div className="floating-ref-caption">照着这样做好</div>
        </div>
      )}

      {/* Subtle Floating Home Toast */}
      {homeToast && <div className="floating-home-toast" role="status" aria-live="polite">{homeToast}</div>}

      {/* Non-Destructive Local Storage Warning Banner */}
      {storageWarning && (
        <div className="storage-warning-banner" role="alert">
          <AlertCircleIcon size={17} />
          <span style={{ flex: 1 }}>{storageWarning}</span>
          <button
            type="button"
            className="btn-mini"
            onClick={() => setStorageWarning(null)}
          >
            知道了
          </button>
        </div>
      )}

      {/* Floating Minimal Warm-Paper Top HUD */}
      <header className="floating-top-hud">
        <div className="hud-left-cluster">
          <div className="hud-capsule">
            <BusBadgeIcon size={18} />
            <span className="hud-clock-num">{clockStr}</span>
            <span className="hud-divider" aria-hidden="true" />
            {screenPhase === 'morning_active' ? (
              <>
                <span className="hud-deadline-label">
                  {remainToDeadlineMin > 0 ? (
                    <>
                      <span className="hud-deadline-extra">{flow.deadlineClock} 出发 · </span>
                      <span>剩 {remainToDeadlineMin} 分</span>
                    </>
                  ) : (
                    <>
                      <span>已过 {flow.deadlineClock}</span>
                      <span className="hud-deadline-extra"> · 做完出发</span>
                    </>
                  )}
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
                  <span className="hud-tight-tag">
                    <span>时间紧</span>
                    <span className="hud-tight-detail"> · 长按锁</span>
                  </span>
                )}
              </>
            ) : (
              <span className="hud-companion-label">豆豆兔陪{displayNickname}</span>
            )}
          </div>

          {isRehearsalActive && (
            <div className="rehearsal-capsule">
              <span className="rehearsal-title">
                <span className="rehearsal-dot" aria-hidden="true" />
                彩排
              </span>
              {activeSession.status !== 'finished' && (
                <>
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
                    onClick={handleCycleRehearsalVariants}
                    title="切换预览每日不同的衣服与早点组合"
                  >
                    换装/早点
                  </button>
                </>
              )}
              {activeSession.status === 'finished' && activeSession.storyUnlocked && (
                <button
                  type="button"
                  className="rehearsal-chip-btn"
                  onClick={handleCycleRehearsalGuest}
                  title="切换花园里的 7 位森林幼儿园做客小伙伴"
                >
                  换访客：{activeGardenGuest.label}
                </button>
              )}
              <button
                type="button"
                className="rehearsal-chip-btn exit-btn"
                onClick={handleExitRehearsal}
              >
                退出
              </button>
            </div>
          )}
        </div>

        <div className="hud-right-cluster">
          <button
            type="button"
            className="star-capsule"
            onClick={() => setShowWishProgress(true)}
            aria-label={`当前共有 ${ledger.availableStars} 颗星星，点击查看周末愿望进度`}
            title="点这里看看离周末愿望还差几颗星"
          >
            <PlumpStarIcon size={17} />
            <span>{ledger.availableStars}</span>
          </button>
          <button
            type="button"
            className={`lock-orb-btn ${isHoldingLock ? 'is-holding' : ''}`}
            onPointerDown={startLongPress}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (screenPhase !== 'morning_active') {
                openAdultGate('admin');
              }
            }}
            title="早起进行中按住 2 秒弹出家长应急条"
          >
            <span className="lock-ring-wrap" aria-hidden="true">
              {screenPhase === 'morning_active' && (
                <svg className="lock-hold-svg" viewBox="0 0 26 26">
                  <circle className="lock-hold-track" cx="13" cy="13" r="10.5" />
                  <circle className="lock-hold-progress" cx="13" cy="13" r="10.5" />
                </svg>
              )}
              <MinimalLockIcon size={14} />
            </span>
            <span>{screenPhase === 'morning_active' ? (isHoldingLock ? '按住中…' : '长按2秒') : '家长'}</span>
          </button>
        </div>
      </header>

      {/* Right Warm-Paper Floating Operation Island */}
      <main className="frosted-island">
        {/* CASE 1: Morning Wake Ready */}
        {screenPhase === 'morning_wake_ready' && (
          <div className="island-phase-stage" key="phase-wake">
            <div className="quilted-dial-center">
              <div className="hero-icon-badge">
                <SoftEventIcon iconId="sun_wake" size={38} />
              </div>
              <h1 className="island-hero-title">早上好，{displayNickname}</h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                豆豆兔还在小被窝里揉眼睛呢，走过来拍拍大按钮叫醒它，一起赶 {flow.deadlineClock} 的幼儿园校车吧。
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button
                type="button"
                className="tactile-silicone-btn rose-btn"
                onClick={(e) => handleStartMorning(e)}
              >
                <SoftEventIcon iconId="sun_wake" size={25} />
                <span>叫醒豆豆兔开局</span>
              </button>
              <div style={{ fontSize: 12, color: 'var(--text-soft)', textAlign: 'center', fontWeight: 500 }}>
                若未听到声音，请检查平板侧边静音键并调大音量
              </div>
            </div>
          </div>
        )}

        {/* CASE 2A: Active Morning -> Board Page */}
        {showBoardPanel && (() => {
          const requiredFlowItems = enabledFlowItems.filter(
            (item) => eventsMap[item.eventId]?.role === 'required'
          );
          const doneRequiredCount = requiredFlowItems.filter(
            (item) =>
              activeSession.completedRequiredIds.includes(item.eventId) ||
              activeSession.parentSkippedRequiredIds.includes(item.eventId)
          ).length;
          const boardProgressPct =
            requiredFlowItems.length > 0
              ? Math.round((doneRequiredCount / requiredFlowItems.length) * 100)
              : 0;

          return (
            <div className="island-phase-stage" key="phase-board">
              <div className="board-header-block">
                <div className="board-header-top">
                  <h1 className="board-heading">接下来先做哪一件？</h1>
                  {requiredFlowItems.length > 0 && (
                    <span className="board-progress-count">
                      已完成 {doneRequiredCount} / {requiredFlowItems.length}
                    </span>
                  )}
                </div>
                <div className="board-subheading">
                  点卡片陪豆豆兔一起做，顺手做完的点右边「已做好」
                </div>
                {requiredFlowItems.length > 0 && (
                  <div className="board-progress-bar" aria-hidden="true">
                    <div
                      className="board-progress-bar-fill"
                      style={{ width: `${boardProgressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {undoAvailable && (
                <div className="undo-cushion">
                  <span>刚刚消掉了一项，点错了吗？</span>
                  <button type="button" className="undo-pill-btn" onClick={handleUndo}>
                    点错了撤回
                  </button>
                </div>
              )}

              {enabledFlowItems.length === 0 ? (
                <div className="empty-board-state">
                  <div className="hero-icon-badge" style={{ width: 52, height: 52, borderRadius: 16 }}>
                    <SoftEventIcon iconId="sparkle_custom" size={28} />
                  </div>
                  <div className="empty-board-title">当前没有启用的早起任务</div>
                  <div className="empty-board-desc">
                    请长按右上角家长锁 2 秒进入家长后台，在「早起流程与事件库」中启用至少一项早起任务。
                  </div>
                </div>
              ) : (
                <div className="soft-board-list" style={{ flex: 1 }}>
                  {enabledFlowItems.map((item) => {
                    const ev = eventsMap[item.eventId];
                    if (!ev) return null;
                    const isCompleted =
                      ev.role === 'required' && activeSession.completedRequiredIds.includes(ev.id);
                    const isSkipped =
                      ev.role === 'required' && activeSession.parentSkippedRequiredIds.includes(ev.id);
                    const isDone = isCompleted || isSkipped;
                    const isLockedLast = item.position === 'fixed_last' && !allNonLastRequiredDone;
                    const pausedInfo = activeSession.pausedProgressMap[ev.id];
                    const onDemandCount = activeSession.onDemandRunCount[ev.id] ?? 0;

                    return (
                      <div
                        key={ev.id}
                        className={`soft-task-pillow ${isCompleted ? 'is-done' : ''} ${
                          isSkipped ? 'is-skipped' : ''
                        } ${isLockedLast ? 'is-locked' : ''} ${
                          !isDone && !isLockedLast && pausedInfo ? 'is-paused-task' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="pillow-main-btn"
                          disabled={isDone || isLockedLast}
                          onClick={(e) => handleSelectEvent(ev.id, e)}
                        >
                          <div className={`pillow-icon-well tone-${ev.iconId}`}>
                            <SoftEventIcon iconId={ev.iconId} size={24} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="pillow-title">{ev.title}</div>
                            <div
                              className={`pillow-sub ${
                                !isDone && !isLockedLast && pausedInfo ? 'is-paused-sub' : ''
                              }`}
                            >
                              {isCompleted
                                ? '做完啦'
                                : isSkipped
                                ? '今天已由家长跳过'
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

                        {isCompleted && (
                          <div className="board-status-badge done-badge" aria-label="已完成">
                            <BoardDoneCheckIcon size={18} />
                            <span>已完成</span>
                          </div>
                        )}

                        {isSkipped && (
                          <div className="board-status-badge skipped-badge" aria-label="已跳过">
                            <span>已跳过</span>
                          </div>
                        )}

                        {!isDone && isLockedLast && (
                          <div className="board-status-badge locked-badge" aria-label="未解锁">
                            <MinimalLockIcon size={13} />
                            <span>未解锁</span>
                          </div>
                        )}

                        {!isDone && !isLockedLast && ev.role === 'required' && (
                          <button
                            type="button"
                            className="pillow-quick-done-btn"
                            onClick={(e) => handleCompleteEvent(ev.id, 'quick_swipe', e)}
                          >
                            已做好
                          </button>
                        )}

                        {!isDone && !isLockedLast && ev.role === 'on_demand' && (
                          <span className="pillow-chevron-hint" aria-hidden="true">
                            <ChevronRightIcon size={16} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {enabledFlowItems.length > 0 && (
                <div className="board-footer-strip">
                  <PlumpStarIcon size={15} />
                  <span>
                    {remainToDeadlineMin > 0
                      ? `${flow.deadlineClock} 前完成全部必做项，解锁 2 颗星与下午故事`
                      : `继续把剩下几件做完出发，今天一样能拿到完成鼓励星`}
                  </span>
                </div>
              )}
            </div>
          );
        })()}

        {/* CASE 2B: Active Morning -> Running Circle or Celebrating */}
        {hasValidRunningEvent && currentEventDef && runningSnap && (() => {
          const radius = 84;
          const circumference = 2 * Math.PI * radius;
          const remainRatio = isCelebrating ? 0 : Math.max(0, 1 - runningSnap.progressRatio);
          const strokeDashoffset = circumference * (1 - remainRatio);
          const ringColor =
            runningSnap.colorState === 'gentle_orange'
              ? 'var(--orange-ring)'
              : runningSnap.colorState === 'warm_yellow'
              ? 'var(--amber-ring)'
              : 'var(--sage-bottom)';

          const isGentleNoRush = currentEventDef.audioMode === 'gentle_no_rush';
          const remainMinsCeil = Math.max(1, Math.ceil(runningSnap.remainingMs / 60_000));
          const dialSubText = isCelebrating
            ? '这一步完成啦'
            : activeSession.activeEvent?.isPausedByParent
            ? '家长已暂停'
            : isGentleNoRush
            ? '慢慢来 · 不催促'
            : runningSnap.isOvertime
            ? '可以准备收尾啦'
            : `预计还剩 ${remainMinsCeil} 分钟`;

          const statusChipLabel = isCelebrating
            ? '这一步完成啦'
            : activeSession.activeEvent?.isPausedByParent
            ? '已暂停计时'
            : isGentleNoRush
            ? '安静陪伴中'
            : runningSnap.isOvertime
            ? '准备收尾'
            : '正在一起做';

          const statusDotClass = activeSession.activeEvent?.isPausedByParent
            ? 'is-paused'
            : runningSnap.colorState === 'gentle_orange'
            ? 'is-orange'
            : runningSnap.colorState === 'warm_yellow'
            ? 'is-warm'
            : '';

          const activeStageText = resolveEventStageCaption(
            currentEventDef,
            runningSnap.stageIndex,
            activeSession.assignedOutfitId,
            activeSession.assignedBreakfastId
          );

          const stageCaption = isCelebrating
            ? currentEventDef.prompts.doneText
            : isGentleNoRush
            ? runningSnap.elapsedMs >= 480_000
              ? '需要爸爸妈妈帮忙吗？上完记得冲水把小手洗干净哦～'
              : activeStageText
            : runningSnap.isOvertime
            ? '计划时间到啦，做好就来拍拍大按钮收尾吧～'
            : activeStageText;

          return (
            <div className="island-phase-stage" key={`phase-running-${currentEventDef.id}`}>
              {/* Calm Top Action Row: Live status chip + at most "去上厕所" + "换别的做" */}
              <div className="running-top-bar">
                <div className="running-status-chip">
                  <span className={`running-status-dot ${statusDotClass}`} aria-hidden="true" />
                  <span>{statusChipLabel}</span>
                </div>
                {!isCelebrating && (canQuickToilet || canReturnToBoard) ? (
                  <div className="soft-switch-row">
                    {canQuickToilet && (
                      <button
                        type="button"
                        className="soft-fabric-tag toilet-tag"
                        onClick={(e) => handleSelectEvent('toilet', e)}
                      >
                        <SoftEventIcon iconId="waterdrop_toilet" size={15} />
                        <span>去上厕所</span>
                      </button>
                    )}
                    {canReturnToBoard && (
                      <button
                        type="button"
                        className="soft-fabric-tag back-board-tag"
                        onClick={(e) => handleReturnToBoard(e)}
                      >
                        <BackBoardIcon size={14} />
                        <span>换别的做</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="soft-switch-spacer" />
                )}
              </div>

              {/* Quilted Tactile Desk-Clock Progress Dial & Stage Caption */}
              <div className="quilted-dial-center">
                <div className="quilted-dial-svg-wrap">
                  <svg
                    viewBox="0 0 208 208"
                    style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}
                    aria-hidden="true"
                  >
                    {/* Subtle 12-hour nursery clock bezel dots */}
                    {Array.from({ length: 12 }, (_, idx) => {
                      const rad = (idx / 12) * Math.PI * 2;
                      const tx = 104 + Math.cos(rad) * 98;
                      const ty = 104 + Math.sin(rad) * 98;
                      return (
                        <circle
                          key={idx}
                          cx={tx}
                          cy={ty}
                          r={idx % 3 === 0 ? 2.1 : 1.3}
                          fill="rgba(164, 134, 104, 0.34)"
                        />
                      );
                    })}
                    <circle
                      cx="104"
                      cy="104"
                      r={radius}
                      fill="none"
                      stroke="rgba(196, 174, 152, 0.3)"
                      strokeWidth="13"
                    />
                    {!isCelebrating && (
                      <circle
                        cx="104"
                        cy="104"
                        r={radius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="13"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        style={{ transition: 'stroke-dashoffset 0.6s linear, stroke 0.6s ease' }}
                      />
                    )}
                  </svg>
                  <div className="dial-inner-content">
                    <div className="dial-icon-holder">
                      <SoftEventIcon iconId={currentEventDef.iconId} size={30} />
                    </div>
                    <div className="dial-title">{currentEventDef.title}</div>
                    <div className="dial-sub">{dialSubText}</div>
                  </div>
                </div>

                <div className="companion-caption">{stageCaption}</div>

                {!isCelebrating && currentEventMusicTitle && (
                  <div className={`event-music-pill ${isEventMusicMuted ? 'is-muted' : ''}`}>
                    <SoftMusicNoteIcon size={14} />
                    <span>
                      {isEventMusicMuted
                        ? '本次音乐已静音'
                        : `伴奏音乐：${currentEventMusicTitle}`}
                    </span>
                    {!isEventMusicMuted && !activeSession.activeEvent?.isPausedByParent && (
                      <span className="music-eq-bars" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                  </div>
                )}

                {currentEventDef.prompts.checklistNote && (
                  <div className="checklist-callout">{currentEventDef.prompts.checklistNote}</div>
                )}
              </div>

              {/* Bottom Tactile Silicone Primary Push Button */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                    onClick={(e) => handleCompleteEvent(currentEventDef.id, 'from_circle', e)}
                  >
                    <SoftCheckCircleIcon size={25} />
                    <span>{currentEventDef.actionButtonLabel}</span>
                  </button>
                ) : (
                  <div className="celebrate-pill-banner">
                    <PlumpStarIcon size={23} />
                    <span>做得真棒！</span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* CASE 3: Daytime Dormant OR Rehearsal Result Preview OR Parent Aborted */}
        {screenPhase === 'daytime_dormant' && (
          <div className="island-phase-stage" key="phase-daytime">
            <div className="quilted-dial-center">
              {activeSession.isRehearsal ? (
                <>
                  <div className="rehearsal-result-badge">本次为彩排演练 · 不计入真实星星</div>
                  <div className="hero-icon-badge">
                    <BusBadgeIcon size={36} />
                  </div>
                </>
              ) : (
                <div className="bedside-clock-block" aria-label={`当前时间 ${clockStr}`}>
                  <div className="bedside-clock-digits">{clockStr}</div>
                  <div className="bedside-clock-date">{formatChineseDateLabel(effectiveNowDate)}</div>
                </div>
              )}

              {activeSession.wasAbortedByParent ? (
                activeSession.isRehearsal ? (
                  <>
                    <h1 className="island-hero-title">本次彩排已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      已结束这次试跑演练，不会影响今天的真实早起计划和星星，随时可以退出返回主屏。
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">今天早起流程已提前结束</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      家长已提前结束今天的早起任务（本次未计入星星），明天我们再轻松出发吧。
                    </p>
                  </>
                )
              ) : activeSession.isRehearsal ? (
                activeSession.storyUnlocked ? (
                  <>
                    <h1 className="island-hero-title">彩排准时出发成功！</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式早起准时出门会拿到 2 颗星星，并解锁下午《{currentStory.title}》探险故事。现在就可以直接试听彩排预览：
                    </p>
                  </>
                ) : (
                  <>
                    <h1 className="island-hero-title">彩排完成 · 晚了一点点</h1>
                    <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                      正式早起若超过 {flow.deadlineClock} 或有跳过步骤，会获得 1 颗完成鼓励星，豆豆兔在家安静看书休息。
                    </p>
                  </>
                )
              ) : activeSession.storyUnlocked ? (
                <>
                  <h1 className="island-hero-title">豆豆兔也去上幼儿园啦</h1>
                  <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                    {activeSession.storyPlayCount >= 2
                      ? '今天的森林幼儿园探险故事听完啦，明天早上准时出发还有新故事哦！'
                      : `今天早上准时出发拿到了 2 颗星星！下午放学后（${flow.storyWindowStartClock}～${flow.storyWindowEndClock}）回来听豆豆兔讲今天的探险见闻吧。`}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="island-hero-title">豆豆兔今天在家安静看书</h1>
                  <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                    今天早上已经完成早起任务拿到 1 颗鼓励星，明天我们早一点一起赶校车去探险！
                  </p>
                </>
              )}
            </div>

            {activeSession.isRehearsal ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeSession.storyUnlocked && (
                  <>
                    <button
                      type="button"
                      className="tactile-silicone-btn rose-btn"
                      onClick={() => void handleToggleAfternoonStory()}
                    >
                      <AudioStoryIcon size={24} />
                      <span style={{ fontSize: 17 }}>
                        {isPlayingCurrentStory ? '停止试听彩排故事' : '试听 30 秒探险故事（彩排）'}
                      </span>
                    </button>
                    {rewardPlayActive ? (
                      <div className="reward-play-banner">
                        <div className="reward-play-copy">
                          <strong>
                            {rewardPlayPhase === 'entering'
                              ? `正推门跑去花园找${activeGardenGuest.label}…`
                              : `花园毛线球 ${rewardPlayFormatted} · ${activeGardenGuest.label}`}
                          </strong>
                          <span>拖一拖或晃一晃花园草坪上的毛线球，轻拍小伙伴也会开心转圈哦</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={handleCycleRehearsalGuest}
                          >
                            换访客
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={handleStopRewardPlay}
                          >
                            先收起
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ flex: 1 }}
                          onClick={handleStartRewardPlay}
                        >
                          带豆豆兔和{activeGardenGuest.label}去花园玩 2 分钟（彩排）
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={handleCycleRehearsalGuest}
                        >
                          换访客
                        </button>
                      </div>
                    )}
                  </>
                )}
                <button type="button" className="btn-secondary" onClick={handleExitRehearsal}>
                  结束彩排，返回主屏
                </button>
              </div>
            ) : (
              <div className="dormant-footer-note">白天休息时段，屏幕保持安静护眼</div>
            )}
          </div>
        )}

        {/* CASE 4: Afternoon Story Reward Window (16:30–19:30, max 2 plays) */}
        {screenPhase === 'afternoon_story_ready' && (
          <div className="island-phase-stage" key="phase-afternoon">
            <div className="quilted-dial-center">
              <div className="story-reward-badge">
                <PlumpStarIcon size={16} />
                <span>今日准时出发奖励 · 森林幼儿园来信</span>
              </div>
              <h1 className="island-hero-title">《{currentStory.title}》</h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
                只用小耳朵听就好啦（还可听 {2 - activeSession.storyPlayCount} 次，听完自动休眠护眼）。
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="tactile-silicone-btn rose-btn"
                onClick={() => void handleToggleAfternoonStory()}
              >
                <AudioStoryIcon size={25} />
                <span>{isPlayingCurrentStory ? '正在讲探险故事…（点此停止）' : '听今天 30 秒探险故事'}</span>
              </button>

              {rewardPlayActive ? (
                <div className="reward-play-banner">
                  <div className="reward-play-copy">
                    <strong>
                      {rewardPlayPhase === 'entering'
                        ? `正推门跑去花园找${activeGardenGuest.label}…`
                        : `花园毛线球 ${rewardPlayFormatted} · ${activeGardenGuest.label}`}
                    </strong>
                    <span>拖一拖或晃一晃花园草坪上的毛线球，到点自动告别回屋休息</span>
                  </div>
                  <button type="button" className="btn-secondary" onClick={handleStopRewardPlay}>
                    先休息啦
                  </button>
                </div>
              ) : (
                !activeSession.rewardPlayCompleted && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleStartRewardPlay}
                  >
                    {realGuestAssignment.isNewFriendToday
                      ? `新朋友${activeGardenGuest.label}来做客！去花园玩 2 分钟毛线球`
                      : `带豆豆兔和${activeGardenGuest.label}去花园玩 2 分钟毛线球`}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* CASE 5: Evening / Holiday / Weekend Dormant (True Desk & Bedside Clock Day and Night!) */}
        {screenPhase === 'evening_or_rest_dormant' && (
          <div className="island-phase-stage" key="phase-evening">
            <div className="quilted-dial-center">
              <div className="bedside-clock-block" aria-label={`当前时间 ${clockStr}`}>
                <div className="bedside-clock-digits">{clockStr}</div>
                <div className="bedside-clock-date">{formatChineseDateLabel(effectiveNowDate)}</div>
              </div>
              <h1 className="island-hero-title">
                {isNightHours ? '嘘，豆豆兔安心睡着啦' : '今天休息不上学'}
              </h1>
              <p className="companion-caption is-muted-copy" style={{ margin: 0 }}>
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
                onClick={() => openAdultGate('tomorrow_toggle')}
              >
                {tomorrowToggleLabel}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openAdultGate('admin')}
              >
                家长设置与试跑彩排
              </button>
            </div>
          </div>
        )}
      </main>

      {/* First-Time 1-Minute Setup Modal */}
      {!profile.hasCompletedOnboarding && (
        <OnboardingModal
          profile={profile}
          flow={flow}
          wakeLockSupported={wakeLock.supported}
          onPreviewCoatChange={(coatId) => {
            setProfile((prev) => ({ ...prev, bunnyCoatId: coatId }));
          }}
          onComplete={(nextProfile, nextFlow) => {
            setProfile(nextProfile);
            setFlow(nextFlow);
          }}
        />
      )}

      {/* Kid-Friendly Wish Progress Popup (Tap top-right Star Capsule) */}
      {showWishProgress && (
        <div className="modal-backdrop" onClick={() => setShowWishProgress(false)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PlumpStarIcon size={24} />
                  <h3 style={{ margin: 0 }}>{displayNickname}的周末小愿望</h3>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setShowWishProgress(false)}>
                  关闭
                </button>
              </div>

              <div style={{ marginBottom: 14, fontSize: 15, fontWeight: 800, color: '#7b581c' }}>
                目前已经攒到 <strong style={{ fontSize: 22, color: '#c87e12' }}>{ledger.availableStars}</strong> 颗星星啦！（累计完成 {ledger.completedDaysCount} 天）
              </div>

              {wishes.length === 0 ? (
                <div style={{ padding: 14, borderRadius: 14, background: '#faf4ee', color: '#7c6a63', fontSize: 14 }}>
                  爸爸妈妈可以在家长后台添加周末家庭愿望哦。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {wishes.map((w) => {
                    const pct = Math.min(100, Math.round((ledger.availableStars / Math.max(1, w.targetStars)) * 100));
                    const remain = Math.max(0, w.targetStars - ledger.availableStars);
                    return (
                      <div key={w.id} className="wish-progress-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span style={{ fontWeight: 900, fontSize: 16 }}>{w.title.trim() || '周末小愿望'}</span>
                          <span style={{ fontWeight: 800, fontSize: 13, color: remain === 0 ? '#2f824e' : '#9c681c', whiteSpace: 'nowrap' }}>
                            {Math.min(ledger.availableStars, w.targetStars)} / {w.targetStars} 颗星
                          </span>
                        </div>
                        <div className="wish-bar-track">
                          <div
                            className="wish-bar-fill"
                            style={{
                              width: `${pct}%`,
                              background: remain === 0 ? '#56ad74' : '#f0b649',
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: remain === 0 ? '#2f824e' : '#8a756d', marginTop: 6 }}>
                          {remain === 0
                            ? '星星攒够啦！周末可以找爸爸妈妈一起兑现～'
                            : `再攒 ${remain} 颗星星就能兑现这个愿望啦`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {enabledFlowItems.length > 0 && (
                <div className="board-footer-strip">
                  <PlumpStarIcon size={15} />
                  <span>
                    {remainToDeadlineMin > 0
                      ? `${flow.deadlineClock} 前完成全部必做项，解锁 2 颗星与下午故事`
                      : `继续把剩下几件做完出发，今天一样能拿到完成鼓励星`}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick 2-Second Parent Emergency Bar during active morning */}
      {showEmergencyBar && (
        <div className="modal-backdrop" onClick={() => setShowEmergencyBar(false)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <div className="modal-header">
                <h3 style={{ margin: 0 }}>
                  {isRehearsalActive ? '家长早间快捷应急（彩排演练中）' : '家长早间快捷应急'}
                </h3>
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
                        flashHome('已为当前任务延长 2 分钟（中途上厕所也会保留）');
                      }}
                    >
                      当前事件 +2 分钟
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        const wasPaused = Boolean(activeSession.activeEvent?.isPausedByParent);
                        const next = parentTogglePause(activeSession, effectiveNowMs);
                        if (isRehearsalActive) setRehearsalSession(next);
                        else setSession(next);
                        if (wasPaused) {
                          soundPlayer.enqueueCues(
                            [{ kind: 'system_cue', cueKey: 'action_resume', prependNickname: false }],
                            profile,
                            eventsMap,
                            { interruptPrevious: true }
                          );
                        }
                        setShowEmergencyBar(false);
                      }}
                    >
                      {activeSession.activeEvent.isPausedByParent ? '继续当前计时' : '暂停当前计时'}
                    </button>
                    {currentEventMusicTitle && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          const nextMuted = !isEventMusicMuted;
                          setIsEventMusicMuted(nextMuted);
                          setShowEmergencyBar(false);
                          flashHome(nextMuted ? '已暂时静音当前事件音乐' : '已恢复播放当前事件音乐');
                        }}
                      >
                        {isEventMusicMuted ? '恢复当前音乐' : '暂时静音本次音乐'}
                      </button>
                    )}
                    {eventsMap[activeSession.activeEvent.eventId]?.role === 'required' &&
                      flow.items.find((i) => i.eventId === activeSession.activeEvent?.eventId)?.position !==
                        'fixed_last' && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ borderColor: '#e8b684', color: '#9c5215' }}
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
                            flashHome('已跳过该任务（稍后仍可在本面板恢复）');
                          }}
                        >
                          跳过当前事件（本次只得完成星，不解锁准点星与故事）
                        </button>
                      )}
                  </>
                )}

                {activeSession.completedRequiredIds
                  .filter((cid) => enabledFlowItems.some((i) => i.eventId === cid) && Boolean(eventsMap[cid]))
                  .map((cid) => (
                    <button
                      key={`done-${cid}`}
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        const next = parentRestoreCompletedEvent(activeSession, cid, effectiveNowMs);
                        if (isRehearsalActive) setRehearsalSession(next);
                        else setSession(next);
                        setShowEmergencyBar(false);
                        flashHome(`已恢复「${eventsMap[cid].title}」回任务列表`);
                      }}
                    >
                      恢复已完成：{eventsMap[cid].title}
                    </button>
                  ))}

                {activeSession.parentSkippedRequiredIds
                  .filter((sid) => enabledFlowItems.some((i) => i.eventId === sid) && Boolean(eventsMap[sid]))
                  .map((sid) => (
                    <button
                      key={`skip-${sid}`}
                      type="button"
                      className="btn-secondary"
                      style={{ borderColor: '#e8b684', color: '#9c5215' }}
                      onClick={() => {
                        const next = parentRestoreCompletedEvent(activeSession, sid, effectiveNowMs);
                        if (isRehearsalActive) setRehearsalSession(next);
                        else setSession(next);
                        setShowEmergencyBar(false);
                        flashHome(`已撤销跳过，恢复「${eventsMap[sid].title}」`);
                      }}
                    >
                      恢复已跳过：{eventsMap[sid].title}
                    </button>
                  ))}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    soundPlayer.stopAll();
                    const next = parentAbortSession(activeSession);
                    if (isRehearsalActive) setRehearsalSession(next);
                    else setSession(next);
                    setShowEmergencyBar(false);
                  }}
                >
                  {isRehearsalActive ? '提前结束本次彩排（不影响真实早起）' : '提前结束今日流程（本次不计星）'}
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
        </div>
      )}

      {/* Adult 2-Digit Addition Verification Gate (blocks 5-6yo kids from editing stars/settings) */}
      {mathGatePurpose && (
        <div className="modal-backdrop" onClick={() => setMathGatePurpose(null)}>
          <div className="modal-box modal-frame" style={{ maxWidth: 420, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-scroll-body">
              <h3 style={{ marginTop: 0 }}>家长确认</h3>
              <p style={{ color: '#7c6a63', fontSize: 14, marginBottom: 8 }}>
                请点选正确结果（防止小朋友误改设置）：
              </p>
              <div style={{ fontSize: 30, fontWeight: 900, margin: '10px 0 14px' }}>
                {mathChallenge.a} + {mathChallenge.b} = ?
              </div>
              {mathError && (
                <div className="inline-error-banner" style={{ marginBottom: 12, justifyContent: 'center' }}>
                  <AlertCircleIcon size={16} />
                  <span>{mathError}</span>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                {mathChallenge.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className="math-option-btn"
                    onClick={() => {
                      if (opt === mathChallenge.answer) {
                        const purpose = mathGatePurpose;
                        setMathGatePurpose(null);
                        setMathError(null);
                        if (purpose === 'admin') {
                          setShowAdminModal(true);
                        } else if (purpose === 'tomorrow_toggle') {
                          const cleanRest = schedule.manualRestDates.filter((d) => d !== tomorrowKey);
                          const cleanSchool = schedule.manualSchoolDates.filter((d) => d !== tomorrowKey);
                          if (tomorrowStatus.isSchoolDay) {
                            if (isTomorrowManualSchool) {
                              setSchedule({ ...schedule, manualRestDates: cleanRest, manualSchoolDates: cleanSchool });
                              flashHome(`已取消明天（${tomorrowKey}）临时上学`);
                            } else {
                              setSchedule({
                                ...schedule,
                                manualRestDates: [...cleanRest, tomorrowKey].sort(),
                                manualSchoolDates: cleanSchool,
                              });
                              flashHome(`已设置明天（${tomorrowKey}）休息一天，跳过早起`);
                            }
                          } else if (isTomorrowManualRest) {
                            setSchedule({ ...schedule, manualRestDates: cleanRest, manualSchoolDates: cleanSchool });
                            flashHome(`已恢复明天（${tomorrowKey}）正常上学早起`);
                          } else {
                            setSchedule({
                              ...schedule,
                              manualRestDates: cleanRest,
                              manualSchoolDates: [...cleanSchool, tomorrowKey].sort(),
                            });
                            flashHome(`已设明天（${tomorrowKey}）为临时上学日`);
                          }
                        }
                      } else {
                        setMathError('答错啦，换一道再算算看～');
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
          now={new Date(wallNowMs)}
          onSaveProfile={(p) => setProfile({ ...p, bunnyName: '豆豆兔' })}
          onSaveEventsAndFlow={(nextEvents, nextFlow) => {
            const nextMap = Object.fromEntries(nextEvents.map((e) => [e.id, e]));
            setEvents(nextEvents);
            setFlow(nextFlow);

            const nextReal = reconcileSessionWithFlow(session, nextFlow, nextMap, wallNowMs);
            const realWasRunningRemoved =
              (session.status === 'running_event' || session.status === 'celebrating') &&
              nextReal.status === 'board';
            if (nextReal !== session) {
              setSession(nextReal);
            }

            let rehearsalWasRunningRemoved = false;
            if (rehearsalSession && rehearsalVirtualNowMs !== null) {
              const nextRehearsal = reconcileSessionWithFlow(
                rehearsalSession,
                nextFlow,
                nextMap,
                rehearsalVirtualNowMs
              );
              rehearsalWasRunningRemoved =
                (rehearsalSession.status === 'running_event' || rehearsalSession.status === 'celebrating') &&
                nextRehearsal.status === 'board';
              if (nextRehearsal !== rehearsalSession) {
                setRehearsalSession(nextRehearsal);
              }
            }

            if (realWasRunningRemoved || rehearsalWasRunningRemoved) {
              soundPlayer.stopAll();
              flashHome('当前进行中的任务已被调整，已自动返回任务看板');
            }
          }}
          onSaveSchedule={(nextSchedule) => {
            setSchedule(nextSchedule);
            const nextReal = reconcileSessionWithSchedule(session, nextSchedule);
            if (nextReal !== session) {
              if (!isRehearsalActive) {
                soundPlayer.stopAll();
              }
              setSession(nextReal);
              flashHome('已设为今日休息，今天的早起流程已结束');
            }
          }}
          onSaveWishesAndLedger={(nextWishes, nextLedger) => {
            setWishes(nextWishes);
            setLedger(nextLedger);
          }}
          onImportBundle={(restored) => {
            const normProfile = normalizeProfile(restored.profile);
            const normEvents = normalizeEvents(restored.events);
            const normWishes = normalizeWishes(restored.wishes);
            const nextMap = Object.fromEntries(normEvents.map((e) => [e.id, e]));
            setProfile(normProfile);
            setEvents(normEvents);
            setFlow(restored.flow);
            setSchedule(restored.schedule);
            setLedger(restored.ledger);
            setWishes(normWishes);

            const todayKey = formatDateKey(new Date(wallNowMs));
            const baseSession =
              restored.dailySession && restored.dailySession.dateKey === todayKey
                ? restored.dailySession
                : createInitialDailySession(todayKey);
            const reconciledSession = reconcileSessionWithSchedule(
              reconcileSessionWithFlow(baseSession, restored.flow, nextMap, wallNowMs),
              restored.schedule
            );
            setSession(reconciledSession);

            if (rehearsalSession && rehearsalVirtualNowMs !== null) {
              setRehearsalSession(
                reconcileSessionWithFlow(
                  rehearsalSession,
                  restored.flow,
                  nextMap,
                  rehearsalVirtualNowMs
                )
              );
            }
          }}
          onStartRehearsal={handleStartRehearsal}
          onClose={() => setShowAdminModal(false)}
        />
      )}
    </div>
  );
};
